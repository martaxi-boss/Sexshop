import copy
from collections import Counter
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

    def test_numeric_candidate_requires_order_and_no_new_values(self):
        source = "Peça 12,5 cm e 3 mm."
        self.assertEqual(module.numeric_candidate(source, [
            "Part 3 cm and 12.5 mm.", "Part 12.5 cm and 3 mm."
        ]), "Part 12.5 cm and 3 mm.")
        self.assertIsNone(module.numeric_candidate(source, ["Part 12.5 cm."]))
        self.assertIsNone(module.numeric_candidate("Sem números", ["Part 1"]))
        self.assertEqual(module.numeric_candidate("Peça 1,5 cm", ["Part 1.5 cm"]), "Part 1.5 cm")
        # A three-digit fractional tail has conflicting meanings in FR/PT;
        # it cannot be normalized by swapping punctuation without a locale.
        self.assertIsNone(module.numeric_candidate("Até 1.000 modos", ["Jusqu'à 1,000 modes"]))
        self.assertEqual(module.numeric_candidate("Até 1.000 modos", ["Jusqu'à 1.000 modes"]),
                         "Jusqu'à 1.000 modes")
        self.assertEqual(module.numeric_candidate("Até 1.000 modos", ["Jusqu'à 1 000 modes"]),
                         "Jusqu'à 1 000 modes")
        self.assertEqual(module.numeric_candidate("Até 1.000 modos", ["Jusqu'à 1000 modes"]),
                         "Jusqu'à 1000 modes")
        self.assertIsNone(module.numeric_candidate("1.000 modos", ["1,000 modes"]))
        self.assertIsNone(module.numeric_candidate("1.000 modos", ["1 001 modes"]))

    def test_trademark_remains_on_source_brand(self):
        source="Conheça Marca™ com 2 modos."
        self.assertIsNone(module.valid_brand_result(source,"Découvrez MarcaTM avec 2 modes.","Marca"))
        self.assertFalse(module.safe_translation(source,"Découvrez Marca avec 2 modes.","Marca",500))
        self.assertFalse(module.safe_translation(source,"Découvrez Marca avec 2 modes ™.","Marca",500))
        self.assertTrue(module.safe_translation(source,"Découvrez Marca™ avec 2 modes.","Marca",500))

    def test_product_model_references_keep_exact_spelling(self):
        source="Kiiroo Ônix+ e Pearl2+ com IPX7."
        self.assertEqual(module.reference_sequence(source),("Ônix+","Pearl2+","IPX7"))
        self.assertFalse(module.safe_translation(source,"Kiiroo Onix+ et Pearl2+ avec IPX7.","Kiiroo",500))
        self.assertIsNone(module.valid_brand_result(source,"Kiiroo Ônix+ et Pearl2+ avec IPX8.","Kiiroo"))
        self.assertTrue(module.safe_translation(source,"Kiiroo Ônix+ et Pearl2+ avec IPX7.","Kiiroo",500))
        masked, protected = module.mask_references(source)
        self.assertEqual(module.restore_references(masked.replace(" e "," et ").replace(" com "," avec "),
                                                   protected),
                         "Kiiroo Ônix+ et Pearl2+ avec IPX7.")
        self.assertIsNone(module.restore_references("Kiiroo [[RFAA]] et [[RFAA]] avec [[RFAC]].",
                                                    protected))
        self.assertIsNone(module.restore_references("Kiiroo [[RFAA]] et [[RFAB]].",protected))

    def test_numeric_masks_round_trip_and_reject_ambiguity(self):
        source = "Peça 12,5 cm e 3 mm."
        masked, values = module.mask_numeric_literals(source)
        self.assertEqual(masked, "Peça [[QZAA]] cm e [[QZAB]] mm.")
        self.assertEqual(module.restore_numeric_literals(
            "Part [[ qzaa ]] cm and [[QZAB]] mm.", values),
            "Part 12,5 cm and 3 mm.")
        for invalid in (
            "Part [[QZAA]] cm.",
            "Part [[QZAB]] cm and [[QZAA]] mm.",
            "Part [[QZAA]] cm and [[QZAA]] mm.",
            "Part [[QZAA]] cm and [[QZAB]] mm and 7.",
            "Part [[QZAA]] cm and [[QZAB]] mm and [[QZAC]].",
            "Part [[QZAA]] cm and [[QZAB]] mm and QZAC.",
        ):
            self.assertIsNone(module.restore_numeric_literals(invalid, values))
        with self.assertRaisesRegex(ValueError, "ambiguous_numeric_marker"):
            module.mask_numeric_literals("Existing [[QZAA]] 12")

    def test_numeric_model_alternatives_and_protected_recovery(self):
        stats = Counter()
        source = "Peça 20 cm."
        def alternative(text, count):
            return ["Part 99 cm."] if count == 1 else ["Part 99 cm.", "Part 20 cm."]
        self.assertEqual(module.translate_numeric_segment(source, alternative, stats), "Part 20 cm.")
        self.assertEqual(stats["alternative_hypothesis"], 1)

        def masked(text, count):
            if "[[QZAA]]" in text:
                return ["Part [[QZAA]] cm."]
            return ["Part 99 cm."]
        self.assertEqual(module.translate_numeric_segment(source, masked, stats), "Part 20 cm.")
        self.assertEqual(stats["protected_literal_recovery"], 1)
        with self.assertRaisesRegex(ValueError, "numeric_segment_integrity"):
            module.translate_numeric_segment(source, lambda text, count: ["Part 99 cm."], stats)
        self.assertEqual(stats["unresolved_numeric_segment"], 1)

    def test_literal_anchored_recovery_preserves_original_technical_values(self):
        source = "Peça -12,5 cm x 3 mm, referência AB-20."
        def infer(text, count):
            translations = {"Peça": "Part", "referência": "reference"}
            if text in translations:
                return [translations[text]]
            # Model cannot reliably reproduce the entire original phrase.
            return ["Incorrect 99"]
        stats = Counter()
        self.assertEqual(module.translate_numeric_segment(source, infer, stats),
                         "Part -12,5 cm x 3 mm, reference AB-20.")
        self.assertEqual(stats["literal_anchored_recovery_review_required"], 1)
        self.assertEqual(stats["unresolved_numeric_segment"], 0)

    def test_anchored_recovery_fails_closed_for_invalid_prose(self):
        source = "Peça 20 cm e 3 mm."
        for invalid in ("", "word 99", "[[QZAA]]", "!!!", "<b>word</b>"):
            self.assertIsNone(module.literal_anchored_candidate(
                source, lambda text, count: [invalid]))
        self.assertIsNone(module.literal_anchored_candidate(
            "Existing [[QZAA]] 12", lambda text, count: ["Valid prose"]))
        self.assertIsNone(module.literal_anchored_candidate(
            "Sem números", lambda text, count: ["No numbers"]))

    def test_clause_recovery_retains_original_number_sequence(self):
        source = "Peça 20 cm; altura 3 mm."
        results = {"Peça 20 cm;": "Part 20 cm;", "altura 3 mm.": "height 3 mm."}
        def infer(text, count):
            return [results.get(text, "Incorrect 99")]
        stats = Counter()
        self.assertEqual(module.translate_numeric_segment(source, infer, stats),
                         "Part 20 cm; height 3 mm.")
        self.assertEqual(stats["clause_recovery"], 1)

    def test_catalogue_incremental_add_remove_and_price_changes(self):
        overlay, _ = module.build_overlay(self.catalog, {}, "engine-v1", self.translate)
        self.assertEqual(self.calls, 8)
        self.p["price"] = 29
        self.p["affiliateUrl"] = "https://example.invalid/revised"
        unchanged, reused = module.build_overlay(self.catalog, overlay, "engine-v1", self.translate)
        self.assertEqual(unchanged, overlay)
        self.assertEqual(reused, 4)
        self.assertEqual(self.calls, 8)
        added = {**self.p, "id": "456", "description": "Outro artigo 10 cm"}
        self.catalog["products"].append(added)
        expanded, reused = module.build_overlay(self.catalog, unchanged, "engine-v1", self.translate)
        self.assertEqual(set(expanded["entries"]), {"123", "456"})
        self.assertEqual(reused, 4)
        self.assertEqual(self.calls, 16)
        self.catalog["products"] = [added]
        reduced, reused = module.build_overlay(self.catalog, expanded, "engine-v1", self.translate)
        self.assertEqual(set(reduced["entries"]), {"456"})
        self.assertEqual(reused, 4)
        self.assertEqual(self.calls, 16)

    def test_partial_refresh_retains_valid_translations_and_retries_only_missing(self):
        def fail_french(text, language):
            if language == "fr":
                raise ValueError("fixture failure")
            return self.translate(text, language)
        partial, _ = module.build_overlay(self.catalog, {}, "engine-v1", fail_french, incremental=True)
        self.assertEqual(partial["pending"], 1)
        self.assertEqual(set(partial["entries"]["123"]["translations"]), {"de", "en", "es"})
        calls = self.calls
        complete, reused = module.build_overlay(self.catalog, partial, "engine-v1", self.translate, incremental=True)
        self.assertEqual(complete["pending"], 0)
        self.assertEqual(reused, 3)
        self.assertEqual(self.calls, calls + 2)

    def test_bounded_rotation_does_not_starve_later_products(self):
        self.catalog["products"].append({**self.p, "id": "456"})
        def failure(text, language):
            raise ValueError("fixture failure")
        first, _ = module.build_overlay(self.catalog, {}, "engine-v1", failure, incremental=True, max_attempts=1)
        self.assertEqual(first["retryAfterKey"], ["123", "de"])
        second, _ = module.build_overlay(self.catalog, first, "engine-v1", failure, incremental=True, max_attempts=1)
        self.assertEqual(second["retryAfterKey"], ["123", "en"])
        third, _ = module.build_overlay(self.catalog, second, "engine-v1", self.translate, incremental=True, max_attempts=4)
        self.assertEqual(third["retryAfterKey"], ["456", "en"])
        self.assertEqual(third["pending"], 4)
        self.assertEqual(set(third["entries"]["456"]["translations"]), {"de", "en"})

    def test_partial_refresh_prunes_removed_and_changed_text_immediately(self):
        self.catalog["products"].append({**self.p, "id": "456"})
        original, _ = module.build_overlay(self.catalog, {}, "engine-v1", self.translate, incremental=True)
        self.catalog["products"] = [{**self.p, "description": "Revisto 20 cm"}]
        result, _ = module.build_overlay(self.catalog, original, "engine-v1", self.translate,
                                        incremental=True, can_continue=lambda: False)
        self.assertEqual(set(result["entries"]), {"123"})
        self.assertEqual(result["entries"]["123"]["translations"], {})
        self.assertEqual(result["pending"], 4)

    def test_review_required_recovery_cannot_auto_publish(self):
        def model(text, language):
            if language == "fr":
                model.numeric_recovery_stats["literal_anchored_recovery_review_required"] += 1
            return self.translate(text, language)
        model.numeric_recovery_stats = Counter()
        partial, _ = module.build_overlay(self.catalog, {}, "engine-v1", model, incremental=True)
        self.assertEqual(partial["reviewRequired"], [["123", "fr"]])
        self.assertNotIn("fr", partial["entries"]["123"]["translations"])
        self.assertEqual(partial["pending"], 1)
        complete, _ = module.build_overlay(self.catalog, partial, "engine-v1", self.translate, incremental=True)
        self.assertEqual(complete["reviewRequired"], [])
        self.assertEqual(complete["pending"], 0)

    def test_brand_spelling_and_count(self):
        source = "Marca Teste 20, marca teste."
        self.assertEqual(module.preserve_brand_spelling(source, "marca teste 20, MARCA TESTE.", "Marca Teste"), source)
        self.assertIsNone(module.preserve_brand_spelling(source, "Other 20, Marca Teste.", "Marca Teste"))
        self.assertFalse(module.safe_translation(source,"Other 20, Marca Teste.","Marca Teste",500))

    def test_brand_markers_restore_exact_original_occurrences(self):
        source = "Marca 20 e MARCA 20."
        masked, protected = module.mask_brand(source,"Marca 20")
        self.assertEqual(masked,"[[BZAA]] e [[BZAB]].")
        self.assertEqual(module.restore_brand("[[ bzaa ]] and [[BZAB]].",protected),"Marca 20 and MARCA 20.")
        for invalid in ("[[BZAA]].","[[BZAB]] [[BZAA]]","[[BZAA]] [[BZAA]]","[[BZAA]] [[BZAB]] BZAC"):
            self.assertIsNone(module.restore_brand(invalid,protected))
        with self.assertRaisesRegex(ValueError,"ambiguous_brand_marker"):
            module.mask_brand("[[BZAA]] Marca","Marca")

    def test_brand_guard_marker_recovery_with_numeric_brand(self):
        source = "Artigo Marca 20, medida 3 cm."
        calls = []
        def run(text, brand):
            calls.append((text,brand))
            if "[[BZAA]]" in text:
                return "Item [[BZAA]], size 3 cm."
            return "Item Other 20, size 3 cm."
        stats = Counter()
        self.assertEqual(module.brand_guarded_edge(source,"Marca 20",run,stats),"Item Marca 20, size 3 cm.")
        self.assertEqual(stats["brand_marker_recovery"],1)
        self.assertEqual(module.recovery_review_count(stats),0)
        self.assertEqual(len(calls),2)

    def test_brand_fragment_fallback_requires_review(self):
        def run(text, brand):
            return {"Artigo":"Item","medida 3 cm.":"size 3 cm."}.get(text,"Incorrect 3 cm.")
        stats = Counter()
        result = module.brand_guarded_edge("Artigo Marca medida 3 cm.","Marca",run,stats)
        self.assertEqual(result,"Item Marca size 3 cm.")
        self.assertEqual(module.recovery_review_count(stats),1)

    def test_fragment_recovery_preserves_original_brand_punctuation_boundaries(self):
        source = "Peça:Marca, medida 20 cm."
        stats = Counter()
        calls = []
        def run(text, brand):
            calls.append(text)
            return {"Peça:":"Item", ", medida 20 cm.":"size 20 cm.",
                    "Peça":"Item", "medida 20 cm":"size 20 cm"}.get(text, "ItemMarca 20 cm.")
        result = module.brand_guarded_edge(source,"Marca",run,stats)
        self.assertEqual(result,"Item:Marca, size 20 cm.")
        self.assertEqual(stats["brand_validation:fragment:complete_brand_term_lost"],1)
        self.assertEqual(stats["brand_boundary_recovery_attempted"],1)
        self.assertEqual(stats["brand_boundary_recovery"],1)
        self.assertEqual(module.recovery_review_count(stats),1)
        self.assertEqual(module.number_sequence(result),module.number_sequence(source))
        self.assertEqual(len(calls),6)

    def test_boundary_recovery_still_rejects_wrong_numbers(self):
        source = "Peça:Marca, medida 20 cm."
        stats = Counter()
        def run(text, brand):
            return {"Peça:":"Item", ", medida 20 cm.":"size 20 cm.",
                    "Peça":"Item", "medida 20 cm":"size 99 cm"}.get(text,"ItemMarca 20 cm.")
        with self.assertRaisesRegex(ValueError,"brand_segment_integrity"):
            module.brand_guarded_edge(source,"Marca",run,stats)
        self.assertEqual(stats["brand_boundary_recovery_attempted"],1)
        self.assertEqual(stats["brand_boundary_recovery"],0)

    def test_boundary_recovery_never_bypasses_review(self):
        source = "Peça:Marca, medida 20 cm."
        self.p["description"] = source
        def model(text,language):
            if text == source and language == "fr":
                def run(text, brand):
                    return {"Peça:":"Item", ", medida 20 cm.":"size 20 cm.",
                            "Peça":"Item", "medida 20 cm":"size 20 cm"}.get(text,"ItemMarca 20 cm.")
                return module.brand_guarded_edge(text,"Marca",run,model.numeric_recovery_stats)
            return self.translate(text,language)
        model.numeric_recovery_stats=Counter()
        overlay,_=module.build_overlay(self.catalog,{},"engine-v3",model,incremental=True)
        self.assertNotIn("fr",overlay["entries"]["123"]["translations"])
        self.assertEqual(overlay["reviewRequired"],[["123","fr"]])

    def test_brand_field_path_used_and_review_pair_not_published(self):
        calls = []
        def model(text,language):
            self.fail("unprotected model path called")
        def protected(text,language,brand):
            calls.append((language,brand))
            if language == "de":
                model.numeric_recovery_stats["brand_anchored_recovery_review_required"] += 1
            return language+" "+text
        model.translate_with_brand = protected
        model.numeric_recovery_stats = Counter()
        overlay,_ = module.build_overlay(self.catalog,{},"engine-v2",model,incremental=True)
        self.assertEqual(len(calls),8)
        self.assertEqual(overlay["reviewRequired"],[["123","de"]])
        self.assertNotIn("de",overlay["entries"]["123"]["translations"])

    def test_strict_builder_refuses_unreviewed_recovery(self):
        def model(text, language):
            model.numeric_recovery_stats["brand_segmented_recovery_review_required"] += 1
            return self.translate(text, language)
        model.numeric_recovery_stats = Counter()
        with self.assertRaisesRegex(ValueError, "translation_coverage_failed"):
            module.build_overlay(self.catalog, {}, "engine-v3", model)

    def test_complete_brand_terms_are_not_arbitrary_substrings(self):
        source = "X artigo."
        target = "X example."
        self.assertEqual(module.brand_mode(source,"X"),"term")
        self.assertEqual(module.brand_count(target,"X","raw"),2)
        self.assertEqual(module.brand_count(target,"X","term"),1)
        self.assertIsNone(module.valid_brand_result(source,target,"X","raw"))
        self.assertEqual(module.valid_brand_result(source,target,"X","term"),target)
        self.assertFalse(module.safe_translation(source,target,"X",500))
        self.assertTrue(module.safe_translation(source,target,"X",500,matching_mode="term"))
        self.assertFalse(module.safe_translation(source,"example.","X",500))
        self.assertFalse(module.safe_translation(source,"X X example.","X",500))
        self.assertIsNone(module.preserve_brand_spelling(source,"example.","X"))
        self.assertIsNone(module.valid_brand_result(source,"example.","X"))
        self.assertTrue(module.safe_translation("X peça.","Part X.","X",500))
        self.assertFalse(module.safe_translation("X X peça.","X example.","X",500))
        self.assertTrue(module.safe_translation("Marca MarcaPlus","Marca MarcaPlus item","Marca",500))
        self.assertFalse(module.safe_translation("Marca MarcaPlus","MarcaPlus MarcaPro","Marca",500))

    def test_embedded_source_brand_is_not_silently_discarded(self):
        source = "Marca MarcaPlus"
        self.assertEqual(module.brand_mode(source,"Marca"),"raw")
        self.assertFalse(module.safe_translation(source,"Marca Other","Marca",500))
        self.assertEqual(module.brand_count(source,"Marca","raw"),2)
        self.assertEqual(module.brand_count(source,"Marca","term"),1)

    def test_complete_brand_matching_is_frozen_across_pivots(self):
        stats = Counter()
        source = "X artigo."
        mode = module.brand_mode(source,"X")
        english = module.brand_guarded_edge(source,"X",lambda text,brand:"X example.",stats,mode)
        self.assertEqual(english,"X example.")
        french = module.brand_guarded_edge(english,"X",lambda text,brand:"X texte.",stats,mode)
        self.assertEqual(french,"X texte.")
        self.assertEqual(stats["brand_guard_recovery_attempted"],0)
        self.assertGreater(stats["brand_incidental_substring_distinguished"],0)

    def test_brand_diagnostics_do_not_accept_invalid_brand(self):
        stats = Counter()
        self.assertIsNone(module.valid_brand_result("X artigo.","X example.","X","raw",
                                                    stats=stats,stage="plain"))
        self.assertEqual(stats["brand_validation:plain:raw_mismatch_with_equal_complete_terms"],1)
        self.assertIsNone(module.valid_brand_result("X artigo.","example.","X","term",
                                                    stats=stats,stage="plain"))
        self.assertEqual(stats["brand_validation:plain:missing_occurrence"],1)

    def test_repeated_brand_segments_preserve_complete_multiword_spans(self):
        source = " ".join(["Marca Teste 20 cm."]*19)
        segments = module.repeated_brand_segments(source,"Marca Teste",str.split,max_tokens=14)
        self.assertEqual(" ".join(segments),source)
        self.assertEqual(sum(module.brand_count(s,"Marca Teste") for s in segments),19)
        self.assertTrue(all(1 <= module.brand_count(s,"Marca Teste") <= 8 for s in segments))
        self.assertTrue(all(len(s.split()) <= 14 for s in segments))
        # A period within the protected term must not create a split.
        dotted = " ".join(["Marca. Teste 3 cm."]*18)
        parts = module.repeated_brand_segments(dotted,"Marca. Teste",str.split)
        self.assertEqual(" ".join(parts),dotted)
        self.assertEqual(sum(module.brand_count(s,"Marca. Teste") for s in parts),18)

    def test_repeated_brand_recovery_reuses_guard_and_requires_review(self):
        source = " ".join(["Marca 20 cm."]*20)
        stats = Counter()
        def run(text, brand):
            if "[[BZAA]]" in text:
                return text.replace("cm.","cm. translated")
            # Deliberately lose the brand in the ordinary hypothesis.
            return text.replace("Marca","Other")
        with self.assertRaisesRegex(ValueError,"brand_segment_integrity"):
            module.brand_guarded_edge(source,"Marca",lambda text, brand:"Other 20 cm.",stats)
        self.assertEqual(stats["brand_fragment_span_limit"],1)
        recovered = module.recover_repeated_brand_field(source,"Marca",str.split,run,stats)
        self.assertEqual(module.brand_count(recovered,"Marca"),20)
        self.assertEqual(module.number_sequence(recovered),module.number_sequence(source))
        self.assertEqual(stats["brand_segmented_recovery_review_required"],1)
        self.assertGreaterEqual(module.recovery_review_count(stats),1)

    def test_repeated_brand_recovery_rejects_numeric_damage_and_excess_input(self):
        source = " ".join(["Marca 20 cm."]*20)
        stats = Counter()
        with self.assertRaisesRegex(ValueError,"brand_segment_integrity"):
            module.recover_repeated_brand_field(source,"Marca",str.split,
                lambda text,brand:text.replace("20","99"),stats)
        self.assertEqual(stats["brand_segmented_recovery_review_required"],0)
        with self.assertRaisesRegex(ValueError,"brand_repeated_source_limit"):
            module.repeated_brand_segments(" ".join(["Marca"]*257),"Marca",str.split)
        with self.assertRaisesRegex(ValueError,"brand_repeated_indivisible_segment"):
            module.repeated_brand_segments("Marca"*20,"Marca",str.split)

    def test_segmented_recovery_review_cannot_auto_publish(self):
        def protected(text,language,brand):
            if language == "fr":
                model.numeric_recovery_stats["brand_segmented_recovery_review_required"] += 1
            return language+" "+text
        def model(text,language):
            self.fail("unprotected model path called")
        model.translate_with_brand = protected
        model.numeric_recovery_stats = Counter()
        overlay,_ = module.build_overlay(self.catalog,{},"engine-v3",model,incremental=True)
        self.assertEqual(overlay["reviewRequired"],[["123","fr"]])
        self.assertEqual(overlay["pending"],1)
        self.assertNotIn("fr",overlay["entries"]["123"]["translations"])

if __name__=="__main__":
    unittest.main()
