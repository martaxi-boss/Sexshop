#!/usr/bin/env python3
"""Candidate offline worker; not installed or enabled by the application build.

The source is read-only. Publish independently validated pairs to the local
sidecar using one writer lock and atomic replacement. Stale source hashes
prevent an obsolete translation from being rendered during a feed refresh.
"""
import argparse
from datetime import datetime, timezone
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import stat
import time

SPEC = importlib.util.spec_from_file_location(
    "translation_builder", Path(__file__).with_name("build-catalog-translations.py"))
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)


def read_source(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError("invalid_source")
    data = builder.read_json(path)
    stamp = datetime.fromisoformat(data["updatedAt"].replace("Z", "+00:00"))
    age = (datetime.now(timezone.utc) - stamp).total_seconds()
    if not -300 <= age <= 72 * 3600 or not 200 <= len(data["products"]) <= 300:
        raise ValueError("source_not_fresh")
    keys = sorted((p["id"], builder.source_hash(p)) for p in data["products"])
    snapshot = hashlib.sha256(json.dumps(keys, separators=(",", ":")).encode()).hexdigest()
    return data, snapshot


def refresh(catalog_path, output_path, engine_id, translate, max_attempts, budget_seconds):
    """Caller owns the exclusive writer lock. No content or paths in logs."""
    if (output_path != catalog_path.with_name(catalog_path.name + ".translations.json")
            or output_path.is_symlink()):
        raise ValueError("invalid_sidecar")
    source, snapshot = read_source(catalog_path)
    try:
        previous = builder.read_json(output_path) if output_path.exists() else {}
    except (ValueError, UnicodeError):
        # A corrupt optional cache must not permanently stop automatic
        # refresh. Do not ignore filesystem permission errors or symlinks.
        if not output_path.is_file() or output_path.is_symlink():
            raise
        previous = {}
        print("TRANSLATION_REFRESH_INVALID_CACHE=REBUILD")
    deadline = time.monotonic() + budget_seconds
    overlay, reused = builder.build_overlay(
        source, previous, engine_id, translate, incremental=True,
        max_attempts=max_attempts, can_continue=lambda: time.monotonic() < deadline)
    _, latest_snapshot = read_source(catalog_path)
    if snapshot != latest_snapshot:
        print("TRANSLATION_REFRESH_SOURCE_CHANGED=RETRY")
        return
    if overlay != previous:
        builder.atomic_write(output_path, overlay)
        # Persist the directory entry as well as file contents.
        fd = os.open(output_path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    print(json.dumps({"translation_refresh": "complete" if not overlay["pending"] else "pending",
                      "products": len(overlay["entries"]), "reused": reused,
                      "pending": overlay["pending"],
                      "review_required": len(overlay["reviewRequired"])}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--engine-id", required=True)
    parser.add_argument("--max-attempts", type=int, default=24)
    parser.add_argument("--budget-seconds", type=int, default=240)
    args = parser.parse_args()
    catalog = args.catalog
    output = catalog.with_name(catalog.name + ".translations.json")
    if (not catalog.is_absolute() or catalog.resolve() != catalog
            or output.is_symlink() or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,200}", args.engine_id)
            or not 1 <= args.max_attempts <= 1200 or not 1 <= args.budget_seconds <= 900):
        raise SystemExit("TRANSLATION_REFRESH_INVALID_CONFIG")
    lock_path = output.with_name(output.name + ".lock")
    fd = None
    try:
        fd = os.open(lock_path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise ValueError("invalid_lock")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("TRANSLATION_REFRESH_ALREADY_RUNNING")
            return
        engine = None

        def get_engine():
            nonlocal engine
            if engine is None:
                engine = builder.argos_translator()
            return engine

        def lazy(text, language):
            return get_engine()(text, language)

        def protected(text, language, brand):
            return get_engine().translate_with_brand(text, language, brand)

        lazy.translate_with_brand = protected

        # Keep the same mutable counter for the entire worker lifetime.
        # Build_overlay inspects the per-pair delta; initialize before the
        # first invocation and use a proxy that remains stable afterwards.
        class RecoveryStats:
            def get(self, name, default=0):
                return engine.numeric_recovery_stats.get(name, default) if engine else default
        lazy.numeric_recovery_stats = RecoveryStats()
        refresh(catalog, output, args.engine_id, lazy, args.max_attempts, args.budget_seconds)
    except Exception:
        raise SystemExit("TRANSLATION_REFRESH_FAILED") from None
    finally:
        if fd is not None:
            os.close(fd)


if __name__ == "__main__":
    main()
