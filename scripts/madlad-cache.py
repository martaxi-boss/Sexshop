#!/usr/bin/env python3
"""Private incremental MADLAD candidates and explicit editorial approval.

The request-serving process never imports this module. The candidate cache
cannot be served, even if copied to the public sidecar path. Only an explicit,
complete, source-and-content-bound review can generate the approved sidecar.
No network downloads or raw catalogue data in logs.
"""
import argparse
from collections import Counter
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import stat
import threading
import time

ROOT = Path(__file__).resolve().parent

def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

m = load("madlad_engine", "madlad-engine.py")
b = m.b
source_reader = load("madlad_source_reader", "refresh-catalog-translations.py")
ENGINE = "madlad400-3b-mt-ct2-int8:" + m.REVISION + ":guard-v1"
CANDIDATE_MODE = "madlad-candidates-v1"
APPROVED_MODE = "madlad-approved-v1"
FIELDS = ("name", "description")
LANGUAGES = b.LANGUAGES

def pair_digest(pair):
    return hashlib.sha256(json.dumps([pair[k] for k in FIELDS], ensure_ascii=False,
                                     separators=(",", ":")).encode("utf-8")).hexdigest()

def structurally_valid(product, pair):
    if not b.valid_pair(product, pair):
        return False
    return all(m.check(" ".join(product[field].split()), pair[field], product["brand"],
                       Counter(), "cache") is not None for field in FIELDS)

def products_by_id(catalog):
    if (catalog.get("version") != 1 or catalog.get("merchantId") != "vivelavita"
            or catalog.get("feedId") != "pt-top2000" or catalog.get("stale") is True
            or not isinstance(catalog.get("products"), list)
            or not 1 <= len(catalog["products"]) <= 300):
        raise ValueError("invalid_catalog")
    products = {}
    for p in catalog["products"]:
        if (not isinstance(p, dict) or not isinstance(p.get("id"), str)
                or not re.fullmatch(r"[0-9]+(?:-[0-9]+)?", p["id"])
                or p["id"] in products
                or any(not isinstance(p.get(k), str) or not p[k].strip()
                       for k in ("name", "description", "brand"))):
            raise ValueError("invalid_product")
        products[p["id"]] = p
    return products

def new_cache(catalog, previous=None):
    products = products_by_id(catalog)
    previous = previous if isinstance(previous, dict) else {}
    compatible = (previous.get("schema") == 1 and previous.get("sourceLanguage") == "pt-PT"
                  and previous.get("engine") == ENGINE and previous.get("mode") == CANDIDATE_MODE
                  and previous.get("production_authorized") is False
                  and isinstance(previous.get("entries"), dict))
    prior = previous["entries"] if compatible else {}
    entries = {}
    reused = 0
    for pid, product in products.items():
        digest = b.source_hash(product)
        row = prior.get(pid, {})
        cached = row.get("translations", {}) if isinstance(row, dict) and row.get("sourceHash") == digest else {}
        cached = cached if isinstance(cached, dict) else {}
        translations = {}
        for lang in LANGUAGES:
            pair = cached.get(lang)
            if structurally_valid(product, pair):
                translations[lang] = {k: pair[k] for k in FIELDS}
                reused += 1
        entries[pid] = {"sourceHash": digest, "translations": translations}
    cursor = previous.get("retryAfterKey") if compatible else None
    if not (isinstance(cursor, list) and len(cursor) == 2 and isinstance(cursor[0], str)
            and cursor[1] in LANGUAGES):
        cursor = None
    cache = {"schema": 1, "sourceLanguage": "pt-PT", "engine": ENGINE,
             "mode": CANDIDATE_MODE, "production_authorized": False,
             "entries": entries, "retryAfterKey": cursor}
    return products, cache, reused

def import_review_packet(products, cache, report):
    # This imports existing structural work only, never semantic approval.
    if (not isinstance(report, dict) or report.get("schema") != 1
            or report.get("model") != m.MODEL or report.get("revision") != m.REVISION
            or report.get("source_commit") != m.SOURCE_COMMIT
            or report.get("production_authorized") is not False
            or not isinstance(report.get("rows"), list) or len(report["rows"]) > 1200):
        raise ValueError("invalid_private_report")
    seen = set()
    imported = 0
    for row in report["rows"]:
        if not isinstance(row, dict):
            raise ValueError("invalid_private_row")
        pid, lang = row.get("product_id"), row.get("language")
        if not isinstance(pid, str) or lang not in LANGUAGES or (pid, lang) in seen:
            raise ValueError("invalid_private_row_key")
        seen.add((pid, lang))
        product = products.get(pid)
        if (not product or row.get("source_hash") != b.source_hash(product)
                or row.get("source") != {k: product[k] for k in ("brand", *FIELDS)}
                or row.get("structural_pair") is not True):
            continue
        pair = row.get("candidate")
        if structurally_valid(product, pair):
            target = cache["entries"][pid]["translations"]
            if lang not in target:
                target[lang] = {k: pair[k] for k in FIELDS}
                imported += 1
    return imported

def pending_keys(cache):
    return sorted((pid, lang) for pid, row in cache["entries"].items()
                  for lang in LANGUAGES if lang not in row["translations"])

def fill_pending(products, cache, translate, save, *, max_attempts, budget_seconds):
    if not 0 <= max_attempts <= 1200 or not 1 <= budget_seconds <= 7200:
        raise ValueError("invalid_budget")
    pending = pending_keys(cache)
    cursor = cache["retryAfterKey"]
    if cursor:
        key = tuple(cursor)
        split = next((i for i, item in enumerate(pending) if item > key), len(pending))
        pending = pending[split:] + pending[:split]
    end = time.monotonic() + budget_seconds
    attempted = accepted = rejected = 0
    for pid, lang in pending:
        if attempted >= max_attempts or time.monotonic() >= end:
            break
        attempted += 1
        cache["retryAfterKey"] = [pid, lang]
        product = products[pid]
        pair = {}
        # A model or IO exception stops the batch, preserving prior checkpoints.
        # Structural rejection is represented by None; do not treat it as approval.
        for field in FIELDS:
            value = translate(product, field, lang)
            if isinstance(value, str):
                pair[field] = value
        if structurally_valid(product, pair):
            cache["entries"][pid]["translations"][lang] = {k: pair[k] for k in FIELDS}
            accepted += 1
        else:
            rejected += 1
        save(cache)
        print(json.dumps({"madlad_progress": attempted, "accepted": accepted,
                          "rejected": rejected, "pending": len(pending_keys(cache))}),
              flush=True)
    if not pending_keys(cache):
        cache["retryAfterKey"] = None
        save(cache)
    return attempted, accepted, rejected

def approved_overlay(catalog, cache, review):
    """No implicit approval and no initial partial publication.

    The private reviewer may supply corrected text, bound to the exact source
    and final content hash. Every current product/language pair needs a decision.
    """
    products, current, _ = new_cache(catalog, cache)
    if (not isinstance(review, dict) or review.get("schema") != 1
            or review.get("engine") != ENGINE
            or review.get("production_authorized") is not True
            or not isinstance(review.get("reviewed_by"), str)
            or not review["reviewed_by"].strip()
            or not isinstance(review.get("approvals"), list)
            or len(review["approvals"]) > 1200):
        raise ValueError("review_not_authorized")
    entries = {pid: {"sourceHash": b.source_hash(p), "translations": {}} for pid, p in products.items()}
    seen = set()
    for decision in review["approvals"]:
        if not isinstance(decision, dict):
            raise ValueError("invalid_review")
        pid, lang = decision.get("productId"), decision.get("language")
        if not isinstance(pid, str) or lang not in LANGUAGES or (pid, lang) in seen:
            raise ValueError("invalid_review_key")
        seen.add((pid, lang))
        if pid not in products:
            continue
        p = products[pid]
        if (decision.get("decision") != "approved" or decision.get("sourceHash") != b.source_hash(p)
                or decision.get("reviewedFields") != list(FIELDS)):
            continue
        prior = current["entries"][pid]["translations"].get(lang)
        # Corrections replace a retained candidate only after editorial review.
        pair = decision.get("translation", prior)
        if prior is None or not structurally_valid(p, pair) or decision.get("candidateHash") != pair_digest(pair):
            continue
        # The reviewer must explicitly examine model names and version markers.
        # Exact terms must be present in source and retained with equal counts.
        literals = decision.get("protectedModelTerms")
        if (not isinstance(literals, list) or len(literals) > 40
                or any(not isinstance(v, str) or not v.strip() or len(v) > 120 for v in literals)):
            continue
        valid = True
        for term in set(literals):
            if not any(term in p[k] for k in FIELDS):
                valid = False
                break
            if any(p[k].count(term) != pair[k].count(term) for k in FIELDS):
                valid = False
                break
        # A source like 2.O is not interchangeable with 2. or 2.0.
        version = re.compile(r"(?<!\w)\d+\.[Oo](?!\w)")
        if not valid or any(version.findall(p[k]) != version.findall(pair[k]) for k in FIELDS):
            continue
        entries[pid]["translations"][lang] = {k: pair[k] for k in FIELDS}
    if any(len(row["translations"]) != len(LANGUAGES) for row in entries.values()):
        raise ValueError("semantic_coverage_incomplete")
    return {"schema": 1, "sourceLanguage": "pt-PT", "engine": ENGINE,
            "mode": APPROVED_MODE, "production_authorized": True, "entries": entries}

def private_json(path):
    if (not path.is_absolute() or path.resolve() != path or not path.is_file()
            or stat.S_IMODE(path.stat().st_mode) & 0o077):
        raise ValueError("private_file_permissions")
    return b.read_json(path)

def load_optional(path):
    if not path.exists() and not path.is_symlink():
        return {}
    try:
        return private_json(path)
    except (ValueError, UnicodeError):
        if path.is_symlink() or not path.is_file() or stat.S_IMODE(path.stat().st_mode) & 0o077:
            raise
        # A malformed optional cache can be rebuilt, never an approval file.
        return {}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("prepare", "promote"))
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--model-directory", type=Path)
    parser.add_argument("--import-report", type=Path)
    parser.add_argument("--review", type=Path)
    parser.add_argument("--max-attempts", type=int, default=8)
    parser.add_argument("--budget-seconds", type=int, default=1200)
    args = parser.parse_args()
    catalog = args.catalog
    if not catalog.is_absolute() or catalog.resolve() != catalog:
        raise SystemExit("MADLAD_INVALID_CATALOG_PATH")
    candidate = catalog.with_name(catalog.name + ".madlad-candidates.json")
    approved = catalog.with_name(catalog.name + ".translations.json")
    lock = catalog.with_name(catalog.name + ".translations.json.lock")
    fd = None
    stop = threading.Event()
    thread = None
    try:
        fd = os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise ValueError("invalid_lock")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("MADLAD_ALREADY_RUNNING", flush=True)
            return
        data, snapshot = source_reader.read_source(catalog)
        prior = load_optional(candidate)
        def save(path, value):
            _, latest = source_reader.read_source(catalog)
            if latest != snapshot:
                raise ValueError("source_changed_retry")
            if path.exists():
                try:
                    if private_json(path) == value:
                        return
                except (ValueError, UnicodeError):
                    if path != candidate or path.is_symlink() or stat.S_IMODE(path.stat().st_mode) & 0o077:
                        raise
            b.atomic_write(path, value)
            directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
        if args.stage == "promote":
            if args.review is None or args.import_report is not None or not candidate.is_file():
                raise ValueError("review_required")
            overlay = approved_overlay(data, prior, private_json(args.review))
            save(approved, overlay)
            print("MADLAD_APPROVED_SIDECAR=PASS", flush=True)
            return
        if args.review is not None:
            raise ValueError("prepare_cannot_approve")
        products, cache, reused = new_cache(data, prior)
        imported = import_review_packet(products, cache, private_json(args.import_report)) if args.import_report else 0
        # Checkpoint imported evidence before any inference.
        if cache != prior:
            save(candidate, cache)
        print(json.dumps({"madlad_cache_reused": reused, "imported": imported,
                          "pending": len(pending_keys(cache)), "production_authorized": False}), flush=True)
        runtime = None
        def translate(product, field, language):
            nonlocal runtime
            if runtime is None:
                if args.model_directory is None or not args.model_directory.is_absolute():
                    raise ValueError("model_directory_required")
                m.verify_model(args.model_directory)
                runtime = m.Runtime(args.model_directory)
            value, _ = m.translate_field(product[field], product["brand"], field,
                         lambda s: runtime.encode(s, language), lambda s: runtime.infer(s, language))
            return value
        if pending_keys(cache) and args.max_attempts:
            def heartbeat():
                while not stop.wait(30):
                    print("MADLAD_HEARTBEAT=alive", flush=True)
            thread = threading.Thread(target=heartbeat, daemon=True)
            thread.start()
            fill_pending(products, cache, translate, lambda v: save(candidate, v),
                         max_attempts=args.max_attempts, budget_seconds=args.budget_seconds)
        print(json.dumps({"madlad_candidate_cache": "complete" if not pending_keys(cache) else "pending",
                          "pending": len(pending_keys(cache)), "production_authorized": False}), flush=True)
    except Exception:
        raise SystemExit("MADLAD_CACHE_FAILED") from None
    finally:
        stop.set()
        if thread:
            thread.join(timeout=1)
        if fd is not None:
            os.close(fd)

if __name__ == "__main__":
    main()
