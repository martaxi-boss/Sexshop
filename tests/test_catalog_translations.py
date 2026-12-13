import copy
import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location("translation_builder",Path(__file__).resolve().parents[1]/"scripts/build-catalog-translations.py")
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class TranslationOverlayTests(unittest.TestCase):
    def setUp(self):
        self.p={"id":"123","name":"Artigo Marca 20","description":"Descrição 20 cm","brand":"Marca","price":25,"affiliateUrl":"https://example.invalid/item"}
        self.catalog={"version":1,"merchantId":"vivelavita","feedId":"pt-top2000","products":[self.p],"stale":False}
        self.calls=0

    def translate(self,text,language):
        self.calls+=1
        return language+" "+text

    def test_only_text_and_reuse(self):
        original=copy.deepcopy(self.catalog)
        overlay,reused=module.build_overlay(self.catalog,{},"engine-v1",self.translate)
        self.assertEqual(self.catalog,original)
        self.assertEqual(reused,0)
        self.assertEqual(self.calls,8)
        row=overlay["entries"]["123"]
        self.assertEqual(set(row),{"sourceHash","translations"})
        self.assertEqual(set(row["translations"]),set(module.LANGUAGES))
        for pair in row["translations"].values():
            self.assertEqual(set(pair),{"name","description"})
        again,reused=module.build_overlay(self.catalog,overlay,"engine-v1",self.translate)
        self.assertEqual(again,overlay)
        self.assertEqual(reused,4)
        self.assertEqual(self.calls,8)
        self.p["description"]="Descrição revista 20 cm"
        _,reused=module.build_overlay(self.catalog,overlay,"engine-v1",self.translate)
        self.assertEqual(reused,0)
        self.assertEqual(self.calls,16)

    def test_incomplete_rejected(self):
        with self.assertRaisesRegex(ValueError,"translation_coverage_failed"):
            module.build_overlay(self.catalog,{},"engine-v1",lambda text,language:text.replace("20","99"))

    def test_brand_and_markup_guard(self):
        self.assertFalse(module.safe_translation("Artigo Marca 20","Item other 20","Marca",500))
        self.assertFalse(module.safe_translation("Artigo 20","<b>Item 20</b>","Marca",500))
        self.assertTrue(module.safe_translation("20,5 cm","20.5 cm","Marca",500))

    def test_engine_change_invalidates(self):
        overlay,_=module.build_overlay(self.catalog,{},"engine-v1",self.translate)
        _,reused=module.build_overlay(self.catalog,overlay,"engine-v2",self.translate)
        self.assertEqual(reused,0)
        self.assertEqual(self.calls,16)

    def test_explicit_local_routes(self):
        edges = {edge: (lambda text, edge=edge: text + ":" + "-".join(edge))
                 for edge in module.MODEL_VERSIONS}
        translate = module.route_translator(edges)
        self.assertEqual(translate("texto", "es"), "texto:pt-es")
        self.assertEqual(translate("texto", "en"), "texto:pt-en")
        self.assertEqual(translate("texto", "fr"), "texto:pt-en:en-fr")
        self.assertEqual(translate("texto", "de"), "texto:pt-en:en-de")
        with self.assertRaisesRegex(ValueError, "unsupported_translation_language"):
            translate("texto", "it")
        edges.pop(("en", "de"))
        with self.assertRaisesRegex(ValueError, "local_model_direction_missing"):
            module.route_translator(edges)

    def test_bounded_presplit_segments(self):
        text = "Um dois tres. Quatro cinco seis sete oito."
        chunks = module.segment_text(text, str.split, max_tokens=3)
        self.assertEqual(" ".join(chunks), text)
        self.assertTrue(all(1 <= len(p.split()) <= 3 for p in chunks))
        self.assertEqual(module.PresplitSentence().split_sentences(chunks[0]), [chunks[0]])
        with self.assertRaisesRegex(ValueError, "translation_token_limit"):
            module.segment_text("aaaa", list, max_tokens=3)

if __name__=="__main__":
    unittest.main()
