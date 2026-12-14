import importlib.util
from collections import Counter
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location("madlad",Path(__file__).resolve().parents[1]/"scripts/madlad-engine.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class MadladCandidateTests(unittest.TestCase):
    def test_roundtrip_compound_and_reference(self):
        source="Peso: 120g/4,20oz/0,26lb; Modelo AB2+."
        masked,p=m.mask(source,"Marca","measurement")
        self.assertIn("[[MEAA]]",masked)
        self.assertEqual(list(p.values()),["120g/4,20oz/0,26lb"])
        self.assertEqual(m.restore("Poids: [[MEAA]]; Modèle AB2+.",p),
                         "Poids: 120g/4,20oz/0,26lb; Modèle AB2+.")
        self.assertIsNone(m.restore("Poids: [[MEAA]] [[MEAA]]",p))
        self.assertIsNone(m.restore("Poids: [[MEAA]] MEAA",p))
        masked,p=m.mask(source,"Marca","reference")
        self.assertEqual(list(p.values()),["AB2+"])
        self.assertIn("[[RFAA]]",masked)

    def test_trademark_word_without_catalogue_brand(self):
        source="O artigo Universal™ está fechado."
        self.assertIsNone(m.check(source,"Le produit™ Universal est fermé.","Marca",Counter(),"plain"))
        self.assertIsNone(m.check(source,"Le produit Universel™ est fermé.","Marca",Counter(),"plain"))
        masked,p=m.mask(source,"Marca","brand")
        self.assertEqual(list(p.values()),["Universal™"])
        self.assertEqual(m.check(source,m.restore("Le produit [[BZAA]] est fermé.",p),
                                 "Marca",Counter(),"brand_marker"),
                         "Le produit Universal™ est fermé.")

    def test_compound_guard_rejects_changed_units(self):
        source="Peso: 120g/4,20oz/0,26lb."
        self.assertIsNone(m.check(source,"Poids: 120g/4,20ml/0,26lb.","Marca",Counter(),"plain"))

    def test_overlapping_brand_reference_and_symbol(self):
        source="Marca AB2+™ mede 20 cm."
        masked,p=m.mask(source,"Marca AB2+","number")
        self.assertEqual(list(p.values()),["Marca AB2+™","20"])
        self.assertEqual(m.restore(masked,p),source)

    def test_marker_namespace_matches_only_allocated_labels(self):
        source="A peça mede 20 cm."
        masked,p=m.mask(source,"Marca","number")
        self.assertEqual(list(p.values()),["20"])
        self.assertEqual(m.restore(masked,p),source)
        self.assertIsNone(m.restore("La pièce mesure [[QZAA]] cm. meab",p))
        with self.assertRaisesRegex(ValueError,"madlad_ambiguous_marker"):
            m.mask("A peça MEAA mede 20 cm.","Marca","number")

    def test_grouped_thousands(self):
        _,p=m.mask("Inclui 1 000 artigos.","Marca","number")
        self.assertEqual(list(p.values()),["1 000"])

    def test_labels_and_flattened_heading(self):
        source="RESUMO Bem-vindo ao projeto. Ref. Marca. Teste mede 20 cm. Outra peça."
        parts=m.source_parts(source,"Marca. Teste","description",str.split)
        self.assertEqual(parts,["RESUMO","Bem-vindo ao projeto.",
                                "Ref. Marca. Teste mede 20 cm.","Outra peça."])
        labels=" ".join(name+": "+("texto neutro "*10).strip()
                        for name in ("Peso","Material","Acabamento","Altura","Largura","Carga"))
        pieces=m.split_labels(labels,"Marca")
        self.assertEqual(len(pieces),6)
        self.assertEqual(" ".join(pieces),labels)

    def test_plain_success_does_not_retry(self):
        calls=[]
        def infer(text):
            calls.append(text)
            return ["L'article Marca mesure 20 cm."]
        value,detail=m.translate_field("O artigo Marca mede 20 cm.","Marca","description",str.split,infer)
        self.assertEqual(value,"L'article Marca mesure 20 cm.")
        self.assertEqual(len(calls),1)
        self.assertEqual(detail["methods"],{"direct":1})

    def test_measurement_retry_keeps_whole_field_guards(self):
        source="Peso: 120g/4,20oz/0,26lb para peça."
        calls=[]
        def infer(text):
            calls.append(text)
            if "[[MEAA]]" in text:
                return ["Poids: [[MEAA]] pour la pièce."]
            return ["Poids: 120 g pour la pièce."]
        value,detail=m.translate_field(source,"Marca","description",str.split,infer)
        self.assertEqual(value,"Poids: 120g/4,20oz/0,26lb pour la pièce.")
        self.assertEqual(len(calls),2)
        self.assertEqual(detail["methods"]["measurement_marker_review"],1)

    def test_bad_marker_output_remains_rejected(self):
        value,detail=m.translate_field("Artigo Marca de 20 cm.","Marca","description",str.split,
                                      lambda text:["Autre article 99 cm."])
        self.assertIsNone(value)
        self.assertEqual(detail["reason"],"madlad_segment_integrity")


if __name__=="__main__":
    unittest.main()
