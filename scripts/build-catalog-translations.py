#!/usr/bin/env python3
"""Build a text-only translation overlay for one authorized catalogue.

No supplier downloads, web translation services, credential handling, or live
request-path translation. Run in an isolated environment with approved, locally
installed models. The engine is optional and is never imported by the website.
"""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile

LANGUAGES = ("es", "en", "fr", "de")
MAX_OVERLAY_BYTES = 32 * 1024 * 1024

def source_hash(product):
    raw = json.dumps([product["name"], product["description"], product["brand"]],
                     ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def numbers(value):
    return Counter(x.replace(",", ".") for x in re.findall(r"\d+(?:[.,]\d+)*", value))

def safe_translation(source, translated, brand, limit):
    if not isinstance(translated, str):
        return False
    if not translated.strip() or len(translated) > limit or re.search(r"[\x00-\x1f\x7f<>]", translated):
        return False
    if numbers(source) != numbers(translated):
        return False
    if brand.casefold() in source.casefold() and brand.casefold() not in translated.casefold():
        return False
    return True

def valid_pair(product, pair):
    if not isinstance(pair, dict):
        return False
    return (safe_translation(product["name"], pair.get("name"), product["brand"], 500)
            and safe_translation(product["description"], pair.get("description"), product["brand"], 12000)
            and pair["description"].strip().casefold() != product["description"].strip().casefold())

def build_overlay(catalog, previous, engine, translate):
    if (catalog.get("version") != 1 or catalog.get("merchantId") != "vivelavita"
            or catalog.get("feedId") != "pt-top2000" or catalog.get("stale") is True
            or not isinstance(catalog.get("products"), list) or not 1 <= len(catalog["products"]) <= 300):
        raise ValueError("invalid_catalog")
    products = catalog["products"]
    previous_entries = previous.get("entries", {}) if (
        isinstance(previous, dict) and previous.get("schema") == 1
        and previous.get("sourceLanguage") == "pt-PT" and previous.get("engine") == engine
    ) else {}
    if not isinstance(previous_entries, dict):
        previous_entries = {}
    entries = {}
    failures = 0
    reused = 0
    for p in products:
        if (not isinstance(p, dict) or not isinstance(p.get("id"), str)
                or not re.fullmatch(r"[0-9]+(?:-[0-9]+)?", p["id"])
                or p["id"] in entries
                or any(not isinstance(p.get(k), str) or not p[k].strip()
                       for k in ("name", "description", "brand"))):
            raise ValueError("invalid_product")
        digest = source_hash(p)
        row = previous_entries.get(p["id"], {})
        prior = row.get("translations", {}) if isinstance(row, dict) and row.get("sourceHash") == digest else {}
        if not isinstance(prior, dict):
            prior = {}
        translations = {}
        for language in LANGUAGES:
            pair = prior.get(language)
            if valid_pair(p, pair):
                translations[language] = {"name": pair["name"], "description": pair["description"]}
                reused += 1
                continue
            try:
                pair = {k: " ".join(translate(p[k], language).split()) for k in ("name", "description")}
                if not valid_pair(p, pair):
                    raise ValueError("translation_integrity")
                translations[language] = pair
            except Exception:
                failures += 1
        entries[p["id"]] = {"sourceHash": digest, "translations": translations}
    if failures:
        raise ValueError(f"translation_coverage_failed rejected={failures} total={len(products)*len(LANGUAGES)}")
    return {"schema": 1, "sourceLanguage": "pt-PT", "engine": engine, "entries": entries}, reused

def argos_translator():
    from argostranslate import translate
    installed = {language.code: language for language in translate.get_installed_languages()}
    if not all(code in installed for code in ("pt", *LANGUAGES)):
        raise ValueError("local_models_missing")
    engines = {code: installed["pt"].get_translation(installed[code]) for code in LANGUAGES}
    if any(engine is None for engine in engines.values()):
        raise ValueError("local_model_direction_missing")
    return lambda text, language: engines[language].translate(text)

def read_json(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_OVERLAY_BYTES:
        raise ValueError("invalid_local_file")
    return json.loads(path.read_text(encoding="utf-8"))

def atomic_write(path, data):
    if path.is_symlink():
        raise ValueError("overlay_symlink")
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(raw) > MAX_OVERLAY_BYTES:
        raise ValueError("overlay_size")
    fd, name = tempfile.mkstemp(prefix=".translations-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as file:
            file.write(raw)
            file.flush()
            os.fsync(file.fileno())
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--engine-id", required=True, help="Reviewed local model versions/checksums")
    args = parser.parse_args()
    if args.catalog.resolve() == args.output.resolve():
        raise SystemExit("REFUSE_CATALOG_OVERWRITE")
    if not args.engine_id.strip() or len(args.engine_id)>200:
        raise SystemExit("INVALID_ENGINE_ID")
    try:
        catalog = read_json(args.catalog)
        previous = read_json(args.output) if args.output.exists() else {}
        overlay, reused = build_overlay(catalog, previous, args.engine_id, argos_translator())
        atomic_write(args.output, overlay)
    except ValueError as exc:
        # Never log product text, file contents, or credentials.
        raise SystemExit("TRANSLATION_OVERLAY_FAILED: " + (str(exc) if re.fullmatch(r"[a-z_=0-9 ]+", str(exc)) else "validation")) from None
    except Exception:
        raise SystemExit("TRANSLATION_OVERLAY_FAILED: local_engine_or_io") from None
    print(f"TRANSLATION_OVERLAY=PASS products={len(overlay['entries'])} languages=4 reused={reused}")

if __name__ == "__main__":
    main()
