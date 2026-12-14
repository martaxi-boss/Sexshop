import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location("quality",Path(__file__).resolve().parents[1]/"scripts/translation-quality-pilot.py")
q=importlib.util.module_from_spec(spec)
spec.loader.exec_module(q)


class QualityPilotTests(unittest.TestCase):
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

    def test_candidate_rejects_lost_complete_term_and_numeric_order(self):
        self.assertIsNone(q.exact_candidate("X peça.","example.".splitlines(),"X"))
        self.assertIsNone(q.exact_candidate("10 cm, 20 mm.",["20 mm, 10 cm."],"Marca"))


if __name__=="__main__":
    unittest.main()
