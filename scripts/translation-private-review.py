#!/usr/bin/env python3
"""Local-only review of the actual first rejected sentences.

Use the existing pinned translation/evaluation code, without modifying its
acceptance policy. Never run this entry point in public CI or write in Git.
No catalogue, supplier credentials, URLs, pricing, images or translated text
are logged or sent anywhere. An explicitly local private packet contains
only the projected source/candidates necessary to diagnose rejected fields.
"""
import argparse
from collections import Counter
import contextlib
import hashlib
import importlib.util
import json
import logging
import os
from pathlib import Path
import stat

ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("quality_private",ROOT/"translation-quality-pilot.py")
q = importlib.util.module_from_spec(spec)
spec.loader.exec_module(q)

MAX_TRACE_CANDIDATES = 4
WEIGHT_SHA256 = "d907ea45e4e4b9db163382a6674f6218b3c59566fe06d77f4055c208b4e87ed1"
WEIGHT_BYTES = 1935796948


def private_directory(directory):
    if (os.environ.get("GITHUB_ACTIONS") or os.environ.get("CI")
            or os.environ.get("GITLAB_CI")):
        raise ValueError("private_review_not_for_ci")
    if (not directory.is_absolute() or directory.resolve()!=directory
            or not directory.is_dir()
            or directory.is_relative_to(ROOT.parent)):
        raise ValueError("private_review_directory")
    info = directory.stat()
    if (info.st_uid!=os.getuid() or stat.S_IMODE(info.st_mode)&0o077):
        raise ValueError("private_review_permissions")
    # Refuse even a nested working tree, not just this repository.
    if any((parent/".git").exists() for parent in (directory,*directory.parents)):
        raise ValueError("private_review_git_directory")
    return directory


def verify_checkpoint(directory):
    weights=directory/"direct-source"/"pytorch_model.bin"
    if (not weights.is_file() or weights.resolve()!=weights
            or weights.stat().st_size!=WEIGHT_BYTES):
        raise ValueError("private_review_checkpoint")
    with weights.open("rb") as stream:
        if hashlib.file_digest(stream,"sha256").hexdigest()!=WEIGHT_SHA256:
            raise ValueError("private_review_checkpoint")


def candidate_rows(source,brand,candidates,stage,restore=None):
    rows=[]
    for candidate in candidates[:MAX_TRACE_CANDIDATES]:
        # Never silently truncate a candidate for linguistic assessment.
        # Existing model bounds are substantially below this defensive cap.
        if not isinstance(candidate,str) or len(candidate)>12000:
            rows.append({"status":"invalid_candidate_type_or_length"})
            continue
        restored=restore(candidate) if restore else candidate
        stats=Counter()
        accepted=q.exact_candidate(source,[restored],brand,stats=stats,stage=stage)
        rows.append({"hypothesis":candidate,"restored":restored,
                     "structurally_accepted":accepted is not None,
                     "guard_diagnostics":dict(stats)})
    return rows


def review_field(source,brand,field,language,direct,native):
    """Reuse the actual sentence-level candidate function and field gates.

    Stop at the same first failing sentence as the public diagnostic. For
    successful sentences retain no trace (unless a whole-field failure
    requires their joined candidate). The per-field constraint budget is
    shared across sentences, just as in context_candidate.
    """
    stats=Counter()
    try:
        segments=q.full_context_segments(source,brand,direct.encode,
                                          sentence_first=field=="description")
    except Exception as exc:
        return None,{"scope":"segmentation","source":source,
                     "reason_type":type(exc).__name__}
    parts=[]
    for index,segment in enumerate(segments):
        trace=[]
        def record(stage,candidates,restore=None):
            trace.append({"stage":stage,"candidates":
                          candidate_rows(segment,brand,candidates,stage,restore)})
            return candidates

        def infer(text):
            candidates=direct.infer(text,language)
            if text==segment:
                return record("plain",candidates)
            if brand and q.builder.brand_count(segment,brand):
                try:
                    masked,protected=q.builder.mask_brand(segment,brand)
                    if text==masked:
                        return record("brand_marker",candidates,
                                      lambda c:q.builder.restore_brand(c,protected))
                except ValueError:
                    pass
            if q.builder.NUMBER_LITERAL.search(segment):
                try:
                    masked,protected=q.builder.mask_numeric_literals(segment)
                    if text==masked:
                        return record("numeric_marker",candidates,
                                      lambda c:q.builder.restore_numeric_literals(c,protected))
                except ValueError:
                    pass
            if q.builder.reference_sequence(segment):
                try:
                    masked,protected=q.builder.mask_references(segment)
                    if text==masked:
                        return record("reference_marker",candidates,
                                      lambda c:q.builder.restore_references(c,protected))
                except ValueError:
                    pass
            # A different input indicates a changed upstream pipeline. Do
            # not mislabel it as a particular source/recovery.
            raise ValueError("private_review_unexpected_inference_input")

        def constrained(text,protected_brand,metrics):
            if text!=segment or protected_brand!=brand:
                raise ValueError("private_review_unexpected_constraint_input")
            return record("constrained",native.constrained(text,protected_brand,language,metrics))

        try:
            candidate,_=q.context_candidate(
                segment,brand,direct.encode,infer,stats=stats,
                sentence_first=False,
                constrained_infer=constrained if field=="description" else None)
        except Exception as exc:
            return None,{"scope":"sentence","sentence_index":index+1,
                         "sentences_in_field":len(segments),"source":segment,
                         "previous_sentence":segments[index-1] if index else None,
                         "next_sentence":segments[index+1] if index+1<len(segments) else None,
                         "brand":brand,
                         "source_raw_brand_count":q.builder.brand_count(segment,brand),
                         "source_complete_brand_count":q.builder.brand_count(segment,brand,"term"),
                         "source_numbers":list(q.builder.number_sequence(segment)),
                         "reason_type":type(exc).__name__,"attempts":trace,
                         "field_diagnostics":dict(stats)}
        parts.append(candidate)
    joined=" ".join(parts)
    final=q.exact_candidate(" ".join(source.split()),[joined],brand,
                            stats=stats,stage="reassembly")
    if final is None or not q.builder.safe_translation(source,final,brand,500 if field=="name" else 12000):
        return None,{"scope":"whole_field","source":source,"candidate":joined,
                     "brand":brand,"field_diagnostics":dict(stats)}
    return final,None


def build_review(catalog,direct,native,*,include_successes=False):
    totals=Counter()
    rows=[]
    successful=[]
    products=catalog["products"]
    fingerprint=hashlib.sha256(json.dumps(products,ensure_ascii=False,sort_keys=True,
                                          separators=(",",":")).encode()).hexdigest()
    for product in products:
        for language in q.LANGUAGES:
            totals["attempted_pairs"]+=1
            pair={}
            failures=[]
            for field in q.FIELDS:
                candidate,failure=review_field(product[field],product["brand"],field,
                                               language,direct,native)
                if failure is not None:
                    failures.append({"field":field,**failure})
                else:
                    pair[field]=candidate
            if not failures and not q.builder.valid_pair(product,pair):
                failures.append({"scope":"pair","reason":"final_pair_integrity",
                                 "source":{k:product[k] for k in q.FIELDS},
                                 "candidate":pair})
            if failures:
                totals["rejected_pairs"]+=1
                totals["rejected_fields"]+=len(failures)
                rows.append({"product_id":product["id"],"language":language,
                             "source_hash":q.builder.source_hash(product),"failures":failures})
            else:
                totals["structural_pairs"]+=1
                if include_successes:
                    successful.append({"product_id":product["id"],"language":language,
                                       "source_hash":q.builder.source_hash(product),
                                       "source":{k:product[k] for k in q.FIELDS},
                                       "candidate":pair})
    packet={"schema":1,"purpose":"private_linguistic_diagnosis",
            "model_revision":q.DIRECT[1],"snapshot_sha256":fingerprint,
            "counts":dict(totals),"failures":rows,
            "semantic_review":"not_performed","production_authorized":False}
    if include_successes:
        packet["successful_pairs"]=successful
    return packet


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory",type=Path,required=True)
    parser.add_argument("--include-successes",action="store_true",
                        help="Include accepted source and target fields in the private packet")
    args=parser.parse_args()
    logging.disable(logging.CRITICAL)
    try:
        directory=private_directory(args.directory)
        destination=directory/"private-review.json"
        if destination.exists() or destination.is_symlink():
            raise ValueError("private_review_output_exists")
        source=directory/"catalog.json"
        if (not source.is_file() or source.resolve()!=source
                or source.stat().st_mode&0o077):
            raise ValueError("private_review_source_permissions")
        verify_checkpoint(directory)
        # No catalogue-bearing exception, trace or model-library logging
        # can escape this local run. The file is the only content output.
        with open(os.devnull,"w") as sink, contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
            direct,native=q.Direct(directory),q.Native(directory)
            q.direct_smoke(direct,directory,native_engine=native)
            q.constrained_smoke(native)
            catalog=q.pilot.sample_catalog(source,"brand-detail")
            packet=build_review(catalog,direct,native,include_successes=args.include_successes)
            q.write_private(destination,packet)
        print(json.dumps({"PRIVATE_REVIEW_WRITTEN":True,"counts":packet["counts"],
                          "semantic_review":"not_performed","production_authorized":False}))
    except Exception as exc:
        # A fixed type/name only; never log source content.
        raise SystemExit("PRIVATE_REVIEW_NOT_COMPLETED: "+type(exc).__name__) from None


if __name__=="__main__":
    main()
