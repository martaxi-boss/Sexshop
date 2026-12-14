#!/usr/bin/env python3
"""Evaluate local translation on bounded public catalogue text, not production.
No feed credentials, commercial links, product content or translations in logs.
Network is disabled by the workflow during inference.
"""
import argparse
import collections
import hashlib
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import resource
import stat
import time
import zipfile

ROOT = Path(__file__).resolve().parent
MODELS = json.loads((ROOT / "translation-pilot-models.json").read_text())["models"]
LIMIT = 200 * 1024 * 1024


def prepare_models(directory):
    from argostranslate import package
    for model in MODELS:
        direction = model["from"] + "-" + model["to"]
        path = directory / (direction + ".argosmodel")
        if not path.is_file() or path.is_symlink() or path.stat().st_size > LIMIT:
            raise ValueError("model_file_invalid")
        with zipfile.ZipFile(path) as archive:
            members = archive.infolist()
            if len(members) > 5000 or sum(m.file_size for m in members) > 800 * 1024 * 1024:
                raise ValueError("model_archive_limits")
            for m in members:
                p = PurePosixPath(m.filename)
                if (p.is_absolute() or ".." in p.parts or "\\" in m.filename
                        or stat.S_ISLNK(m.external_attr >> 16)):
                    raise ValueError("unsafe_model_archive")
            metadata = [m for m in members if PurePosixPath(m.filename).name == "metadata.json"
                        and len(PurePosixPath(m.filename).parts) == 2]
            if len(metadata) != 1 or metadata[0].file_size > 65536:
                raise ValueError("model_metadata_missing")
            info = json.loads(archive.read(metadata[0]))
            if (info.get("from_code") != model["from"] or info.get("to_code") != model["to"]
                    or str(info.get("package_version")) != model["version"]):
                raise ValueError("unexpected_model_identity")
            licence = bool(info.get("license") or info.get("licence"))
            # The upstream converter records attribution/licence in README,
            # not necessarily in metadata.json. Inspect only bounded root
            # documentation, not model bytes or any catalogue content.
            documentation = []
            for member in members:
                doc_path = PurePosixPath(member.filename)
                if (len(doc_path.parts) != 2 or doc_path.parent != PurePosixPath(metadata[0].filename).parent
                        or not re.fullmatch(r"(?:README|LICEN[CS]E|COPYING)(?:\.[A-Za-z0-9]+)?",
                                            doc_path.name, re.I)):
                    continue
                if member.file_size > 65536 or len(documentation) >= 8:
                    raise ValueError("model_documentation_limit")
                raw = archive.read(member)
                lines = [line.strip()[:300] for line in raw.decode("utf-8", errors="replace").splitlines()
                         if re.search(r"\blicen[cs]e\b|\bCC[- ]BY\b|\bCC0\b|copyright|OPUS.MT|non.commercial",
                                      line, re.I)][:12]
                documentation.append({"file":doc_path.name, "sha256":hashlib.sha256(raw).hexdigest(),
                                      "licence_or_provenance_lines":lines})
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != model["sha256"] or path.stat().st_size != model["bytes"]:
            raise ValueError("model_hash_or_size_mismatch")
        package.install_from_path(path)
        print(json.dumps({"direction":direction,"version":model["version"],
                          "sha256":digest,"bytes":path.stat().st_size,
                          "individual_license_metadata_present":licence,
                          "package_documentation":documentation,
                          "commercial_release_approved":False}),flush=True)


def sample_catalog(path, scope="sample"):
    if path.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("catalog_response_limit")
    data = json.loads(path.read_text())
    if (data.get("merchantId") != "vivelavita" or data.get("feedId") != "pt-top2000"
            or data.get("stale") or not 1 <= len(data.get("products", [])) <= 300):
        raise ValueError("catalog_identity")
    if scope not in ("sample", "full", "brand", "brand-detail"):
        raise ValueError("invalid_evaluation_scope")
    categories = {}
    ids = set()
    for p in data["products"]:
        if (not isinstance(p.get("id"),str) or not re.fullmatch(r"[0-9]+(?:-[0-9]+)?",p["id"])
                or p["id"] in ids
                or any(not isinstance(p.get(key),str) or not p[key].strip()
                       for key in ("name","description","brand"))):
            raise ValueError("invalid_catalog_product")
        ids.add(p["id"])
        if not isinstance(p.get("categories"),list) or not p["categories"]:
            raise ValueError("catalog_category")
        category = p["categories"][0]
        if category not in categories or len(p["description"]) > len(categories[category]["description"]):
            categories[category] = p
    if not 1 <= len(categories) <= 9:
        raise ValueError("catalog_category_count")
    if scope in ("brand", "brand-detail"):
        # Bounded deterministic diagnostic cohort. Prefer varied literal
        # brands, repeated occurrences, multiword/punctuated terms and
        # longer descriptions. This is not a full-catalogue certification.
        def risk(product):
            brand = product["brand"].casefold()
            count = sum(product[key].casefold().count(brand) for key in ("name","description"))
            return (count, int(" " in brand), int(any(not c.isalnum() for c in brand)),
                    len(product["description"]))
        candidates = sorted((p for p in data["products"] if risk(p)[0] > 0),
                            key=risk, reverse=True)
        selected, seen = [], set()
        for product in candidates:
            brand = product["brand"].casefold()
            if brand not in seen:
                selected.append(product)
                seen.add(brand)
            if len(selected) == 12:
                break
        for product in candidates:
            if len(selected) == 12:
                break
            if product not in selected:
                selected.append(product)
        if not selected:
            raise ValueError("brand_diagnostic_empty")
        # A few non-brand controls, without logging any product text/IDs.
        selected.extend(sorted((p for p in data["products"] if risk(p)[0] == 0),
                               key=lambda p: len(p["description"]), reverse=True)[:3])
    else:
        selected = data["products"] if scope == "full" else categories.values()
    samples = [{key:p[key] for key in ("id","name","description","brand")} for p in selected]
    return {"version":1,"merchantId":"vivelavita","feedId":"pt-top2000","products":samples,"stale":False}


def test_models(catalog, scope="sample", *, baseline=False, legacy_matching=False):
    from argostranslate import settings
    if settings.model_provider.name != "OPENNMT" or settings.device != "cpu":
        raise ValueError("offline_engine_configuration")
    if settings.chunk_type.name != "NONE":
        raise ValueError("offline_sentence_boundary_configuration")
    spec = importlib.util.spec_from_file_location("builder", ROOT / "build-catalog-translations.py")
    builder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(builder)
    translate = builder.argos_translator()
    totals = collections.Counter()
    rejected = collections.Counter()
    rejection_reasons = collections.Counter()
    review_required = collections.Counter()
    begin = time.monotonic()
    languages = ("fr", "de") if scope == "brand-detail" else builder.LANGUAGES
    for index, product in enumerate(catalog["products"], 1):
        for language in languages:
            totals[language] += 1
            before = builder.recovery_review_count(translate.numeric_recovery_stats)
            try:
                pair = {}
                for key in ("name","description"):
                    before_field = translate.numeric_recovery_stats.copy()
                    try:
                        if baseline:
                            value = translate(product[key],language)
                        elif legacy_matching:
                            value = translate.translate_with_brand(product[key],language,product["brand"],matching_mode="raw")
                        else:
                            value = builder.translate_catalog_field(translate,product,key,language)
                        pair[key] = " ".join(value.split())
                    except Exception:
                        # Aggregate the exact failing stage and field only.
                        # No IDs, hashes of IDs, supplier text or brand names.
                        if scope == "brand-detail":
                            delta = translate.numeric_recovery_stats - before_field
                            source_mode = builder.brand_mode(product[key],product["brand"])
                            for metric,count in delta.items():
                                if metric.startswith(("brand_validation:", "brand_marker_exception:",
                                                      "brand_fragment_exception:", "brand_fragment_span_limit",
                                                      "unresolved_brand:")):
                                    rejection_reasons[language+":"+key+":"+source_mode+":"+metric] += count
                        raise
                matching_mode = "raw" if baseline or legacy_matching else None
                if not builder.valid_pair(product,pair,matching_mode=matching_mode):
                    rejected[language] += 1
                    reasons = set()
                    for key in ("name", "description"):
                        source, result = product[key], pair[key]
                        if builder.numbers(source) != builder.numbers(result):
                            reasons.add("number_mismatch")
                        mode = matching_mode or builder.brand_mode(source,product["brand"])
                        if (builder.brand_count(source,product["brand"],mode)
                                and builder.brand_count(source,product["brand"],mode) != builder.brand_count(result,product["brand"],mode)):
                            reasons.add("brand_mismatch")
                    if pair["description"].strip().casefold() == product["description"].strip().casefold():
                        reasons.add("untranslated_description")
                    if not reasons:
                        reasons.add("text_integrity")
                    for reason in reasons:
                        rejection_reasons[language + ":" + reason] += 1
                elif builder.recovery_review_count(translate.numeric_recovery_stats) > before:
                    review_required[language] += 1
            except Exception as exc:
                rejected[language] += 1
                reason = str(exc) if (
                    isinstance(exc, ValueError) and str(exc) in {"numeric_segment_integrity","brand_segment_integrity","ambiguous_brand_span"}
                ) else type(exc).__name__
                rejection_reasons[language + ":" + reason] += 1
        if scope == "full" and (index % 25 == 0 or index == len(catalog["products"])):
            print(json.dumps({"full_evaluation_progress":index,
                              "total_products":len(catalog["products"]),
                              "rejected_pairs_so_far":sum(rejected.values()),
                              "review_required_pairs_so_far":sum(review_required.values())}),flush=True)
    print(json.dumps({"scope":scope,"evaluation":"baseline" if baseline else ("legacy_matching" if legacy_matching else "protected"),
        "sample_products":len(catalog["products"]),
        "attempts":dict(totals),"rejected":dict(rejected),
        "rejection_reasons":dict(rejection_reasons),
        "numeric_recovery":dict(translate.numeric_recovery_stats),
        "seconds":round(time.monotonic()-begin,2),
        "peak_rss_kib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        "review_required_pairs":dict(review_required),
        "eligible_structurally_without_anchored_recovery":sum(totals.values())-sum(rejected.values())-sum(review_required.values()),
        "semantic_review": "not_performed",
        "anchored_recovery_requires_review": bool(
            builder.recovery_review_count(translate.numeric_recovery_stats)),
        "production_authorized":False}),flush=True)
    if baseline or legacy_matching:
        return sum(rejected.values())
    if rejected:
        raise ValueError(scope+"_integrity_rejected")
    print("LOCAL_TRANSLATION_" + scope.upper() + "_STRUCTURAL_CHECK=PASS; not semantic approval",flush=True)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--models",required=True,type=Path)
    parser.add_argument("--catalog",required=True,type=Path)
    parser.add_argument("--scope",choices=("sample","full","brand","brand-detail"),default="sample")
    args=parser.parse_args()
    try:
        # The entire script runs in the isolated network namespace.
        prepare_models(args.models)
        catalog = sample_catalog(args.catalog,args.scope)
        if args.scope == "brand":
            # Same snapshot and model archives, old path versus new path.
            test_models(catalog,args.scope,baseline=True)
        if args.scope == "brand-detail":
            # Reproduce the two unresolved pivot directions using the previous
            # matching policy, then compare the corrected policy on exactly
            # the same records. The remaining targets are not recertified here.
            test_models(catalog,args.scope,legacy_matching=True)
        test_models(catalog,args.scope)
    except Exception as exc:
        # Do not log model output or product text.
        message=str(exc)
        safe=message if re.fullmatch(r"[a-z0-9_]+",message) else type(exc).__name__
        raise SystemExit("TRANSLATION_PILOT_NOT_APPROVED: "+safe) from None

if __name__=="__main__":
    main()
