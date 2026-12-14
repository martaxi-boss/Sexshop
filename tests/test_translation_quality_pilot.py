import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location("quality",Path(__file__).resolve().parents[1]/"scripts/translation-quality-pilot.py")
q=importlib.util.module_from_spec(spec)
spec.loader.exec_module(q)


class QualityPilotTests(unittest.TestCase):
    def test_context_controls_accept_reviewed_equivalents_not_opposite_meanings(self):
        self.assertTrue(q.matches_control("fr","closed_door",["La porte est fermée."]))
        self.assertTrue(q.matches_control("de","closed_door",["Die Tür ist zu."]))
        self.assertTrue(q.matches_control("fr","negation",["La porte n’est pas ouverte."]))
        self.assertTrue(q.matches_control("de","negation",["Die Tür ist nicht geöffnet."]))
        self.assertFalse(q.matches_control("fr","negation",["La porte est ouverte."]))
        self.assertFalse(q.matches_control("de","closed_door",["A porta está fechada."]))
        self.assertFalse(q.matches_control("de","negation",["Die Tür ist offen."]))

    def test_ambiguous_greeting_is_reported_without_hiding_clear_control_failure(self):
        from contextlib import redirect_stdout
        from io import StringIO
        import json
        class Model:
            stats=q.Counter()
            bad=False
            def infer(self,text,language):
                answers={
                    ("fr","Bom dia."):"Bonne journée.",
                    ("de","Bom dia."):"Guten Morgen.",
                    ("fr","A porta está fechada."):"La porte est fermée.",
                    ("de","A porta está fechada."):"Die Tür ist geschlossen.",
                    ("fr","A porta não está aberta."):"La porte n'est pas ouverte.",
                    ("de","A porta não está aberta."):"Die Tür ist nicht offen.",
                    ("fr","A caixa tem 20 cm."):"La boîte mesure 20 cm.",
                    ("de","A caixa tem 20 cm."):"Die Kiste ist 20 cm lang.",
                    ("fr","O produto LEGO tem 20 cm."):"Le produit LEGO mesure 20 cm.",
                    ("de","O produto LEGO tem 20 cm."):"Das Produkt LEGO ist 20 cm lang."}
                if self.bad and text=="A porta não está aberta." and language=="fr":
                    return ["La porte est ouverte."]
                return [answers[(language,text)]]
        direct=Model()
        out=StringIO()
        with redirect_stdout(out):
            q.direct_smoke(direct)
        report=json.loads(out.getvalue())
        self.assertFalse(report["quality_direct_smoke"]["fr:greeting"]["original_literal_match"])
        self.assertTrue(report["quality_direct_smoke"]["fr:greeting"]["requires_language_review"])
        self.assertTrue(report["basic_runtime_ok"])
        self.assertFalse(report["production_authorized"])
        direct.bad=True
        with redirect_stdout(StringIO()):
            with self.assertRaisesRegex(ValueError,"quality_direct_smoke_failed"):
                q.direct_smoke(direct)

    def test_decoder_diagnostics_keep_existing_rejection_rules(self):
        class Tokenizer:
            eos_token="</s>"
            unk_token="<unk>"
            def convert_tokens_to_ids(self,tokens):
                return tokens
            def decode(self,ids,skip_special_tokens=True):
                return " ".join(ids)
        stats=q.Counter()
        result=q.decode_hypotheses([
            ["__fr__","Bonjour","</s>"],["__de__","Hallo","</s>"],
            ["__fr__","Bonjour","!"],["__fr__","<unk>","</s>"],["__fr__"]
        ],Tokenizer(),"__fr__",stats)
        self.assertEqual(result,["Bonjour"])
        for reason in ("decoded","wrong_prefix","missing_eos","unknown_output_token","too_short"):
            self.assertEqual(stats["decoder:"+reason],1)

    def test_integrity_diagnostics_distinguish_model_and_content_failures(self):
        stats=q.Counter()
        self.assertIsNone(q.exact_candidate("Marca 20 cm.",["Other 20 cm.","Marca 99 cm."],
                                             "Marca",stats=stats))
        self.assertEqual(stats["brand_validation:direct:missing_occurrence"],1)
        self.assertEqual(stats["brand_validation:direct:numeric_sequence"],1)
        self.assertIsNone(q.exact_candidate("Marca 20 cm.",[],"Marca",stats=stats))
        self.assertEqual(stats["direct:no_decoded_hypotheses"],1)

    def test_direct_context_prefers_integrity_valid_hypothesis(self):
        text="Artigo Marca, medida 20 cm."
        result,methods=q.context_candidate(text,"Marca",str.split,lambda s:[
            "Item Other, size 20 cm.","Item Marca, size 99 cm.","Item Marca, size 20 cm."])
        self.assertEqual(result,"Item Marca, size 20 cm.")
        self.assertEqual(methods,{"direct":1})

    def test_no_guessing_or_fragment_reconstruction(self):
        with self.assertRaisesRegex(ValueError,"quality_direct_integrity"):
            q.context_candidate("Artigo Marca 20 cm.","Marca",str.split,lambda s:["Other 99 cm."])

    def test_exact_brand_marker_roundtrip(self):
        text="Artigo Marca 20 cm."
        def infer(s):
            if "[[BZAA]]" in s:
                return ["Item [[BZAA]] 20 cm."]
            return ["Other 20 cm."]
        result,methods=q.context_candidate(text,"Marca",str.split,infer)
        self.assertEqual(result,"Item Marca 20 cm.")
        self.assertEqual(methods,{"exact_brand_marker":1})

    def test_split_preserves_complete_brand_and_refuses_long_sentence(self):
        text="Artigo Marca. Teste 20 cm. Outra peça."
        parts=q.full_context_segments(text,"Marca. Teste",str.split,max_tokens=5)
        self.assertEqual(" ".join(parts),text)
        self.assertEqual(parts,["Artigo Marca. Teste 20 cm.","Outra peça."])
        with self.assertRaisesRegex(ValueError,"quality_sentence_too_long"):
            q.full_context_segments("Um dois três quatro cinco.","Marca",str.split,max_tokens=3)

    def test_sentence_first_does_not_pack_short_paragraphs(self):
        source="Artigo Marca de 20 cm. Contém 2 peças Marca."
        self.assertEqual(q.full_context_segments(source,"Marca",str.split),[source])
        self.assertEqual(q.full_context_segments(source,"Marca",str.split,sentence_first=True),
                         ["Artigo Marca de 20 cm.","Contém 2 peças Marca."])
        def infer(text):
            return {
                "Artigo Marca de 20 cm.":["Item Marca measuring 20 cm."],
                "Contém 2 peças Marca.":["Contains 2 Marca parts."]
            }.get(text,["Item Marca measuring 20 cm."])
        with self.assertRaisesRegex(ValueError,"quality_direct_integrity"):
            q.context_candidate(source,"Marca",str.split,infer)
        stats=q.Counter()
        result,methods=q.context_candidate(source,"Marca",str.split,infer,
                                           sentence_first=True,stats=stats)
        self.assertEqual(result,"Item Marca measuring 20 cm. Contains 2 Marca parts.")
        self.assertEqual(methods,{"direct":2})
        self.assertEqual(stats["context:segments"],2)
        self.assertEqual(q.builder.number_sequence(result),("20","2"))

    def test_sentence_first_protects_abbreviations_brands_and_decimals(self):
        source="Ref. Marca. Teste: 2,5 cm. Outra peça."
        parts=q.full_context_segments(source,"Marca. Teste",str.split,sentence_first=True)
        self.assertEqual(parts,["Ref. Marca. Teste: 2,5 cm.","Outra peça."])
        self.assertEqual(" ".join(parts),source)
        source="Marca. Teste mede 2,5 metros. Outra peça."
        parts=q.full_context_segments(source,"Marca. Teste",str.split,sentence_first=True)
        self.assertEqual(parts,["Marca. Teste mede 2,5 metros.","Outra peça."])
        self.assertEqual(q.builder.number_sequence(" ".join(parts)),("2.5",))

    def test_sentence_first_does_not_accept_missing_brand_or_wrong_numbers(self):
        source="Marca mede 20 cm. Contém 2 peças Marca."
        def infer(text):
            return ["Marca measures 20 cm."] if text=="Marca mede 20 cm." else ["Contains 9 pieces."]
        stats=q.Counter()
        with self.assertRaisesRegex(ValueError,"quality_direct_integrity"):
            q.context_candidate(source,"Marca",str.split,infer,sentence_first=True,stats=stats)
        self.assertEqual(stats["context:rejected_segment_tokens_le_64"],1)

    def test_lexical_constraint_plan_is_source_only_and_bounded(self):
        class Tokenizer:
            all_special_ids=[0]
            def encode(self,text,add_special_tokens=False):
                return [ord(c) for c in text]
            def decode(self,ids,skip_special_tokens=True):
                return "".join(map(chr,ids))
        tok=Tokenizer()
        stats=q.Counter()
        plan=q.lexical_constraints("Marca 20 mede 2,5 cm; Marca 20.","Marca 20",tok,stats)
        self.assertEqual([tok.decode(ids) for ids in plan],["Marca 20","2,5"])
        self.assertEqual(q.lexical_constraints("X exemploX","X",tok,stats),[])
        self.assertEqual(stats["constraint:ambiguous_embedded_brand"],1)
        self.assertEqual(q.lexical_constraints("1 2 3 4 5 6 7 8 9","",tok,stats),[])
        self.assertEqual(stats["constraint:literal_budget"],1)
        self.assertEqual(q.lexical_constraints("Sem valores.","",tok,stats),[])

    def test_constrained_retry_only_for_rejected_sentence_and_whole_field_checked(self):
        source="Marca mede 20 cm. Contém 2 peças Marca."
        seen=[]
        def infer(text):
            return ["Marca measures 20 cm."] if text=="Marca mede 20 cm." else ["Contains 9 pieces."]
        def constrained(text,brand,stats):
            seen.append((text,brand))
            return ["Contains 9 Marca parts.","Contains 2 Marca parts."]
        stats=q.Counter()
        result,methods=q.context_candidate(source,"Marca",str.split,infer,
            sentence_first=True,stats=stats,constrained_infer=constrained)
        self.assertEqual(seen,[("Contém 2 peças Marca.","Marca")])
        self.assertEqual(result,"Marca measures 20 cm. Contains 2 Marca parts.")
        self.assertEqual(methods,{"direct":1,"native_lexical_constraint":1})
        self.assertEqual(stats["constraint:attempted"],1)
        self.assertEqual(stats["constraint:accepted"],1)
        with self.assertRaisesRegex(ValueError,"quality_direct_integrity"):
            q.context_candidate(source,"Marca",str.split,infer,sentence_first=True,
                constrained_infer=lambda *_:["Contains 2 parts.","Contains 9 Marca parts."])

    def test_constraint_rejects_untranslated_source_and_lost_complete_brand(self):
        source="X mede 20 cm."
        with self.assertRaisesRegex(ValueError,"quality_direct_integrity"):
            q.context_candidate(source,"X",str.split,lambda _:["Other 20 cm."],
                constrained_infer=lambda *_:[source,"example 20 cm."])

    def test_candidate_rejects_lost_complete_term_and_numeric_order(self):
        self.assertIsNone(q.exact_candidate("X peça.","example.".splitlines(),"X"))
        self.assertIsNone(q.exact_candidate("10 cm, 20 mm.",["20 mm, 10 cm."],"Marca"))


if __name__=="__main__":
    unittest.main()
