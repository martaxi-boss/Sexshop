import contextlib
from datetime import datetime, timedelta, timezone
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location(
    "translation_worker", Path(__file__).resolve().parents[1] / "scripts/refresh-catalog-translations.py")
worker = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(worker)


class TranslationWorkerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.catalog = Path(self.temp.name) / "catalog.json"
        self.output = self.catalog.with_name(self.catalog.name + ".translations.json")
        self.calls = 0

    def snapshot(self, ids, *, price=25, stale=False):
        stamp = datetime.now(timezone.utc) - timedelta(hours=80 if stale else 0)
        data = {"version":1,"merchantId":"vivelavita","feedId":"pt-top2000",
                "updatedAt":stamp.isoformat(),"stale":False,
                "products":[{"id":str(i),"name":"Artigo Marca","description":"Descrição 20 cm",
                             "brand":"Marca","price":price} for i in ids]}
        self.catalog.write_text(json.dumps(data),encoding="utf-8")

    def translate(self, text, language):
        self.calls += 1
        return language + " " + text

    def refresh(self, translate=None, attempts=1200):
        with contextlib.redirect_stdout(io.StringIO()):
            worker.refresh(self.catalog,self.output,"engine-v1",translate or self.translate,attempts,60)

    def test_full_size_replacement_price_changes_and_pruning(self):
        self.snapshot(range(1,301))
        source = self.catalog.read_bytes()
        self.refresh()
        self.assertEqual(self.catalog.read_bytes(),source)
        self.assertEqual(self.output.stat().st_mode & 0o777,0o600)
        self.assertEqual(self.calls,2400)
        self.snapshot(range(1,301),price=29)
        previous=self.output.read_bytes()
        self.refresh()
        self.assertEqual(self.calls,2400)
        self.assertEqual(self.output.read_bytes(),previous)
        self.snapshot(range(151,451))
        self.refresh()
        result=json.loads(self.output.read_text())
        self.assertEqual(set(result["entries"]),{str(i) for i in range(151,451)})
        self.assertEqual(result["pending"],0)
        self.assertEqual(self.calls,3600)
        self.snapshot(range(151,351))
        self.refresh()
        self.assertEqual(self.calls,3600)
        self.assertEqual(len(json.loads(self.output.read_text())["entries"]),200)

    def test_source_change_mid_batch_does_not_replace_cache(self):
        self.snapshot(range(1,201))
        self.refresh(attempts=1)
        previous=self.output.read_bytes()
        changed=False
        def change_during_translation(text,language):
            nonlocal changed
            if not changed:
                self.snapshot(range(2,202))
                changed=True
            return self.translate(text,language)
        self.refresh(change_during_translation,attempts=2)
        self.assertEqual(self.output.read_bytes(),previous)

    def test_invalid_optional_cache_recovers_and_stale_feed_never_publishes(self):
        self.snapshot(range(1,201))
        self.output.write_text("{broken",encoding="utf-8")
        self.refresh(attempts=1)
        result=json.loads(self.output.read_text())
        self.assertEqual(result["pending"],799)
        previous=self.output.read_bytes()
        self.snapshot(range(1,201),stale=True)
        with self.assertRaisesRegex(ValueError,"source_not_fresh"):
            self.refresh()
        self.assertEqual(self.output.read_bytes(),previous)

    def test_symlink_sidecar_is_rejected(self):
        self.snapshot(range(1,201))
        target=Path(self.temp.name)/"other.json"
        target.write_text("unchanged",encoding="utf-8")
        self.output.symlink_to(target)
        with self.assertRaisesRegex(ValueError,"invalid_sidecar"):
            self.refresh()
        self.assertEqual(target.read_text(),"unchanged")


if __name__=="__main__":
    unittest.main()
