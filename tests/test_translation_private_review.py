import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location(
    "private_review",Path(__file__).resolve().parents[1]/"scripts/translation-private-review.py")
review=importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)


class Direct:
    def encode(self,text):
        return text.split()
    def infer(self,text,language):
        if text=="Marca mede 20 cm.":
            return ["Marca measures 20 cm."]
        return ["Contains 9 pieces."]


class Native:
    def constrained(self,text,brand,language,stats):
        return ["Contains 2 pieces.","Contains 9 Marca parts."]


class PrivateReviewTests(unittest.TestCase):
    def test_exact_rejected_sentence_and_hypotheses(self):
        value,problem=review.review_field(
            "Marca mede 20 cm. Contém 2 peças Marca.","Marca","description","fr",
            Direct(),Native())
        self.assertIsNone(value)
        self.assertEqual(problem["sentence_index"],2)
        self.assertEqual(problem["source"],"Contém 2 peças Marca.")
        self.assertEqual(problem["previous_sentence"],"Marca mede 20 cm.")
        self.assertEqual(problem["source_numbers"],["2"])
        self.assertEqual(problem["source_complete_brand_count"],1)
        self.assertEqual([x["stage"] for x in problem["attempts"]],
                         ["plain","brand_marker","numeric_marker","constrained"])
        self.assertEqual(problem["attempts"][0]["candidates"][0]["hypothesis"],
                         "Contains 9 pieces.")
        self.assertFalse(any(c.get("structurally_accepted")
                             for a in problem["attempts"] for c in a["candidates"]))
        self.assertEqual(problem["attempts"][1]["candidates"][0]["restored"],None)
        self.assertEqual(problem["attempts"][3]["candidates"][1]["guard_diagnostics"]
                         ["brand_validation:constrained:numeric_sequence"],1)

    def test_successful_sentence_does_not_create_failure_record(self):
        value,problem=review.review_field(
            "Marca mede 20 cm.","Marca","description","fr",Direct(),Native())
        self.assertEqual(value,"Marca measures 20 cm.")
        self.assertIsNone(problem)

    def test_private_output_is_exclusive_mode_600_and_ci_refused(self):
        with tempfile.TemporaryDirectory() as name:
            path=Path(name).resolve()
            with patch.dict(os.environ,{"GITHUB_ACTIONS":"true"}):
                with self.assertRaisesRegex(ValueError,"private_review_not_for_ci"):
                    review.private_directory(path)
            with patch.dict(os.environ,{},clear=True):
                self.assertEqual(review.private_directory(path),path)
                path.chmod(0o755)
                with self.assertRaisesRegex(ValueError,"private_review_permissions"):
                    review.private_directory(path)
                path.chmod(0o700)
            target=path/"private-review.json"
            review.q.write_private(target,{"synthetic":True})
            self.assertEqual(target.stat().st_mode&0o777,0o600)
            self.assertEqual(json.loads(target.read_text()),{"synthetic":True})
            with self.assertRaises(FileExistsError):
                review.q.write_private(target,{"synthetic":False})
            self.assertEqual(json.loads(target.read_text()),{"synthetic":True})


if __name__=="__main__":
    unittest.main()
