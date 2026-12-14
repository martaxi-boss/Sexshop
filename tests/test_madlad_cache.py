import contextlib
import importlib.util
import io
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("madlad_cache", Path(__file__).resolve().parents[1] / "scripts/madlad-cache.py")
w = importlib.util.module_from_spec(spec)
spec.loader.exec_module(w)

def catalogue(name="Artigo Marca", price=25):
    return {"version":1,"merchantId":"vivelavita","feedId":"pt-top2000","stale":False,
            "products":[{"id":"123","name":name,"description":"Peça Marca mede 20 cm.",
                         "brand":"Marca","price":price}]}

def translation(p, field, lang):
    return {"name":lang+" Article Marca","description":lang+" Pièce Marca 20 cm."}[field]

def fill(cat, previous=None):
    products, cache, reused = w.new_cache(cat, previous)
    with contextlib.redirect_stdout(io.StringIO()):
        counts = w.fill_pending(products, cache, translation, lambda v: None,
                                max_attempts=1200, budget_seconds=60)
    return products, cache, reused, counts

def reviews(products, cache):
    return {"schema":1,"engine":w.ENGINE,"production_authorized":True,"reviewed_by":"synthetic-test",
            "approvals":[{"productId":pid,"language":lang,"sourceHash":w.b.source_hash(products[pid]),
                          "candidateHash":w.pair_digest(pair),"decision":"approved",
                          "reviewedFields":["name","description"],"protectedModelTerms":["Marca"]}
                         for pid,row in cache["entries"].items() for lang,pair in row["translations"].items()]}

class MadladCacheTests(unittest.TestCase):
    def test_only_new_text_requires_inference(self):
        _, old, _, counts = fill(catalogue())
        self.assertEqual(counts,(4,4,0))
        _, cache, reused = w.new_cache(catalogue(price=30),old)
        self.assertEqual(reused,4)
        self.assertFalse(w.pending_keys(cache))
        _, changed, reused = w.new_cache(catalogue(name="Novo artigo Marca"),old)
        self.assertEqual(reused,0)
        self.assertEqual(len(w.pending_keys(changed)),4)
        self.assertFalse(changed["production_authorized"])

    def test_checkpoint_and_no_retranslation(self):
        p,c,_ = w.new_cache(catalogue())
        checkpoints=[]
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(w.fill_pending(p,c,translation,lambda v: checkpoints.append(len(w.pending_keys(v))),
                             max_attempts=1,budget_seconds=60),(1,1,0))
        self.assertEqual(checkpoints,[3])
        _, new, reused = w.new_cache(catalogue(),c)
        self.assertEqual(reused,1)
        self.assertEqual(len(w.pending_keys(new)),3)

    def test_import_only_exact_source_and_never_approved(self):
        p,c,_ = w.new_cache(catalogue())
        product=p["123"]
        row={"product_id":"123","language":"fr","source_hash":w.b.source_hash(product),
             "source":{k:product[k] for k in ("brand","name","description")},
             "candidate":{k:translation(product,k,"fr") for k in w.FIELDS},"structural_pair":True}
        report={"schema":1,"model":w.m.MODEL,"revision":w.m.REVISION,
                "source_commit":w.m.SOURCE_COMMIT,"production_authorized":False,"rows":[row]}
        self.assertEqual(w.import_review_packet(p,c,report),1)
        self.assertEqual(w.import_review_packet(p,c,report),0)
        changed,cc,_=w.new_cache(catalogue(name="Novo artigo Marca"))
        self.assertEqual(w.import_review_packet(changed,cc,report),0)
        self.assertFalse(c["production_authorized"])

    def test_explicit_full_review_is_mandatory(self):
        p,c,_,_=fill(catalogue())
        review=reviews(p,c)
        bad=dict(review,production_authorized=False)
        with self.assertRaisesRegex(ValueError,"review_not_authorized"):
            w.approved_overlay(catalogue(),c,bad)
        bad=dict(review,approvals=review["approvals"][:-1])
        with self.assertRaisesRegex(ValueError,"semantic_coverage_incomplete"):
            w.approved_overlay(catalogue(),c,bad)
        good=w.approved_overlay(catalogue(),c,review)
        self.assertEqual(good["mode"],w.APPROVED_MODE)
        self.assertTrue(good["production_authorized"])
        self.assertEqual(len(good["entries"]["123"]["translations"]),4)

    def test_model_terms_and_digest_are_required(self):
        p,c,_,_=fill(catalogue())
        review=reviews(p,c)
        review["approvals"][0]["protectedModelTerms"]=["missing"]
        with self.assertRaisesRegex(ValueError,"semantic_coverage_incomplete"):
            w.approved_overlay(catalogue(),c,review)
        review=reviews(p,c)
        review["approvals"][0]["candidateHash"]="wrong"
        with self.assertRaisesRegex(ValueError,"semantic_coverage_incomplete"):
            w.approved_overlay(catalogue(),c,review)

    def test_edited_pair_is_bound_and_reviewed(self):
        p,c,_,_=fill(catalogue())
        review=reviews(p,c)
        decision=review["approvals"][0]
        pair={"name":"Article Marca","description":"Objet Marca de 20 cm."}
        decision["translation"]=pair
        with self.assertRaisesRegex(ValueError,"semantic_coverage_incomplete"):
            w.approved_overlay(catalogue(),c,review)
        decision["candidateHash"]=w.pair_digest(pair)
        result=w.approved_overlay(catalogue(),c,review)
        self.assertEqual(result["entries"]["123"]["translations"][decision["language"]],pair)

if __name__ == "__main__":
    unittest.main()
