#!/usr/bin/env python3
"""Pinned offline MADLAD core from the structurally successful private sample.
No network calls, catalogue downloads, publication or request-time inference.
"""
from collections import Counter
import functools
import hashlib
import importlib.util
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("quality",ROOT/"translation-quality-pilot.py")
q=importlib.util.module_from_spec(spec)
spec.loader.exec_module(q)
b=q.builder
MODEL="Zoowr/madlad400-3b-mt-ct2-int8"
REVISION="dc87a252892a42d835675f68543d574709d1d8f1"
SOURCE_COMMIT="a189cf650981ed995446f835793f5aee80eca4ac"
FILES={
    "config.json":(234,"5b74d87fd940afd7074813842dd5ca399fe288381e5a35d73fdef957cb6083b9"),
    "model.bin":(2950208324,"2725586867e4ed59b2d16ecdfb58ed80086c9d60084572e64afd8765d62cac3f"),
    "shared_vocabulary.json":(5733100,"96a87e56790161e612568fd3a9917c3eb05100632dbda0eb0f202dfc1890d91d"),
    "spiece.model":(4427844,"ef11ac9a22c7503492f56d48dce53be20e339b63605983e9f27d2cd0e0f3922c"),
    "LICENSE":(11358,"cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"),
}
MAX_INPUT=512
MAX_OUTPUT=768
MAX_RETRIES=12
LANGUAGES=("es","en","fr","de")
FIELDS=("name","description")
# Exact patterns exercised in the private labeled-block and measurement pilots.
LABEL=re.compile(r"(?<!\S)[A-ZÀ-Ý][\wÀ-ÿ+/-]*(?: [\wÀ-ÿ+/-]+){0,5}:")
MEASUREMENT=re.compile(r"(?<!\w)\d+(?:[.,]\d+)?[A-Za-z]+(?:/\d+(?:[.,]\d+)?[A-Za-z]+){2,}")
MARKED=re.compile(r"(?<!\w)[\w+\-]+[™®]")
HEADING=re.compile(r"^(?P<head>(?:\d+\s*[-–—]\s+)?[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9+/-]*(?: [A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9+/-]*)*)\s+(?=[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ])")
MARKER=re.compile(r"\[\s*\[\s*((?:ME|RF|BZ|QZ|PX)[A-Z]{2})\s*\]\s*\]",re.I)
# The bounded allocator emits only AA-AZ, BA-BZ and CA-CL (64 labels).
# Do not reserve arbitrary ordinary words such as Portuguese "mede".
RESIDUE=re.compile(r"\b(?:ME|RF|BZ|QZ|PX)(?:[AB][A-Z]|C[A-L])\b",re.I)
PREFIX={"measurement":"ME","reference":"RF","brand":"BZ","number":"QZ","combined":"PX"}


def verify_model(directory):
    path=directory/"model"
    if path.resolve()!=path:
        raise ValueError("madlad_model_path")
    for filename,(size,digest) in FILES.items():
        p=path/filename
        if not p.is_file() or p.resolve()!=p or p.stat().st_size!=size:
            raise ValueError("madlad_model_identity")
        with p.open("rb") as stream:
            if hashlib.file_digest(stream,"sha256").hexdigest()!=digest:
                raise ValueError("madlad_model_identity")


def merge(spans):
    result=[]
    for start,end in sorted(set(spans)):
        if result and start<result[-1][1]:
            result[-1]=(result[-1][0],max(result[-1][1],end))
        else:
            result.append((start,end))
    return result


def groups(source,brand):
    brands=[]
    for match in b.brand_spans(source,brand):
        end=match.end()
        if source[end:end+1] in ("™","®"):
            end+=1
        brands.append((match.start(),end))
    brands.extend(m.span() for m in MARKED.finditer(source))
    brands.extend((i,i+1) for i,c in enumerate(source) if c in ("™","®"))
    return {"brand":merge(brands),
            "reference":[m.span() for m in b.REFERENCE_LITERAL.finditer(source)],
            "measurement":[m.span() for m in MEASUREMENT.finditer(source)],
            "number":[m.span() for m in b.NUMBER_SEQUENCE_LITERAL.finditer(source)]}


def all_spans(source,brand):
    return merge([span for values in groups(source,brand).values() for span in values])


def inside(position,spans):
    return any(start<position<end for start,end in spans)


def split_at(source,positions):
    bounds=[0]+sorted(set(p for p in positions if 0<p<len(source)))+[len(source)]
    parts=[source[a:z].strip() for a,z in zip(bounds,bounds[1:])]
    if any(not p for p in parts) or " ".join(parts)!=source:
        raise ValueError("madlad_source_split")
    return parts


def split_labels(source,brand):
    if len(source)<500:
        return [source]
    starts=[m.start() for m in LABEL.finditer(source)]
    spans=all_spans(source,brand)
    if len(starts)<5 or starts[0]!=0 or any(inside(i,spans) for i in starts):
        return [source]
    return split_at(source,starts)


def split_heading(source,brand):
    # A recorded structurally valid hypothesis omitted a flattened heading.
    # Split only a clear leading uppercase run, never an internal literal.
    match=HEADING.match(source)
    if not match or sum(c.isalpha() for c in match.group("head"))<5:
        return [source]
    boundary=match.end("head")
    if inside(boundary,all_spans(source,brand)):
        return [source]
    return split_at(source,[boundary])


def source_parts(source,brand,field,encode):
    if not isinstance(source,str) or not source.strip() or len(source)>12000:
        raise ValueError("madlad_source_invalid")
    source=" ".join(source.split())
    if field=="name":
        parts=[source]
    elif field=="description":
        spans=all_spans(source,brand)
        boundaries=[]
        for match in re.finditer(r"(?<=[.!?;])\s+",source):
            stop=match.start()
            if inside(stop,spans):
                continue
            if source[stop-1]=="." and q.ABBREVIATION_END.search(source[max(0,stop-32):stop]):
                continue
            boundaries.append(stop)
        parts=[]
        for sentence in split_at(source,boundaries):
            for block in split_labels(sentence,brand):
                parts.extend([block] if LABEL.match(block) else split_heading(block,brand))
    else:
        raise ValueError("madlad_source_field")
    if (not 1<=len(parts)<=128 or " ".join(parts)!=source
            or sum(b.brand_count(p,brand) for p in parts)!=b.brand_count(source,brand)
            or tuple(v for p in parts for v in b.number_sequence(p))!=b.number_sequence(source)
            or tuple(v for p in parts for v in b.reference_sequence(p))!=b.reference_sequence(source)):
        raise ValueError("madlad_source_split")
    if any(len(encode(p))>MAX_INPUT for p in parts):
        raise ValueError("madlad_source_token_limit")
    return parts


def mask(source,brand,kind):
    if "[[" in source or "]]" in source or RESIDUE.search(source):
        raise ValueError("madlad_ambiguous_marker")
    families=groups(source,brand)
    selected=merge(families[kind] if kind!="combined" else
                   [s for values in families.values() for s in values])
    if not selected:
        return None,{}
    # A number within a reference/brand/compound measurement is part of
    # that complete source literal, not an independently movable token.
    spans=[v for v in all_spans(source,brand)
           if any(v[0]<end and start<v[1] for start,end in selected)]
    if not 1<=len(spans)<=64:
        raise ValueError("madlad_marker_limit")
    protected={}
    pieces=[]
    end=0
    for i,(start,stop) in enumerate(spans):
        label=PREFIX[kind]+chr(65+i//26)+chr(65+i%26)
        pieces.extend((source[end:start],"[["+label+"]]"))
        protected[label]=source[start:stop]
        end=stop
    pieces.append(source[end:])
    return "".join(pieces),protected


def restore(candidate,protected):
    if not isinstance(candidate,str) or not protected:
        return None
    if [m.group(1).upper() for m in MARKER.finditer(candidate)]!=list(protected):
        return None
    remainder=MARKER.sub("",candidate)
    if "[[" in remainder or "]]" in remainder or RESIDUE.search(remainder):
        return None
    return MARKER.sub(lambda m:protected[m.group(1).upper()],candidate)


def check(source,candidate,brand,stats,stage):
    value=q.exact_candidate(source,[candidate],brand,stats=stats,stage=stage)
    if value is None:
        return None
    for pattern,label in ((MARKED,"marked_term"),(MEASUREMENT,"compound_measurement")):
        if tuple(m.group() for m in pattern.finditer(source))!=tuple(m.group() for m in pattern.finditer(value)):
            stats["madlad_guard:"+stage+":"+label]+=1
            return None
    return value


def recovery_kinds(source,brand,stats):
    families=groups(source,brand)
    failures=" ".join(k for k in stats if k.startswith(("brand_validation:plain:","madlad_guard:plain:")))
    order=[]
    if any(x in failures for x in ("numeric_sequence","compound_measurement")):
        order.extend(("measurement","number"))
    if "model_reference" in failures:
        order.append("reference")
    if any(x in failures for x in ("occurrence","complete_brand","trademark","marked_term")):
        order.append("brand")
    order.extend(("measurement","reference","brand","number"))
    selected=[kind for kind in dict.fromkeys(order) if families[kind]]
    if len(selected)>1:
        selected.append("combined")
    return selected


def translate_segment(source,brand,encode,infer,stats,methods,budget):
    local=Counter()
    trace=[]
    def attempt(stage,model_input,protected=None):
        candidates=infer(model_input)
        checked=[]
        for raw in candidates[:4]:
            candidate=restore(raw,protected) if protected else raw
            detail=Counter()
            accepted=check(source,candidate,brand,detail,stage)
            local.update(detail)
            checked.append({"hypothesis":raw,"restored":candidate,
                            "structural_candidate":accepted,"diagnostics":dict(detail)})
            if accepted is not None:
                trace.append({"stage":stage,"candidates":checked})
                return accepted
        if not candidates:
            local[stage+":no_decoded_hypotheses"]+=1
        trace.append({"stage":stage,"candidates":checked})
        return None
    value=attempt("plain",source)
    if value is not None:
        stats.update(local)
        methods["direct"]+=1
        if q.normalized_control(value)==q.normalized_control(source):
            methods["unchanged_segment_review"]+=1
        return value,None
    for kind in recovery_kinds(source,brand,local):
        if budget["attempted"]>=MAX_RETRIES:
            local["madlad_retry_budget"]+=1
            break
        try:
            masked,protected=mask(source,brand,kind)
        except ValueError:
            local["madlad_mask:"+kind+":source_invalid"]+=1
            continue
        if not protected or len(encode(masked))>MAX_INPUT:
            local["madlad_mask:"+kind+":token_or_span_limit"]+=1
            continue
        budget["attempted"]+=1
        local["madlad_mask:"+kind+":attempted"]+=1
        value=attempt(kind+"_marker",masked,protected)
        if value is not None:
            stats.update(local)
            methods[kind+"_marker_review"]+=1
            return value,None
    stats.update(local)
    return None,{"source":source,"attempts":trace,"diagnostics":dict(local)}


def translate_field(source,brand,field,encode,infer):
    stats=Counter()
    methods=Counter()
    budget=Counter()
    try:
        parts=source_parts(source,brand,field,encode)
    except ValueError as exc:
        code=str(exc)
        if not re.fullmatch(r"madlad_[a-z0-9_]+",code):
            code="madlad_source_invalid"
        return None,{"reason":code,"field_diagnostics":dict(stats)}
    translated=[]
    for index,part in enumerate(parts):
        value,failure=translate_segment(part,brand,encode,infer,stats,methods,budget)
        if value is None:
            return None,{"reason":"madlad_segment_integrity","segment_index":index+1,
                         "segments":len(parts),"failure":failure,
                         "field_diagnostics":dict(stats),"methods":dict(methods)}
        translated.append(value)
    final=check(" ".join(source.split())," ".join(translated),brand,stats,"reassembly")
    if final is None or not b.safe_translation(source,final,brand,500 if field=="name" else 12000):
        return None,{"reason":"madlad_field_integrity","candidate":" ".join(translated),
                     "field_diagnostics":dict(stats),"methods":dict(methods)}
    return final,{"segments":len(parts),"methods":dict(methods),"field_diagnostics":dict(stats)}


class Runtime:
    def __init__(self,directory):
        import ctranslate2
        import sentencepiece as spm
        path=directory/"model"
        self.sp=spm.SentencePieceProcessor(model_file=str(path/"spiece.model"))
        self.translator=ctranslate2.Translator(str(path),device="cpu",compute_type="int8",
                                               inter_threads=1,intra_threads=2)
        self.stats=Counter()

    def encode(self,text,language):
        if language not in ("es","en","fr","de"):
            raise ValueError("madlad_target_language")
        return self.sp.encode("<2"+language+"> "+text,out_type=str)+["</s>"]

    @functools.lru_cache(maxsize=256)
    def infer(self,text,language):
        tokens=self.encode(text,language)
        self.stats["calls"]+=1
        if len(tokens)>MAX_INPUT or "<unk>" in tokens:
            self.stats["input_rejected"]+=1
            return ()
        result=self.translator.translate_batch([tokens],beam_size=4,num_hypotheses=4,
                    max_input_length=MAX_INPUT,max_decoding_length=MAX_OUTPUT,
                    return_end_token=True,disable_unk=True)[0]
        candidates=[]
        for seq in result.hypotheses:
            self.stats["hypotheses"]+=1
            if (not seq or seq[-1]!="</s>" or len(seq)>=MAX_OUTPUT
                    or any(t in ("<unk>","<pad>","</s>") for t in seq[:-1])):
                self.stats["decoder_rejected"]+=1
                continue
            value=self.sp.decode_pieces(seq[:-1])
            if value and len(value)<=12000:
                candidates.append(value)
                self.stats["decoded"]+=1
        return tuple(candidates)


