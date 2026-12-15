#!/usr/bin/env bash
set -Eeuo pipefail
# Synchronize the reviewed local overlay; never import the upstream shop again.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
test -f overrides/apps/ecommerce-shop-demo/src/app/page.tsx
test -d apps/ecommerce-shop-demo
cp -a overrides/apps/. apps/
node scripts/check-source-mirror.mjs
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p test_source_hygiene.py -v
