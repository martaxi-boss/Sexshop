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

NUMBER_LITERAL = re.compile(r"\d+(?:[.,]\d+)*")
NUMBER_SEQUENCE_LITERAL = re.compile(r"\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+(?:[.,]\d+)*")
REFERENCE_LITERAL = re.compile(
    r"(?<!\w)[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9]*\+|"
    r"(?<!\w)[A-Za-zÀ-ÿ]+[A-Za-zÀ-ÿ0-9]*\d[A-Za-zÀ-ÿ0-9+]*"
)
NUMBER_MARKER = re.compile(r"\[\s*\[\s*(QZ[A-Z]{2})\s*\]\s*\]", re.I)


def number_sequence(value):
    # The source catalogue uses Portuguese notation: 1.000 and the French
    # grouping 1 000 have the same value. A comma in 1,000 can be a decimal
    # mark; never conflate it with either thousands notation. Keep mixed
    # grouping/decimal forms conservative until they can be parsed exactly.
    def canonical(x):
        if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", x):
            return x.replace(".", "")
        if re.fullmatch(r"\d{1,3}(?:[ \u00a0\u202f]\d{3})+", x):
            return re.sub(r"[ \u00a0\u202f]", "", x)
        if re.fullmatch(r"\d{1,3},\d{3}", x):
            return x
        return x.replace(",", ".")
    return tuple(canonical(m.group()) for m in NUMBER_SEQUENCE_LITERAL.finditer(value))


def numbers(value):
    return Counter(number_sequence(value))


def reference_sequence(value):
    """Keep source model codes and marked names, including their accents."""
    return tuple(m.group() for m in REFERENCE_LITERAL.finditer(value))


REFERENCE_MARKER = re.compile(r"\[\s*\[\s*(RF[A-Z]{2})\s*\]\s*\]", re.I)
REFERENCE_MARKER_RESIDUE = re.compile(r"\bRF[A-Z]{2}\b", re.I)


def mask_references(source):
    """Protect exact source model tokens without guessing target positions."""
    if "[[" in source or "]]" in source or REFERENCE_MARKER_RESIDUE.search(source):
        raise ValueError("ambiguous_reference_marker")
    matches = list(REFERENCE_LITERAL.finditer(source))
    if not 1 <= len(matches) <= 64:
        raise ValueError("reference_marker_limit")
    pieces, protected, end = [], {}, 0
    for i, match in enumerate(matches):
        label = "RF" + chr(65+i//26) + chr(65+i%26)
        pieces.extend((source[end:match.start()], "[["+label+"]]"))
        protected[label] = match.group()
        end = match.end()
    pieces.append(source[end:])
    return "".join(pieces), protected


def restore_references(candidate, protected):
    if not isinstance(candidate, str):
        return None
    labels = [match.group(1).upper() for match in REFERENCE_MARKER.finditer(candidate)]
    if labels != list(protected):
        return None
    remainder = REFERENCE_MARKER.sub("", candidate)
    if "[[" in remainder or "]]" in remainder or REFERENCE_MARKER_RESIDUE.search(remainder):
        return None
    return REFERENCE_MARKER.sub(lambda match: protected[match.group(1).upper()], candidate)


def numeric_candidate(source, candidates):
    """Select the highest-ranked candidate preserving each segment's values.

    A multiset is still checked at the final product level. At each model
    direction require the original order as well, so two measurements cannot
    simply exchange positions and pass the numeric gate.
    """
    expected = number_sequence(source)
    for result in candidates:
        if (isinstance(result, str) and result.strip()
                and number_sequence(result) == expected
                and not NUMBER_MARKER.search(result)):
            return result.strip()
    return None


def mask_numeric_literals(source):
    """Protect original numeric strings only for the bounded recovery path.

    Markers have letters, not digits. Do not mask an ambiguous existing marker
    or silently invent more labels than the bounded scheme supports.
    """
    if NUMBER_MARKER.search(source) or "[[" in source or "]]" in source:
        raise ValueError("ambiguous_numeric_marker")
    protected = {}

    def mask(match):
        i = len(protected)
        if i >= 26 * 26:
            raise ValueError("numeric_marker_limit")
        label = "QZ" + chr(65 + i // 26) + chr(65 + i % 26)
        protected[label] = match.group()
        return "[[" + label + "]]"

    return NUMBER_LITERAL.sub(mask, source), protected


def restore_numeric_literals(candidate, protected):
    """Restore only unambiguous markers in their original order.

    Never match a missing or invented number by proximity, substitute guessed
    values, or accept unprotected digits from the model. Whitespace/case in
    the exact marker syntax may vary, but its identity must not.
    """
    if not isinstance(candidate, str) or not candidate.strip():
        return None
    labels = [m.group(1).upper() for m in NUMBER_MARKER.finditer(candidate)]
    if labels != list(protected) or NUMBER_LITERAL.search(candidate):
        return None
    result = NUMBER_MARKER.sub(lambda m: protected[m.group(1).upper()], candidate)
    if "[[" in result or "]]" in result or re.search(r"\bQZ[A-Z]{2}\b", result, re.I):
        return None
    return result.strip()


# Last-resort reconstruction uses immutable original number-bearing tokens
# (including attached signs, product-code characters and decimal punctuation).
# Keep common language-independent technical units beside those tokens.
# This is a separate, explicitly reviewable route, not a semantic guarantee.
NUMERIC_ANCHOR = re.compile(
    r"(?<!\S)\S*\d\S*(?:[ \t]+(?:mm|cm|km|m|mg|kg|g|mL|ml|L|l|"
    r"kHz|MHz|Hz|mAh|Ah|mV|kV|V|mA|A|kW|W|Wh|kWh|"
    r"°C|°F|°|%|MPa|kPa|Pa|bar|dB|rpm)(?=$|[\s,.;:!?)/]))?"
)
TECHNICAL_SEPARATOR = re.compile(r"[\s×xX+\-−–—±*/:.,;()\[\]°%]+")


def clause_candidate(source, infer):
    """Retry at natural clause boundaries, retaining punctuation and order."""
    clauses = re.split(r"(?<=[;:])\s+|(?<=,)\s+(?!\d)", source)
    if not 2 <= len(clauses) <= 24:
        return None
    results = []
    for clause in clauses:
        if not clause:
            continue
        result = numeric_candidate(clause, infer(clause, 1))
        if result is None:
            result = numeric_candidate(clause, infer(clause, 4))
        if result is None:
            return None
        results.append(result)
    return numeric_candidate(source, [" ".join(results)])


def literal_anchored_candidate(source, infer):
    """Translate only surrounding prose, copying exact technical literals.

    The model cannot change a protected literal because it never receives it.
    Preserve local whitespace/punctuation and common unit symbols. Every prose
    fragment must yield a valid model result with no added numbers. Reject
    ambiguous markers, excessive fragmentation or any final numeric mismatch.
    The reconstructed wording still requires semantic review before publication.
    """
    if NUMBER_MARKER.search(source) or "[[" in source or "]]" in source:
        return None
    anchors = list(NUMERIC_ANCHOR.finditer(source))
    if not 1 <= len(anchors) <= 64:
        return None
    anchor_numbers = tuple(value for match in anchors
                           for value in number_sequence(match.group()))
    if anchor_numbers != number_sequence(source):
        return None

    def translate_prose(fragment):
        if not fragment or TECHNICAL_SEPARATOR.fullmatch(fragment):
            return fragment
        if NUMBER_LITERAL.search(fragment):
            return None
        first = next((i for i, char in enumerate(fragment) if char.isalpha()), None)
        if first is None:
            return fragment
        last = max(i for i, char in enumerate(fragment) if char.isalpha()) + 1
        prose = fragment[first:last]
        result = numeric_candidate(prose, infer(prose, 1))
        if result is None:
            result = numeric_candidate(prose, infer(prose, 4))
        if (result is None or "[[" in result or "]]" in result
                or re.search(r"\bQZ[A-Z]{2}\b", result, re.I)
                or re.search(r"[\x00-\x1f\x7f<>]", result)):
            return None
        # The source owns punctuation at both edges of an immutable anchor.
        # Avoid injecting punctuation at the edges of an isolated fragment.
        result = result.strip(" \t\r\n.,;:!?")
        if not result or not any(c.isalpha() for c in result):
            return None
        return fragment[:first] + result + fragment[last:]

    output = []
    end = 0
    for anchor in anchors:
        prose = translate_prose(source[end:anchor.start()])
        if prose is None:
            return None
        output.extend((prose, anchor.group()))
        end = anchor.end()
    tail = translate_prose(source[end:])
    if tail is None:
        return None
    output.append(tail)
    return numeric_candidate(source, ["".join(output)])


def translate_numeric_segment(source, infer, stats):
    """Use model hypotheses and bounded, strictly checked recovery routes.

    No acceptance rule is weakened. Reject unresolved cases instead of
    inventing numbers or accepting incomplete translations.
    """
    first = infer(source, 1)
    result = numeric_candidate(source, first)
    if result is not None:
        return result

    # Ask the same model for alternative hypotheses before altering the input.
    alternatives = infer(source, 4)
    result = numeric_candidate(source, alternatives)
    if result is not None:
        stats["alternative_hypothesis"] += 1
        return result

    if NUMBER_LITERAL.search(source):
        masked, protected = mask_numeric_literals(source)
        for candidate in infer(masked, 4):
            restored = restore_numeric_literals(candidate, protected)
            result = numeric_candidate(source, [restored])
            if result is not None:
                stats["protected_literal_recovery"] += 1
                return result
    result = clause_candidate(source, infer)
    if result is not None:
        stats["clause_recovery"] += 1
        return result

    result = literal_anchored_candidate(source, infer)
    if result is not None:
        stats["literal_anchored_recovery_review_required"] += 1
        return result

    stats["unresolved_numeric_segment"] += 1
    raise ValueError("numeric_segment_integrity")

# Preserve the supplier's literal brand in every direction, including the
# English pivot. Prefix forcing only constrains the start of a translation.
# These markers are distinct from the existing numeric markers; nothing is
# restored unless each original marker occurs exactly once and in order.
BRAND_MARKER = re.compile(r"\[\s*\[\s*(BZ[A-Z]{2})\s*\]\s*\]", re.I)
BRAND_MARKER_RESIDUE = re.compile(r"\bBZ[A-Z]{2}\b", re.I)


def brand_pattern(brand, mode):
    if mode not in ("raw", "term"):
        raise ValueError("invalid_brand_matching_mode")
    literal = re.escape(brand)
    return r"(?<!\w)" + literal + r"(?!\w)" if mode == "term" else literal


def brand_count(text, brand, mode="raw"):
    if not brand:
        return 0
    return len(re.findall(brand_pattern(brand.casefold(), mode), text.casefold()))


def trademark_sequence(text, brand):
    """Keep registered/trademark symbols attached to their source brand."""
    if not brand:
        return ((), tuple(c for c in text if c in ("™", "®")))
    return (tuple(text[m.end():m.end()+1] for m in brand_spans(text, brand)
                  if text[m.end():m.end()+1] in ("™", "®")),
            tuple(c for c in text if c in ("™", "®")))


def brand_mode(source, brand):
    """Diagnostic classification only; production validation uses raw matching.

    Run 49209280376 disproved complete-term matching as a general improvement.
    Keep this helper only to classify aggregate diagnostic evidence.
    """
    return ("term" if brand_count(source, brand, "raw") == brand_count(source, brand, "term")
            else "raw")


def brand_spans(source, brand, mode="raw"):
    if not brand:
        return []
    matches = [m for m in re.finditer(brand_pattern(brand, mode), source, re.I)
               if m.group().casefold() == brand.casefold()]
    if len(matches) != brand_count(source, brand, mode):
        raise ValueError("ambiguous_brand_span")
    return matches


def brand_occurrences_preserved(source, candidate, brand, mode="raw"):
    """Keep the original literal count AND never lose a complete source term.

    Raw matching remains conservative for embedded product identifiers.
    A raw count alone can falsely approve a standalone brand X that has
    vanished into a word such as 'example'. Do not switch to term-only
    matching globally: the prior real-data comparison rejected that policy.
    """
    count = brand_count(source, brand, mode)
    if not count:
        return True
    if brand_count(candidate, brand, mode) != count:
        return False
    return (mode != "raw" or
            brand_count(candidate, brand, "term") >= brand_count(source, brand, "term"))


def preserve_brand_spelling(source, candidate, brand, mode="raw"):
    """Match literal occurrences, never invent a missing brand or append one."""
    if not isinstance(candidate, str) or not candidate.strip():
        return None
    count = brand_count(source, brand, mode)
    if not count:
        return candidate
    if not brand_occurrences_preserved(source, candidate, brand, mode):
        return None
    try:
        originals = brand_spans(source, brand, mode)
        matches = brand_spans(candidate, brand, mode)
    except ValueError:
        return None
    pieces, end = [], 0
    for original, match in zip(originals, matches):
        pieces.extend((candidate[end:match.start()], original.group()))
        end = match.end()
    pieces.append(candidate[end:])
    return "".join(pieces)


def mask_brand(source, brand, mode="raw"):
    if "[[" in source or "]]" in source or BRAND_MARKER_RESIDUE.search(source):
        raise ValueError("ambiguous_brand_marker")
    spans = brand_spans(source, brand, mode)
    if not 1 <= len(spans) <= 64:
        raise ValueError("brand_marker_limit")
    parts, protected, end = [], {}, 0
    for i, span in enumerate(spans):
        label = "BZ" + chr(65+i//26) + chr(65+i%26)
        parts.extend((source[end:span.start()], "[["+label+"]]"))
        protected[label] = span.group()
        end = span.end()
    parts.append(source[end:])
    return "".join(parts), protected


def restore_brand(candidate, protected):
    if not isinstance(candidate, str):
        return None
    labels = [m.group(1).upper() for m in BRAND_MARKER.finditer(candidate)]
    if labels != list(protected):
        return None
    # Check for extra/broken labels before adding back the source spelling.
    remainder = BRAND_MARKER.sub("", candidate)
    if "[[" in remainder or "]]" in remainder or BRAND_MARKER_RESIDUE.search(remainder):
        return None
    return BRAND_MARKER.sub(lambda m: protected[m.group(1).upper()], candidate)


def valid_brand_result(source, candidate, brand, mode="raw", *, stats=None, stage="candidate"):
    # Report only fixed reason names. Never report the brand, text or ID.
    reason = None
    if not isinstance(candidate, str) or not candidate.strip():
        reason = "empty_or_marker_roundtrip"
    elif brand_count(source, brand, mode) != brand_count(candidate, brand, mode):
        reason = ("missing_occurrence" if brand_count(candidate, brand, mode) <
                  brand_count(source, brand, mode) else "extra_occurrence")
        if (mode == "raw" and brand_count(source, brand, "term") > 0
                and brand_count(source, brand, "term") == brand_count(candidate, brand, "term")):
            reason = "raw_mismatch_with_equal_complete_terms"
    elif not brand_occurrences_preserved(source, candidate, brand, mode):
        reason = "complete_brand_term_lost"
    result = preserve_brand_spelling(source, candidate, brand, mode) if reason is None else None
    if reason is None and result is None:
        reason = "ambiguous_span"
    if reason is None and number_sequence(source) != number_sequence(result):
        reason = "numeric_sequence"
    if reason is None and reference_sequence(source) != reference_sequence(result):
        reason = "model_reference"
    if reason is None:
        try:
            if trademark_sequence(source, brand) != trademark_sequence(result, brand):
                reason = "trademark_symbol"
        except ValueError:
            reason = "ambiguous_span"
    if reason is None and re.search(r"[\x00-\x1f\x7f<>]", result):
        reason = "invalid_text"
    if reason is not None:
        if stats is not None:
            stats["brand_validation:"+stage+":"+reason] += 1
        return None
    if (stats is not None and mode == "term"
            and brand_count(source, brand, "raw") != brand_count(result, brand, "raw")):
        stats["brand_incidental_substring_distinguished"] += 1
    return result


def brand_guarded_edge(source, brand, run, stats, mode=None):
    """Normal hypotheses first; bounded placeholder recovery on mismatch.

    run(text, brand) is one actual local model direction. Do not repair a
    brand by guessing its target position. If the context-preserving marker
    route fails, exact source spans may be copied with surrounding text
    translated separately, but that reconstruction requires editorial review.
    """
    source = " ".join(source.split())
    brand = " ".join(brand.split())
    mode = "raw" if mode is None else mode
    if not brand_count(source, brand, mode):
        return run(source, "")
    if brand_count(source, brand, "raw") != brand_count(source, brand, "term"):
        stats["brand_source_contains_embedded_occurrence:"+mode] += 1
    prior_error = None
    try:
        plain = run(source, brand)
    except ValueError as exc:
        if str(exc) != "numeric_segment_integrity":
            raise
        prior_error = exc
        plain = None
    accepted = valid_brand_result(source, plain, brand, mode, stats=stats, stage="plain")
    if accepted is not None:
        return accepted
    stats["brand_guard_recovery_attempted"] += 1
    try:
        masked, protected = mask_brand(source, brand, mode)
        restored = restore_brand(run(masked, ""), protected)
        accepted = valid_brand_result(source, restored, brand, mode, stats=stats, stage="marker")
        if accepted is not None:
            stats["brand_marker_recovery"] += 1
            return accepted
    except ValueError as exc:
        if str(exc) not in {"ambiguous_brand_span", "ambiguous_brand_marker",
                            "brand_marker_limit", "ambiguous_numeric_marker",
                            "numeric_segment_integrity", "translation_token_limit"}:
            raise
        stats["brand_marker_exception:"+str(exc)] += 1

    # Last resort: exact immutable brand spans, no inferred placement.
    # Never label a fragmented translation as ready for automatic publication.
    try:
        spans = brand_spans(source, brand, mode)
        if not 1 <= len(spans) <= 16:
            stats["brand_fragment_span_limit"] += 1
            raise ValueError("brand_segment_integrity")
        def reconstruct(*, preserve_boundaries=False):
            def prose(fragment):
                if not fragment or not any(c.isalpha() for c in fragment):
                    return fragment
                if preserve_boundaries:
                    # A model can discard punctuation at a fragment edge.
                    # Those original separators belong to the immutable
                    # brand boundary: never translate or reconstruct them.
                    left = re.match(r"\W*", fragment).end()
                    right = len(fragment)-re.match(r"\W*", fragment[::-1]).end()
                else:
                    left = len(fragment)-len(fragment.lstrip())
                    right = len(fragment.rstrip())
                core = fragment[left:right]
                result = run(core, "")
                if (not isinstance(result, str) or not any(c.isalpha() for c in result)
                        or number_sequence(core) != number_sequence(result)):
                    raise ValueError("brand_segment_integrity")
                return fragment[:left]+result.strip()+fragment[right:]
            parts, end = [], 0
            for span in spans:
                parts.extend((prose(source[end:span.start()]), span.group()))
                end = span.end()
            parts.append(prose(source[end:]))
            return "".join(parts)

        candidate = reconstruct()
        accepted = valid_brand_result(source, candidate, brand, mode, stats=stats, stage="fragment")
        if (accepted is None and mode == "raw"
                and brand_count(source, brand, "raw") == brand_count(candidate, brand, "raw")
                and brand_count(candidate, brand, "term") < brand_count(source, brand, "term")
                and number_sequence(candidate) == number_sequence(source)):
            # Precisely the observed failure: all literal spans survived
            # but a translated neighboring fragment swallowed a separator.
            # Retry only once, freezing the source's edge punctuation.
            # The existing raw, complete-term and numeric gates still apply.
            stats["brand_boundary_recovery_attempted"] += 1
            candidate = reconstruct(preserve_boundaries=True)
            accepted = valid_brand_result(source, candidate, brand, mode, stats=stats,
                                          stage="fragment_boundary")
            if accepted is not None:
                stats["brand_boundary_recovery"] += 1
        if accepted is not None:
            stats["brand_anchored_recovery_review_required"] += 1
            return accepted
    except ValueError as exc:
        if str(exc) not in {"ambiguous_brand_span", "brand_segment_integrity",
                            "numeric_segment_integrity", "translation_token_limit"}:
            raise
        stats["brand_fragment_exception:"+str(exc)] += 1
    stats["unresolved_brand_segment"] += 1
    if prior_error is not None:
        raise prior_error
    raise ValueError("brand_segment_integrity")


def recovery_review_count(stats):
    return (stats.get("literal_anchored_recovery_review_required", 0)
            + stats.get("brand_anchored_recovery_review_required", 0)
            + stats.get("brand_segmented_recovery_review_required", 0))


def translate_catalog_field(translate, product, field, language):
    # Both the production candidate and the evaluation exercise this exact path.
    protected = getattr(translate, "translate_with_brand", None)
    value = (protected(product[field], language, product["brand"]) if callable(protected)
             else translate(product[field], language))
    return " ".join(value.split())


def safe_translation(source, translated, brand, limit, *, matching_mode=None):
    if not isinstance(translated, str):
        return False
    if not translated.strip() or len(translated) > limit or re.search(r"[\x00-\x1f\x7f<>]", translated):
        return False
    if numbers(source) != numbers(translated):
        return False
    if reference_sequence(source) != reference_sequence(translated):
        return False
    try:
        if trademark_sequence(source, brand) != trademark_sequence(translated, brand):
            return False
    except ValueError:
        return False
    mode = "raw" if matching_mode is None else matching_mode
    if not brand_occurrences_preserved(source, translated, brand, mode):
        return False
    return True

def valid_pair(product, pair, *, matching_mode=None):
    if not isinstance(pair, dict):
        return False
    return (safe_translation(product["name"], pair.get("name"), product["brand"], 500, matching_mode=matching_mode)
            and safe_translation(product["description"], pair.get("description"), product["brand"], 12000, matching_mode=matching_mode)
            and pair["description"].strip().casefold() != product["description"].strip().casefold())

def build_overlay(catalog, previous, engine, translate, *, incremental=False,
                  max_attempts=1200, can_continue=lambda: True):
    """Strict certification by default; bounded, fair per-language refresh opt-in.

    Neither strict nor incremental mode publishes a failed pair or an
    unreviewed anchored recovery. Retain every valid, current translation;
    discard removed IDs and stale source hashes even on partial success.
    """
    if (catalog.get("version") != 1 or catalog.get("merchantId") != "vivelavita"
            or catalog.get("feedId") != "pt-top2000" or catalog.get("stale") is True
            or not isinstance(catalog.get("products"), list) or not 1 <= len(catalog["products"]) <= 300):
        raise ValueError("invalid_catalog")
    if type(max_attempts) is not int or not 1 <= max_attempts <= 1200:
        raise ValueError("invalid_attempt_limit")
    products = catalog["products"]
    previous_ok = (isinstance(previous, dict) and previous.get("schema") == 1
                   and previous.get("sourceLanguage") == "pt-PT"
                   and previous.get("engine") == engine
                   and (not incremental or previous.get("mode") == "incremental-v1"))
    previous_entries = previous.get("entries", {}) if previous_ok else {}
    if not isinstance(previous_entries, dict):
        previous_entries = {}
    entries, pending = {}, []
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
            else:
                pending.append(((p["id"], language), p))
        entries[p["id"]] = {"sourceHash": digest, "translations": translations}

    # Validate all products before inference. Rotate across the ordered keys,
    # including when the preceding key disappeared, to avoid starvation.
    cursor = previous.get("retryAfterKey") if previous_ok and incremental else None
    cursor = tuple(cursor) if (isinstance(cursor, list) and len(cursor) == 2
             and isinstance(cursor[0], str) and re.fullmatch(r"[0-9]+(?:-[0-9]+)?", cursor[0])
             and cursor[1] in LANGUAGES) else None
    if incremental:
        pending.sort(key=lambda item: item[0])
        if cursor:
            split = next((i for i, item in enumerate(pending) if item[0] > cursor), len(pending))
            pending = pending[split:] + pending[:split]

    review_keys = set()
    if previous_ok and incremental:
        old_reviews = previous.get("reviewRequired", [])
        if isinstance(old_reviews, list):
            missing_keys = {key for key, _ in pending}
            for item in old_reviews[:1200]:
                if (isinstance(item, list) and len(item) == 2
                        and isinstance(item[0], str) and isinstance(item[1], str)
                        and tuple(item) in missing_keys
                        and isinstance(previous_entries.get(item[0]), dict)
                        and previous_entries[item[0]].get("sourceHash") == entries[item[0]]["sourceHash"]):
                    review_keys.add(tuple(item))

    failures = 0
    attempted = 0
    last_key = cursor
    for key, p in pending:
        if incremental and (attempted >= max_attempts or not can_continue()):
            break
        attempted += 1
        last_key = key
        product_id, language = key
        stats = getattr(translate, "numeric_recovery_stats", {})
        before = recovery_review_count(stats)
        try:
            pair = {k: translate_catalog_field(translate, p, k, language) for k in ("name", "description")}
            if not valid_pair(p, pair):
                raise ValueError("translation_integrity")
            if recovery_review_count(stats) > before:
                review_keys.add(key)
                raise ValueError("translation_review_required")
            entries[product_id]["translations"][language] = pair
            review_keys.discard(key)
        except Exception:
            failures += 1

    total = len(products) * len(LANGUAGES)
    available = sum(len(row["translations"]) for row in entries.values())
    if not incremental and available != total:
        raise ValueError(f"translation_coverage_failed rejected={failures} total={total}")
    overlay = {"schema": 1, "sourceLanguage": "pt-PT", "engine": engine, "entries": entries}
    if incremental:
        overlay.update(mode="incremental-v1", pending=total-available,
                       retryAfterKey=list(last_key) if available != total and last_key else None,
                       reviewRequired=[list(key) for key in sorted(review_keys)])
    return overlay, reused


# Explicit routes over the four reviewed model directions. No automatic
# discovery of composite translations, remote providers, or identity fallback.
ROUTES = {
    "es": (("pt", "es"),),
    "en": (("pt", "en"),),
    "fr": (("pt", "en"), ("en", "fr")),
    "de": (("pt", "en"), ("en", "de")),
}
MODEL_VERSIONS = {("pt", "es"): "1.0", ("pt", "en"): "1.9",
                  ("en", "fr"): "1.9", ("en", "de"): "1.3"}
MAX_SEGMENT_TOKENS = 120


def segment_text(text, encode, max_tokens=MAX_SEGMENT_TOKENS):
    """Split at sentence/word boundaries without dropping input text.

    The exact package tokenizer sets the limit, not a character heuristic.
    A single over-limit word is rejected instead of truncated.
    """
    if not isinstance(text, str) or not text.strip() or max_tokens < 1:
        raise ValueError("invalid_translation_input")
    parts = []
    for sentence in re.split(r"(?<=[.!?;])\s+", " ".join(text.split())):
        if len(encode(sentence)) <= max_tokens:
            parts.append(sentence)
            continue
        chunk = ""
        for word in sentence.split():
            candidate = (chunk + " " + word).strip()
            if len(encode(candidate)) <= max_tokens:
                chunk = candidate
                continue
            if not chunk or len(encode(word)) > max_tokens:
                raise ValueError("translation_token_limit")
            parts.append(chunk)
            chunk = word
        if chunk:
            parts.append(chunk)
    if " ".join(parts) != " ".join(text.split()):
        raise ValueError("translation_input_loss")
    return parts


def repeated_brand_segments(source, brand, encode, *, max_tokens=MAX_SEGMENT_TOKENS):
    """Split only at safe whitespace, never through an original brand span.

    Bound each recovery segment to eight occurrences and the real model's
    tokenizer limit, rather than raising the existing sixteen-span limit
    for arbitrary full descriptions. Retain sentence boundaries when possible.
    A long indivisible token or ambiguous source span fails closed.
    """
    source = " ".join(source.split())
    spans = brand_spans(source, brand, "raw")
    if not 17 <= len(spans) <= 256 or len(source) > 12000:
        raise ValueError("brand_repeated_source_limit")
    if not 1 <= max_tokens <= MAX_SEGMENT_TOKENS:
        raise ValueError("translation_token_limit")

    # A multiword brand is one indivisible atom. A brand containing an
    # internal period is not split by the normal sentence splitter here.
    boundaries = [i for i, char in enumerate(source) if char == " "
                  and not any(span.start() <= i < span.end() for span in spans)]
    atoms = []
    start = 0
    for stop in boundaries + [len(source)]:
        atom = source[start:stop]
        if atom:
            atoms.append(atom)
        start = stop+1

    def fits(text):
        count = brand_count(text, brand)
        if count > 8 or len(encode(text)) > max_tokens:
            return False
        # The protected marker round trip must also fit in the real model.
        # An already ambiguous marker source is not made less safe: it can
        # still use the existing literal-fragment path, which requires review.
        if count:
            try:
                masked, _ = mask_brand(text, brand)
            except ValueError:
                return True
            return len(encode(masked)) <= max_tokens
        return True

    segments, chunk = [], ""
    for atom in atoms:
        candidate = (chunk+" "+atom).strip()
        if not fits(candidate):
            if not chunk or not fits(atom):
                raise ValueError("brand_repeated_indivisible_segment")
            segments.append(chunk)
            chunk = atom
        else:
            chunk = candidate
        if chunk.endswith((".", "!", "?", ";")):
            segments.append(chunk)
            chunk = ""
        if len(segments) > 128:
            raise ValueError("brand_repeated_segment_limit")
    if chunk:
        segments.append(chunk)
    if (not 2 <= len(segments) <= 128 or " ".join(segments) != source
            or sum(brand_count(part, brand) for part in segments) != len(spans)
            or not all(fits(part) for part in segments)):
        raise ValueError("brand_repeated_segmentation_integrity")
    return segments


def recover_repeated_brand_field(source, brand, encode, run, stats):
    """Retry only the proven whole-description span-limit failure.

    Reuse the same per-direction guard on smaller, source-preserving
    segments. Revalidate *the whole field* afterwards. Any successful
    reassembly is explicitly review-required, not automatically published.
    """
    stats["brand_segmented_recovery_attempted"] += 1
    try:
        parts = repeated_brand_segments(source, brand, encode)
        results = []
        for part in parts:
            result = brand_guarded_edge(part, brand, run, stats, "raw")
            checked = valid_brand_result(part, result, brand, "raw", stats=stats,
                                         stage="bounded_segment")
            if checked is None:
                raise ValueError("brand_segment_integrity")
            results.append(checked)
        accepted = valid_brand_result(" ".join(source.split()), " ".join(results), brand,
                                      "raw", stats=stats, stage="bounded_reassembly")
        if accepted is None:
            raise ValueError("brand_segment_integrity")
        stats["brand_segmented_recovery_review_required"] += 1
        return accepted
    except ValueError as exc:
        # Fixed reason categories only; no source or generated text.
        if str(exc) not in {"brand_repeated_source_limit", "brand_repeated_indivisible_segment",
                            "brand_repeated_segment_limit", "brand_repeated_segmentation_integrity",
                            "ambiguous_brand_span", "brand_segment_integrity",
                            "numeric_segment_integrity", "translation_token_limit"}:
            raise
        stats["brand_segmented_recovery_failure:"+str(exc)] += 1
        raise ValueError("brand_segment_integrity") from None


def route_translator(edges):
    if set(edges) != set(MODEL_VERSIONS) or not all(callable(e) for e in edges.values()):
        raise ValueError("local_model_direction_missing")

    def translate_text(text, language):
        if language not in ROUTES:
            raise ValueError("unsupported_translation_language")
        for edge in ROUTES[language]:
            text = edges[edge](text)
            if not isinstance(text, str) or not text.strip():
                raise ValueError("empty_translation")
        return text
    return translate_text


class PresplitSentence:
    """Argos sentence-boundary interface for one already bounded segment."""
    def split_sentences(self, text):
        return [text]


def argos_translator():
    from importlib.metadata import version
    import ctranslate2
    from argostranslate import package, settings, translate
    # In v1.11.0 settings.py explicitly labels NONE as unsupported.
    # PackageTranslation.__init__ raises NotImplementedError in that mode;
    # get_installed_languages silently skips those packages. Use the same
    # release's apply_packaged_translation with its package tokenizer and
    # our explicit sentence-boundary interface, without patching the library.
    if version("argostranslate") != "1.11.0":
        raise ValueError("unexpected_argos_version")
    if (settings.model_provider.name != "OPENNMT" or settings.device != "cpu"
            or settings.chunk_type.name != "NONE" or settings.debug):
        raise ValueError("offline_engine_configuration")
    models = {}
    for pkg in package.get_installed_packages():
        if pkg.type != "translate":
            continue
        direction = (pkg.from_code, pkg.to_code)
        if (direction not in MODEL_VERSIONS or direction in models
                or str(pkg.package_version) != MODEL_VERSIONS[direction]
                or not hasattr(pkg, "tokenizer")
                or not (pkg.package_path / "model").is_dir()):
            raise ValueError("unexpected_local_model")
        models[direction] = pkg
    if set(models) != set(MODEL_VERSIONS):
        raise ValueError("local_models_missing")

    numeric_stats = Counter()

    def make_edge(pkg):
        engine = None

        def run(text, brand="", mode="raw", *, presplit=False):
            nonlocal engine
            if engine is None:
                engine = ctranslate2.Translator(
                    str(pkg.package_path / "model"), device="cpu",
                    inter_threads=settings.inter_threads,
                    intra_threads=settings.intra_threads,
                    compute_type=settings.compute_type,
                )
            def infer(part, count):
                # Masking can increase token count. Reject oversize recovery
                # input instead of truncating or silently resegmenting markers.
                if len(pkg.tokenizer.encode(part)) > MAX_SEGMENT_TOKENS:
                    return []
                result = translate.apply_packaged_translation(
                    pkg, part, engine, PresplitSentence(), num_hypotheses=count)
                return [item.value for item in result]

            translated = []
            if presplit:
                if not text.strip() or len(pkg.tokenizer.encode(text)) > MAX_SEGMENT_TOKENS:
                    raise ValueError("translation_token_limit")
                parts = [text]
            else:
                parts = segment_text(text, pkg.tokenizer.encode)
            for part in parts:
                try:
                    result = translate_numeric_segment(part, infer, numeric_stats)
                    if brand_count(part, brand, mode) and preserve_brand_spelling(part, result, brand, mode) is None:
                        # Prefer an actual alternative hypothesis that already
                        # contains the correct brand, before using placeholders.
                        for alternative in infer(part, 4):
                            alternative = valid_brand_result(part, alternative, brand, mode)
                            if alternative is not None:
                                result = alternative
                                numeric_stats["brand_alternative_hypothesis"] += 1
                                break
                    translated.append(result)
                except ValueError as exc:
                    if str(exc) == "numeric_segment_integrity":
                        direction = pkg.from_code + "-" + pkg.to_code
                        numeric_stats["unresolved:" + direction + (
                            ":with_digits" if NUMBER_LITERAL.search(part) else ":without_digits"
                        )] += 1
                    raise
            return " ".join(translated)

        return run

    edges = {direction: make_edge(pkg) for direction, pkg in models.items()}
    translator = route_translator(edges)

    def translate_with_brand(text, language, brand, *, matching_mode=None):
        if language not in ROUTES:
            raise ValueError("unsupported_translation_language")
        # Restore the previous, better-performing conservative policy.
        # The term-only experiment remains diagnostic, never the default.
        mode = "raw" if matching_mode is None else matching_mode
        brand = " ".join(brand.split())
        for direction in ROUTES[language]:
            edge = edges[direction]
            source = text
            before_limit = numeric_stats["brand_fragment_span_limit"]
            try:
                text = brand_guarded_edge(source, brand, lambda value, term: edge(value, term, mode),
                                          numeric_stats, mode)
            except ValueError as exc:
                if str(exc) != "brand_segment_integrity":
                    raise
                # Only the failure class established by the actual comparison
                # gets the new recovery; other errors remain visible.
                if (mode == "raw" and numeric_stats["brand_fragment_span_limit"] > before_limit
                        and brand_count(" ".join(source.split()), brand) > 16):
                    try:
                        text = recover_repeated_brand_field(
                            source, brand, models[direction].tokenizer.encode,
                            lambda value, term: edge(value, term, "raw", presplit=True),
                            numeric_stats)
                        numeric_stats["brand_recovered_direction:"+"-".join(direction)] += 1
                        continue
                    except ValueError as recovery_error:
                        if str(recovery_error) != "brand_segment_integrity":
                            raise
                numeric_stats["unresolved_brand:"+"-".join(direction)] += 1
                raise
        return text

    translator.translate_with_brand = translate_with_brand
    translator.numeric_recovery_stats = numeric_stats
    return translator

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
