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
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != model["sha256"] or path.stat().st_size != model["bytes"]:
            raise ValueError("model_hash_or_size_mismatch")
        package.install_from_path(path)
        print(json.dumps({"direction":direction,"version":model["version"],
                          "sha256":digest,"bytes":path.stat().st_size,
                          "individual_license_metadata_present":licence}),flush=True)


def sample_catalog(path):
    if path.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("catalog_response_limit")
    data = json.loads(path.read_text())
    if (data.get("merchantId") != "vivelavita" or data.get("feedId") != "pt-top2000"
            or data.get("stale") or not 1 <= len(data.get("products", [])) <= 300):
        raise ValueError("catalog_identity")
    categories = {}
    for p in data["products"]:
        if not isinstance(p.get("categories"),list) or not p["categories"]:
            raise ValueError("catalog_category")
        category = p["categories"][0]
        if category not in categories or len(p["description"]) > len(categories[category]["description"]):
            categories[category] = p
    if not 1 <= len(categories) <= 9:
        raise ValueError("catalog_category_count")
    samples = [{key:p[key] for key in ("id","name","description","brand")} for p in categories.values()]
    return {"version":1,"merchantId":"vivelavita","feedId":"pt-top2000","products":samples,"stale":False}


def test_models(catalog):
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
    begin = time.monotonic()
    for product in catalog["products"]:
        for language in builder.LANGUAGES:
            totals[language] += 1
            try:
                pair={key:" ".join(translate(product[key],language).split())
                      for key in ("name","description")}
                if not builder.valid_pair(product,pair):
                    rejected[language] += 1
                    reasons = set()
                    for key in ("name", "description"):
                        source, result = product[key], pair[key]
                        if builder.numbers(source) != builder.numbers(result):
                            reasons.add("number_mismatch")
                        if product["brand"].casefold() in source.casefold() and product["brand"].casefold() not in result.casefold():
                            reasons.add("brand_mismatch")
                    if pair["description"].strip().casefold() == product["description"].strip().casefold():
                        reasons.add("untranslated_description")
                    if not reasons:
                        reasons.add("text_integrity")
                    for reason in reasons:
                        rejection_reasons[language + ":" + reason] += 1
            except Exception as exc:
                rejected[language] += 1
                reason = "numeric_segment_integrity" if (
                    isinstance(exc, ValueError) and str(exc) == "numeric_segment_integrity"
                ) else type(exc).__name__
                rejection_reasons[language + ":" + reason] += 1
    print(json.dumps({"sample_products":len(catalog["products"]),
        "attempts":dict(totals),"rejected":dict(rejected),
        "rejection_reasons":dict(rejection_reasons),
        "numeric_recovery":dict(translate.numeric_recovery_stats),
        "seconds":round(time.monotonic()-begin,2),
        "peak_rss_kib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        "semantic_review": "not_performed",
        "literal_anchored_recovery_requires_review": bool(
            translate.numeric_recovery_stats["literal_anchored_recovery_review_required"]),
        "production_authorized":False}),flush=True)
    if rejected:
        raise ValueError("sample_integrity_rejected")
    print("LOCAL_TRANSLATION_SAMPLE_STRUCTURAL_CHECK=PASS; not semantic approval",flush=True)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--models",required=True,type=Path)
    parser.add_argument("--catalog",required=True,type=Path)
    args=parser.parse_args()
    try:
        # The entire script runs in the isolated network namespace.
        prepare_models(args.models)
        test_models(sample_catalog(args.catalog))
    except Exception as exc:
        # Do not log model output or product text.
        message=str(exc)
        safe=message if re.fullmatch(r"[a-z0-9_]+",message) else type(exc).__name__
        raise SystemExit("TRANSLATION_PILOT_NOT_APPROVED: "+safe) from None

if __name__=="__main__":
    main()
