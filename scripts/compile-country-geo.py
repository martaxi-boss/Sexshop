#!/usr/bin/env python3
"""Build a project-local Nginx country table from DB-IP Country Lite CSV.
Only the four supported non-default countries are emitted. Never send visitor IPs.
DB-IP Country Lite data: https://db-ip.com/ (CC BY 4.0).
"""
import argparse
import csv
import gzip
import ipaddress
import re
from collections import Counter
from pathlib import Path

COUNTRIES = frozenset(("PT", "ES", "FR", "DE"))
MAX_ROWS = 8_000_000
MAX_PREFIXES = 1_000_000


def compile_ranges(rows):
    counts = Counter()
    seen = Counter()
    last = {}
    prefixes = []
    for i, row in enumerate(rows, 1):
        if i > MAX_ROWS or len(row) != 3:
            raise ValueError("invalid_or_oversized_source")
        first, end, country = row
        a, b = ipaddress.ip_address(first), ipaddress.ip_address(end)
        if a.version != b.version or int(a) > int(b) or not re.fullmatch(r"[A-Z]{2}", country):
            raise ValueError("invalid_country_range")
        if int(a) <= last.get(a.version, -1):
            raise ValueError("unsorted_or_overlapping_range")
        last[a.version] = int(b)
        seen[a.version] += 1
        if country in COUNTRIES:
            counts[country] += 1
            for net in ipaddress.summarize_address_range(a, b):
                prefixes.append(f"{net} {country};\n")
                if len(prefixes) > MAX_PREFIXES:
                    raise ValueError("too_many_prefixes")
    if set(counts) != COUNTRIES or not seen[4] or not seen[6]:
        raise ValueError("incomplete_country_database")
    return prefixes, counts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.stat().st_size > 64 * 1024 * 1024:
        raise ValueError("compressed_source_too_large")
    with gzip.open(args.source, "rt", encoding="ascii", newline="") as stream:
        prefixes, counts = compile_ranges(csv.reader(stream))
    args.output.write_text("# DB-IP Country Lite, https://db-ip.com/ (CC BY 4.0)\n" + "".join(prefixes), encoding="ascii")
    print("GEO_COUNTRY_TABLE=PASS countries=4 prefixes=" + str(len(prefixes)))


if __name__ == "__main__":
    main()
