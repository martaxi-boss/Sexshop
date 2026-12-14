#!/usr/bin/env python3
"""Compare flagged local translations against a direct, full-context candidate.
Evaluation only. No raw catalogue, candidate text, identifiers or model weights
in GitHub logs/artifacts. The public workflow must never export a review packet.
"""
import argparse
from collections import Counter
import hashlib
import importlib.util
import json
import logging
import os
from pathlib import Path
import re
import resource
import statistics
import time
import unicodedata

ROOT = Path(__file__).resolve().parent
DIRECT = ("facebook/m2m100_418M", "55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636", "mit")
SIMILARITY = ("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
              "e8f8c211226b894fcb81acc59f3b34ba3efd5f42", "apache-2.0")
FIELDS = ("name", "description")
LANGUAGES = ("fr", "de")
MAX_INPUT = 512
MAX_OUTPUT = 768
LIMIT = 16 * 1024 * 1024


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


builder = load("quality_builder", "build-catalog-translations.py")
pilot = load("quality_existing_pilot", "translation-model-pilot.py")


def write_private(path, value):
    raw = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
    if len(raw) > LIMIT:
        raise ValueError("quality_packet_size")
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(raw)


def read_private(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > LIMIT:
        raise ValueError("quality_packet_invalid")
    return json.loads(path.read_text(encoding="utf-8"))


def download(directory, *, direct_only=False):
    from huggingface_hub import snapshot_download
    choices = ((DIRECT, "direct-source", ["README.md", "config.json",
                "generation_config.json", "pytorch_model.bin", "sentencepiece.bpe.model",
                "special_tokens_map.json", "tokenizer_config.json", "vocab.json"]),
               (SIMILARITY, "similarity", ["README.md", "config.json",
                "model.safetensors", "sentencepiece.bpe.model", "special_tokens_map.json",
                "tokenizer_config.json", "tokenizer.json", "unigram.json"]))
    if direct_only:
        choices = choices[:1]
    expected = {"direct-source": ("d907ea45e4e4b9db163382a6674f6218b3c59566fe06d77f4055c208b4e87ed1", 1935796948),
                "similarity": ("eaa086f0ffee582aeb45b36e34cdd1fe2d6de2bef61f8a559a1bbc9bd955917b", 470641600)}
    for (model, revision, licence), folder, files in choices:
        path = directory / folder
        snapshot_download(repo_id=model, revision=revision, local_dir=path,
                          allow_patterns=files, token=False, max_workers=2)
        for file in files:
            p = path / file
            if not p.is_file() or p.is_symlink() or not 0 < p.stat().st_size <= 2_500_000_000:
                raise ValueError("quality_model_file")
        readme = (path / "README.md").read_text(encoding="utf-8")
        if not re.search(r"(?m)^license:\s*"+re.escape(licence)+r"\s*$", readme):
            raise ValueError("quality_model_licence")
        weights = path / ("pytorch_model.bin" if folder == "direct-source" else "model.safetensors")
        with weights.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if (digest, weights.stat().st_size) != expected[folder]:
            raise ValueError("quality_model_weight_mismatch")
        print(json.dumps({"quality_model": model, "revision": revision, "declared_license": licence,
                          "weights_sha256_observed": digest, "weights_bytes":weights.stat().st_size,
                          "production_authorized":False}), flush=True)


def convert(directory):
    import torch
    from ctranslate2.converters import TransformersConverter
    # Transformers requires torch >= 2.6 for this official pinned pickle
    # checkpoint. No remote model code. Conversion runs without network.
    match = re.match(r"(\d+)\.(\d+)", torch.__version__)
    if not match or tuple(map(int, match.groups())) < (2, 6):
        raise ValueError("quality_torch_version")
    torch.set_num_threads(2)
    TransformersConverter(str(directory / "direct-source"), trust_remote_code=False).convert(
        str(directory / "direct-int8"), quantization="int8")
    print("QUALITY_DIRECT_CONVERSION=PASS", flush=True)


def collect(directory):
    """Repeat the old bounded cohort once; retain only pending pairs locally."""
    pilot.prepare_models(directory / "models")
    catalog = pilot.sample_catalog(directory / "catalog.json", "brand-detail")
    translate = builder.argos_translator()
    stats = translate.numeric_recovery_stats
    pending, totals = [], Counter()
    begin = time.monotonic()
    for product in catalog["products"]:
        for language in LANGUAGES:
            totals["attempted"] += 1
            before = builder.recovery_review_count(stats)
            pair = {}
            try:
                pair = {key: builder.translate_catalog_field(translate, product, key, language)
                        for key in FIELDS}
                if not builder.valid_pair(product, pair):
                    raise ValueError("quality_baseline_integrity")
                status = "review" if builder.recovery_review_count(stats) > before else "structural"
            except Exception:
                status, pair = "rejected", {}
            totals[status] += 1
            if status != "structural":
                pending.append({"product":product, "language":language, "baseline":pair,
                                "baseline_status":status})
    write_private(directory / "pending.json", pending)
    print(json.dumps({"quality_baseline":dict(totals),"products":len(catalog["products"]),
                      "pending_pairs":len(pending),"seconds":round(time.monotonic()-begin,2),
                      "semantic_review":"not_performed","production_authorized":False}), flush=True)


# Preserve common Portuguese abbreviations before sentence splitting.
# A decimal period does not match the whitespace boundary in the first
# place. Keep initials and multiword brand spans intact. SI unit symbols
# are not abbreviations requiring a period: allow a sentence ending in cm.
ABBREVIATION_END = re.compile(
    r"(?:\b(?:sr|sra|dr|dra|prof|eng|ex|pág|fig|aprox|art|ref|n|núm|vol)\.|\bp\.\s*ex\.|\b[A-Z]\.)$",
    re.I,
)


def full_context_segments(text, brand, encode, max_tokens=MAX_INPUT, *, sentence_first=False):
    """Split at natural boundaries; never cut a protected brand or a clause.

    M2M100 is sentence-trained. For descriptions, keep each sentence even
    when the entire paragraph happens to fit the token budget. The former
    packed-context path is retained for short titles and explicit controls.
    Fail closed on a sentence that exceeds the real tokenizer limit.
    """
    text = " ".join(text.split())
    if not text or len(text)>12000 or not 1 <= max_tokens <= MAX_INPUT:
        raise ValueError("quality_source_invalid")
    if not sentence_first and len(encode(text)) <= max_tokens:
        return [text]
    spans = builder.brand_spans(text, brand)
    boundaries = []
    for m in re.finditer(r"(?<=[.!?;])\s+",text):
        stop = m.start()
        if any(s.start() <= stop < s.end() for s in spans):
            continue
        if sentence_first and text[stop-1]==".":
            prefix = text[max(0,stop-32):stop]
            if ABBREVIATION_END.search(prefix):
                continue
        boundaries.append(stop)
    sentences, start = [], 0
    for end in boundaries + [len(text)]:
        part = text[start:end].strip()
        if part:
            sentences.append(part)
        start = end+1
    parts, current = [], ""
    for sentence in sentences:
        if len(encode(sentence)) > max_tokens:
            raise ValueError("quality_sentence_too_long")
        if sentence_first:
            parts.append(sentence)
            continue
        candidate = (current+" "+sentence).strip()
        if len(encode(candidate)) > max_tokens:
            parts.append(current)
            current = sentence
        else:
            current = candidate
    if current:
        parts.append(current)
    if (not 1 <= len(parts) <= 128 or " ".join(parts) != text
            or builder.number_sequence(" ".join(parts)) != builder.number_sequence(text)
            or sum(builder.brand_count(p,brand) for p in parts) != builder.brand_count(text,brand)):
        raise ValueError("quality_context_split")
    return parts


def exact_candidate(source, candidates, brand, *, stats=None, stage="direct"):
    """Diagnose the existing guards; never accept a result on weaker rules."""
    stats = Counter() if stats is None else stats
    if not candidates:
        stats[stage+":no_decoded_hypotheses"] += 1
    for candidate in candidates:
        if not isinstance(candidate, str) or not candidate.strip():
            stats[stage+":empty_or_failed_marker_restore"] += 1
            continue
        if ("[[" in candidate or "]]" in candidate
                or builder.NUMBER_MARKER.search(candidate)
                or builder.BRAND_MARKER_RESIDUE.search(candidate)
                or builder.REFERENCE_MARKER_RESIDUE.search(candidate)):
            stats[stage+":marker_residue"] += 1
            continue
        result = builder.valid_brand_result(source,candidate,brand,stats=stats,stage=stage)
        if result is not None and builder.safe_translation(source,result,brand,12000):
            stats[stage+":accepted"] += 1
            return " ".join(result.split())
        if result is not None:
            stats[stage+":field_integrity"] += 1
    return None


def context_candidate(source, brand, encode, infer, *, stats=None, sentence_first=False,
                      constrained_infer=None):
    """Try complete sentences; never reconstruct from literal fragments."""
    stats = Counter() if stats is None else stats
    parts, methods = [], Counter()
    segments = full_context_segments(source,brand,encode,sentence_first=sentence_first)
    stats["context:segments"] += len(segments)
    if len(segments)>1:
        stats["context:multisegment_fields"] += 1
    for segment in segments:
        token_count = len(encode(segment))
        bucket = ("le_64" if token_count<=64 else "le_128" if token_count<=128 else
                  "le_256" if token_count<=256 else "le_512")
        stats["context:segment_tokens_"+bucket] += 1
        result = exact_candidate(segment,infer(segment),brand,stats=stats,stage="plain")
        if result is not None:
            methods["direct"] += 1
        else:
            if builder.brand_count(segment,brand):
                try:
                    masked, protected = builder.mask_brand(segment,brand)
                    if len(encode(masked)) <= MAX_INPUT:
                        restored = [builder.restore_brand(c,protected) for c in infer(masked)]
                        result = exact_candidate(segment,restored,brand,stats=stats,stage="brand_marker")
                        if result is not None:
                            methods["exact_brand_marker"] += 1
                    else:
                        stats["brand_marker:token_limit"] += 1
                except ValueError:
                    stats["brand_marker:source_invalid"] += 1
            if result is None and builder.reference_sequence(segment):
                try:
                    masked, protected = builder.mask_references(segment)
                    if len(encode(masked)) <= MAX_INPUT:
                        restored = [builder.restore_references(c,protected) for c in infer(masked)]
                        result = exact_candidate(segment,restored,brand,stats=stats,stage="reference_marker")
                        if result is not None:
                            methods["exact_reference_marker"] += 1
                    else:
                        stats["reference_marker:token_limit"] += 1
                except ValueError:
                    stats["reference_marker:source_invalid"] += 1
            if result is None and builder.NUMBER_LITERAL.search(segment):
                try:
                    masked, protected = builder.mask_numeric_literals(segment)
                    if len(encode(masked)) <= MAX_INPUT:
                        restored = [builder.restore_numeric_literals(c,protected) for c in infer(masked)]
                        result = exact_candidate(segment,restored,brand,stats=stats,stage="numeric_marker")
                        if result is not None:
                            methods["exact_numeric_marker"] += 1
                    else:
                        stats["numeric_marker:token_limit"] += 1
                except ValueError:
                    stats["numeric_marker:source_invalid"] += 1
        if result is None and constrained_infer is not None:
            # One bounded, source-conditioned lexical search. No guessed
            # placement or post-hoc insertion. Never weaken the original
            # checks, and never retry already accepted sentences.
            if stats["constraint:attempted"] < 6:
                stats["constraint:attempted"] += 1
                alternatives = constrained_infer(segment,brand,stats)
                alternatives = [c for c in alternatives if isinstance(c,str)
                                and normalized_control(c)!=normalized_control(segment)]
                result = exact_candidate(segment,alternatives,brand,stats=stats,
                                         stage="constrained")
                if result is not None:
                    stats["constraint:accepted"] += 1
                    methods["native_lexical_constraint"] += 1
            else:
                stats["constraint:field_budget"] += 1
        if result is None:
            stats["context:rejected_segment_tokens_"+bucket] += 1
            raise ValueError("quality_direct_integrity")
        parts.append(result)
    final = exact_candidate(" ".join(source.split()),[" ".join(parts)],brand,
                            stats=stats,stage="reassembly")
    if final is None:
        raise ValueError("quality_direct_integrity")
    return final, methods


def decode_hypotheses(hypotheses, tokenizer, prefix, stats):
    """Keep the original prefix, EOS, length and unknown-token gates."""
    candidates = []
    for tokens in hypotheses:
        stats["decoder:hypotheses"] += 1
        if len(tokens) < 3:
            stats["decoder:too_short"] += 1
        elif tokens[0] != prefix:
            stats["decoder:wrong_prefix"] += 1
        elif tokens[-1] != tokenizer.eos_token:
            stats["decoder:missing_eos"] += 1
        elif tokenizer.unk_token in tokens:
            stats["decoder:unknown_output_token"] += 1
        elif len(tokens) >= MAX_OUTPUT:
            stats["decoder:output_limit"] += 1
        else:
            candidates.append(tokenizer.decode(
                tokenizer.convert_tokens_to_ids(tokens[1:-1]),skip_special_tokens=True))
            stats["decoder:decoded"] += 1
    return candidates


class Direct:
    def __init__(self, directory):
        import ctranslate2
        from transformers import M2M100Tokenizer
        self.tokenizer = M2M100Tokenizer.from_pretrained(
            str(directory / "direct-source"), local_files_only=True)
        self.tokenizer.src_lang = "pt"
        self.model = ctranslate2.Translator(str(directory / "direct-int8"),
                                          device="cpu", compute_type="int8",
                                          inter_threads=1, intra_threads=2)
        self.stats = Counter()

    def encode(self, text):
        return self.tokenizer.convert_ids_to_tokens(self.tokenizer.encode(text))

    def infer(self, text, language):
        source = self.encode(text)
        self.stats["decoder:calls"] += 1
        if not source:
            self.stats["decoder:empty_input"] += 1
            return []
        if len(source) > MAX_INPUT:
            self.stats["decoder:input_limit"] += 1
            return []
        if self.tokenizer.unk_token in source:
            self.stats["decoder:unknown_input_token"] += 1
            return []
        prefix = self.tokenizer.lang_code_to_token[language]
        result = self.model.translate_batch([source], target_prefix=[[prefix]],
                    beam_size=4, num_hypotheses=4, max_input_length=MAX_INPUT,
                    max_decoding_length=MAX_OUTPUT, return_end_token=True, disable_unk=True)[0]
        return decode_hypotheses(result.hypotheses,self.tokenizer,prefix,self.stats)


# Fixed, non-catalogue controls only. Never log text from caller-supplied
# records. "Bom dia" can mean a greeting or a wish for a good day; preserve
# the original literal-match result but do not use it as the sole language gate.
NEUTRAL_CONTROLS = (("greeting","Bom dia.",""),
                    ("closed_door","A porta está fechada.",""),
                    ("negation","A porta não está aberta.",""),
                    ("numeric","A caixa tem 20 cm.",""),
                    ("brand","O produto LEGO tem 20 cm.","LEGO"))
CONTROL_REFERENCES = {
    ("fr","closed_door"): {"la porte est fermée","la porte est close"},
    ("de","closed_door"): {"die tür ist geschlossen","die tür ist zu"},
    ("fr","negation"): {"la porte n'est pas ouverte","la porte n’est pas ouverte"},
    ("de","negation"): {"die tür ist nicht offen","die tür ist nicht geöffnet"},
}


def normalized_control(text):
    return " ".join(unicodedata.normalize("NFC",text).casefold().strip().strip(".!?").split())


def matches_control(language,label,candidates):
    references = CONTROL_REFERENCES[(language,label)]
    return any(normalized_control(value) in references for value in candidates)


def lexical_constraints(source, brand, tokenizer, stats):
    """Plan only literal phrases from this complete source sentence.

    Official Transformers constrained decoding requires token sequences,
    not a guessed target location. A constraint only requests occurrence,
    NOT count, order, a unit relationship or meaning. All the previous
    field guards and editorial review remain mandatory.
    """
    raw = builder.brand_spans(source,brand)
    terms = builder.brand_spans(source,brand,"term")
    if len(raw)!=len(terms):
        stats["constraint:ambiguous_embedded_brand"] += 1
        return []
    literals = [(s.start(),s.group()) for s in terms]
    for match in builder.NUMBER_LITERAL.finditer(source):
        if not any(s.start()<=match.start() and match.end()<=s.end() for s in terms):
            literals.append((match.start(),match.group()))
    ordered = list(dict.fromkeys(value for _,value in sorted(literals)))
    if not ordered:
        stats["constraint:no_source_literals"] += 1
        return []
    if len(ordered)>8:
        stats["constraint:literal_budget"] += 1
        return []
    special = set(tokenizer.all_special_ids)
    plan = []
    for value in ordered:
        ids = tokenizer.encode(value,add_special_tokens=False)
        if (not ids or len(ids)>16 or any(i in special for i in ids)
                or " ".join(tokenizer.decode(ids,skip_special_tokens=True).split())!=value):
            stats["constraint:token_roundtrip_rejected"] += 1
            return []
        if ids not in plan:
            plan.append(ids)
    if sum(map(len,plan))>64:
        stats["constraint:token_budget"] += 1
        return []
    return plan


class Native:
    """Pinned local FP32 reference, reused for controls and bounded retries."""
    def __init__(self,directory):
        import torch
        from transformers import M2M100ForConditionalGeneration, M2M100Tokenizer
        torch.set_num_threads(2)
        self.torch = torch
        path = str(directory/"direct-source")
        self.tokenizer = M2M100Tokenizer.from_pretrained(path,local_files_only=True)
        self.tokenizer.src_lang = "pt"
        self.model = M2M100ForConditionalGeneration.from_pretrained(
            path,local_files_only=True,trust_remote_code=False,torch_dtype=torch.float32,
            use_safetensors=False).eval()

    def infer(self,text,language,*,constraints=None,stats=None):
        stats = Counter() if stats is None else stats
        tokenizer = self.tokenizer
        target_id = tokenizer.get_lang_id(language)
        inputs = tokenizer(text,return_tensors="pt",truncation=False)
        source_size = inputs["input_ids"].shape[1]
        if source_size>MAX_INPUT or tokenizer.unk_token_id in inputs["input_ids"][0].tolist():
            stats["constraint:native_input_invalid"] += 1
            return []
        if constraints is not None:
            max_new = min(MAX_OUTPUT-2,max(64,2*source_size+32))
            options = {"force_words_ids":constraints,"num_beams":6,
                       "num_return_sequences":4,"max_new_tokens":max_new,
                       "max_time":60.0,"forced_eos_token_id":None}
        else:
            max_new = 64
            options = {"num_beams":4,"num_return_sequences":4,"max_new_tokens":max_new}
        start = time.monotonic()
        try:
            with self.torch.inference_mode():
                generated = self.model.generate(**inputs,forced_bos_token_id=target_id,
                    do_sample=False,**options)
        except Exception as exc:
            if constraints is None:
                raise
            # No exception message: it may contain source tokens.
            stats["constraint:native_error_"+type(exc).__name__] += 1
            return []
        if constraints is not None and time.monotonic()-start>=60:
            stats["constraint:native_time_limit"] += 1
            return []
        candidates = []
        for sequence in generated.tolist():
            if len(sequence)<4 or sequence[1]!=target_id:
                continue
            while sequence and sequence[-1]==tokenizer.pad_token_id:
                sequence.pop()
            if (len(sequence)<4 or sequence[-1]!=tokenizer.eos_token_id
                    or tokenizer.unk_token_id in sequence or len(sequence)>=max_new+1):
                continue
            candidates.append(tokenizer.decode(sequence,skip_special_tokens=True))
        if constraints is not None:
            stats["constraint:native_decoded"] += len(candidates)
        return candidates

    def constrained(self,source,brand,language,stats):
        plan = lexical_constraints(source,brand,self.tokenizer,stats)
        if not plan:
            return []
        stats["constraint:native_calls"] += 1
        stats["constraint:requested_phrases"] += len(plan)
        return self.infer(source,language,constraints=plan,stats=stats)


def native_control_candidates(directory, *, engine=None):
    """Use the same pinned original model for the neutral references."""
    engine = Native(directory) if engine is None else engine
    return {(language,label):engine.infer(source,language)
            for language in LANGUAGES for label,source,_ in NEUTRAL_CONTROLS[:3]}


def constrained_smoke(engine):
    """Check actual constrained generation, including a known negation.

    These synthetic outputs alone may be logged. The source and constraints
    are fixed here, never from the catalogue.
    """
    source = "A caixa LEGO não mede 20 cm."
    reports = {}
    ok = True
    for language in LANGUAGES:
        stats = Counter()
        candidates = engine.constrained(source,"LEGO",language,stats)
        negative = (r"\b(?:ne|n['’]).*?\bpas\b" if language=="fr"
                    else r"\b(?:nicht|kein(?:e|en|em|er|es)?)\b")
        valid = [c for c in candidates if re.search(negative,c,re.I)
                 and re.search(r"\b20\s*cm\b",c,re.I)]
        accepted = exact_candidate(source,valid,"LEGO",stats=stats,stage="constraint_smoke")
        reports[language] = {"pass":accepted is not None,"diagnostics":dict(stats),
                             "synthetic_candidates":[c[:240] for c in candidates[:4]]}
        ok &= accepted is not None
    print(json.dumps({"quality_constrained_smoke":reports,"pass":bool(ok),
                      "production_authorized":False}),flush=True)
    if not ok:
        raise ValueError("quality_constrained_smoke_failed")


def direct_smoke(direct, directory=None, *, native_engine=None):
    """Runtime/meaning controls, not approval of any real product.

    The earlier greeting check remains visible for diagnosis. Separate it
    from the clear contextual and negation controls; all numerical/brand
    integrity gates for actual catalogue fields remain unchanged.
    """
    reports = {}
    runtime_ok = True
    native = native_control_candidates(directory,engine=native_engine) if directory is not None else None
    for language in LANGUAGES:
        for label,source,brand in NEUTRAL_CONTROLS:
            stats = Counter()
            before = direct.stats.copy()
            candidates = direct.infer(source,language)
            value = exact_candidate(source,candidates,brand,stats=stats)
            entry = {"diagnostics":dict(stats+(direct.stats-before))}
            # These are generated only from the fixed neutral constants
            # above. Limit size and escape in JSON. No actual product data.
            entry["synthetic_candidates"] = [c[:240] for c in candidates[:4]]
            if native is not None and (language,label) in native:
                entry["native_fp32_candidates"] = [c[:240] for c in native[(language,label)][:4]]
            if label == "greeting":
                expected = r"\bbonjour\b" if language == "fr" else r"\bguten\s+(?:morgen|tag)\b"
                entry["original_literal_match"] = any(re.search(expected,c,re.I) for c in candidates)
                entry["status"] = "diagnostic_only"
                entry["requires_language_review"] = not entry["original_literal_match"]
                runtime_ok &= bool(candidates)
            elif label in ("closed_door","negation"):
                ok = matches_control(language,label,candidates)
                entry["int8_reference_match"] = bool(ok)
                if native is not None:
                    native_ok = matches_control(language,label,native[(language,label)])
                    entry["native_reference_match"] = bool(native_ok)
                    ok &= native_ok
                entry["pass"] = bool(ok)
                runtime_ok &= bool(ok)
            else:
                ok = value is not None and normalized_control(value)!=normalized_control(source)
                entry["pass"] = bool(ok)
                runtime_ok &= bool(ok)
            reports[language+":"+label] = entry
    print(json.dumps({"quality_direct_smoke":reports,"basic_runtime_ok":bool(runtime_ok),
                      "semantic_review":"not_performed","production_authorized":False}),flush=True)
    if not runtime_ok:
        raise ValueError("quality_direct_smoke_failed")


def diagnose(directory):
    """Bounded real-data diagnosis without rerunning the old Argos cohort.

    Evaluate both fields independently on the same deterministic selection
    rule. The historical review-pair IDs/text were deliberately not retained.
    This does NOT claim to reproduce exactly those 12 historical pairs.
    """
    direct, native = Direct(directory), Native(directory)
    direct_smoke(direct,directory,native_engine=native)
    constrained_smoke(native)
    catalog = pilot.sample_catalog(directory/"catalog.json","brand-detail")
    fingerprint = hashlib.sha256(json.dumps(
        catalog["products"],ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    totals, failure_details, reasons, context_details, constraint_details = (Counter() for _ in range(5))
    started = time.monotonic()
    for index,product in enumerate(catalog["products"],1):
        for language in LANGUAGES:
            totals["attempted_pairs"] += 1
            pair = {}
            constrained_pair = False
            for field in FIELDS:
                stats = Counter()
                before = direct.stats.copy()
                try:
                    pair[field], used = context_candidate(product[field],product["brand"],direct.encode,
                        lambda text:direct.infer(text,language),stats=stats,
                        sentence_first=field=="description",
                        constrained_infer=(lambda text,brand,metrics:native.constrained(text,brand,language,metrics))
                                          if field=="description" else None)
                    constrained_pair |= bool(used["native_lexical_constraint"])
                    totals[language+":"+field+":structural_candidate"] += 1
                except Exception as exc:
                    code = str(exc) if isinstance(exc,ValueError) and str(exc) in {
                        "quality_direct_integrity","quality_sentence_too_long","quality_context_split",
                        "quality_source_invalid","ambiguous_brand_span"} else type(exc).__name__
                    reasons[language+":"+field+":"+code] += 1
                    totals[language+":"+field+":rejected"] += 1
                    for reason,count in (stats+(direct.stats-before)).items():
                        failure_details[language+":"+field+":"+reason] += count
                for reason,count in stats.items():
                    if reason.startswith("context:"):
                        context_details[language+":"+field+":"+reason] += count
                    if reason.startswith("constraint:") or ":constrained:" in reason:
                        constraint_details[language+":"+field+":"+reason] += count
            if builder.valid_pair(product,pair):
                totals["structural_pairs"] += 1
                if constrained_pair:
                    totals["structural_pairs_requiring_constraint_review"] += 1
            else:
                totals["unresolved_pairs"] += 1
                if len(pair)==len(FIELDS):
                    reasons[language+":pair:final_integrity"] += 1
        if index % 5 == 0:
            print(json.dumps({"quality_diagnostic_progress":index,
                              "products":len(catalog["products"])}),flush=True)
    print(json.dumps({"quality_direct_diagnosis":dict(totals),"snapshot_sha256":fingerprint,
                      "rejection_reasons":dict(reasons),"failed_field_diagnostics":dict(failure_details),
                      "decoder_totals":dict(direct.stats),"context_diagnostics":dict(context_details),
                      "description_policy":"sentence_first_then_lexical_constraints",
                      "constraint_diagnostics":dict(constraint_details),
                      "editorial_review_pending":totals["attempted_pairs"],
                      "semantic_review":"not_performed",
                      "production_authorized":False,"seconds":round(time.monotonic()-started,2),
                      "peak_rss_kib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss}),flush=True)
    if totals["unresolved_pairs"]:
        raise ValueError("quality_direct_diagnosis_unresolved")
    print("QUALITY_DIRECT_STRUCTURAL_DIAGNOSIS=PASS; not semantic approval",flush=True)


class Similarity:
    """Independent multilingual embedding signal, not semantic certification."""
    def __init__(self, directory):
        import torch
        from transformers import AutoModel, AutoTokenizer
        torch.set_num_threads(2)
        self.torch = torch
        path = str(directory / "similarity")
        self.tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
        self.model = AutoModel.from_pretrained(path, local_files_only=True,
                                             trust_remote_code=False,use_safetensors=True).eval()

    def vectors(self, text):
        # The model card specifies 128 tokens and mean pooling. No silent
        # truncation: compare every bounded chunk, not only the first one.
        encode = lambda s:self.tokenizer.encode(s,add_special_tokens=True)
        parts = builder.segment_text(text,encode,max_tokens=128)
        if len(parts) > 128:
            raise ValueError("quality_similarity_limit")
        batches = []
        for i in range(0,len(parts),8):
            inputs = self.tokenizer(parts[i:i+8],padding=True,truncation=False,return_tensors="pt")
            if inputs["input_ids"].shape[1] > 128:
                raise ValueError("quality_similarity_truncated")
            with self.torch.inference_mode():
                result = self.model(**inputs).last_hidden_state
                mask = inputs["attention_mask"].unsqueeze(-1).float()
                pooled = (result*mask).sum(1)/mask.sum(1).clamp(min=1)
                batches.append(self.torch.nn.functional.normalize(pooled,p=2,dim=1))
        return self.torch.cat(batches)

    def compare(self, source, target):
        matrix = self.vectors(source) @ self.vectors(target).T
        # Symmetric coverage, diagnostic only (can miss negation/units).
        return min(float(matrix.max(dim=1).values.mean()),float(matrix.max(dim=0).values.mean()))


def compare(directory, review_output=None):
    rows = read_private(directory / "pending.json")
    if not isinstance(rows,list) or len(rows) > 30:
        raise ValueError("quality_pending_limit")
    direct, native = Direct(directory), Native(directory)
    direct_smoke(direct,directory,native_engine=native)
    constrained_smoke(native)
    similarity = Similarity(directory)
    totals, methods, reasons, scores = Counter(), Counter(), Counter(), []
    report = []
    begin = time.monotonic()
    for row in rows:
        product, language = row["product"], row["language"]
        if language not in LANGUAGES:
            raise ValueError("quality_target_language")
        totals["attempted"] += 1
        candidate, metrics, used = {}, {}, Counter()
        try:
            for field in FIELDS:
                candidate[field], field_methods = context_candidate(
                    product[field],product["brand"],direct.encode,
                    lambda text:direct.infer(text,language),
                    sentence_first=field=="description",
                    constrained_infer=(lambda text,brand,metrics:native.constrained(text,brand,language,metrics))
                                      if field=="description" else None)
                used.update(field_methods)
            if not builder.valid_pair(product,candidate):
                raise ValueError("quality_direct_pair_invalid")
            totals["direct_structural_candidate"] += 1
            methods.update(used)
        except Exception as exc:
            code = str(exc) if isinstance(exc,ValueError) and str(exc) in {
                "quality_direct_integrity","quality_direct_pair_invalid","quality_sentence_too_long",
                "quality_context_split","quality_source_invalid","ambiguous_brand_span"} else type(exc).__name__
            reasons[language+":"+code] += 1
            totals["unresolved"] += 1
            candidate = {}
        if candidate:
            try:
                for field in FIELDS:
                    new = similarity.compare(product[field],candidate[field])
                    old = similarity.compare(product[field],row["baseline"][field]) if row["baseline"] else None
                    metrics[field] = {"direct":round(new,4),"baseline":round(old,4) if old is not None else None}
                if row["baseline"]:
                    delta = min(metrics[k]["direct"]-metrics[k]["baseline"] for k in FIELDS)
                    scores.append(delta)
                    totals["similarity_non_decreasing_both_fields" if delta >= 0 else
                           "similarity_decreased_at_least_one_field"] += 1
            except Exception:
                totals["similarity_unavailable"] += 1
        report.append({**row,"candidate":candidate,"methods":dict(used),"similarity":metrics,
                       "editorial_review_required":True})
        if totals["attempted"] % 5 == 0:
            print(json.dumps({"quality_progress":totals["attempted"],"pending_pairs":len(rows)}),flush=True)
    if review_output is not None:
        # Only an explicitly requested private local review file, never CI.
        write_private(review_output,{"schema":1,"direct_model":DIRECT[0],"direct_revision":DIRECT[1],
                       "rows":report,"production_authorized":False})
    print(json.dumps({"quality_comparison":dict(totals),"direct_methods":dict(methods),
                      "rejection_reasons":dict(reasons),
                      "minimum_field_similarity_delta_median":round(statistics.median(scores),4) if scores else None,
                      "editorial_review_pending":len(rows),"semantic_review":"not_performed",
                      "production_authorized":False,"seconds":round(time.monotonic()-begin,2),
                      "peak_rss_kib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss}),flush=True)
    if totals["unresolved"] or totals["similarity_unavailable"]:
        raise ValueError("quality_candidate_unresolved")
    print("QUALITY_COMPARISON_COMPLETED=PASS; editorial approval still required",flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage",choices=("download","download-direct","convert","smoke","diagnose","collect","compare"))
    parser.add_argument("--directory",type=Path,required=True)
    parser.add_argument("--review-output",type=Path)
    args = parser.parse_args()
    logging.disable(logging.CRITICAL)
    try:
        if (not args.directory.is_absolute() or args.directory.resolve()!=args.directory
                or not args.directory.is_dir() or args.directory.stat().st_mode & 0o077):
            raise ValueError("quality_private_directory")
        if args.review_output is not None and (
                args.stage!="compare" or os.environ.get("GITHUB_ACTIONS") or
                not args.review_output.is_absolute() or args.review_output.parent.resolve()!=args.review_output.parent
                or args.review_output.parent.stat().st_mode & 0o077):
            raise ValueError("quality_review_output_not_private")
        if args.stage=="compare":
            compare(args.directory,args.review_output)
        elif args.stage=="download-direct":
            download(args.directory,direct_only=True)
        elif args.stage=="smoke":
            native = Native(args.directory)
            direct_smoke(Direct(args.directory),args.directory,native_engine=native)
            constrained_smoke(native)
        else:
            {"download":download,"convert":convert,"collect":collect,"diagnose":diagnose}[args.stage](args.directory)
    except Exception as exc:
        # No catalogue text, model output or stack traces in public logs.
        code = str(exc) if isinstance(exc,ValueError) and re.fullmatch(r"quality_[a-z0-9_]+",str(exc)) else type(exc).__name__
        raise SystemExit("QUALITY_EVALUATION_NOT_APPROVED: "+code) from None


if __name__=="__main__":
    main()
