import gzip
import importlib.util
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('metrics', Path(__file__).parents[1] / 'scripts/sevelora_metrics.py')
metrics = importlib.util.module_from_spec(spec)
spec.loader.exec_module(metrics)


class CounterTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 11, 21, 12, tzinfo=timezone.utc)

    def line(self, path='/', ref='-', agent='Mozilla/5.0', status=200, when=None):
        stamp = (when or self.now - timedelta(minutes=1)).strftime('%d/%b/%Y:%H:%M:%S %z')
        return f'192.0.2.45 - - [{stamp}] "GET {path} HTTP/1.1" {status} 100 "{ref}" "{agent}"\n'

    def test_guide_routes_and_first_party_audit_exclusions(self):
        marker = "?_sevelora_qa=navigation-v1"
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root)
            lines = [
                self.line("/guias"),
                self.line("/guias/primeira-compra", ref="https://www.google.pt/search?q=x"),
                self.line("/guias/materiais/"),
                self.line("/guias/privacidade"),
                self.line("/guias/nao-existe"),
                self.line("/en/guias/materiais"),
                self.line("/guias/materiais/detalhe"),
                self.line("/pt/inicio", agent="SEO-Growth-Core/1.0 (read-only sitemap audit)"),
                self.line("/pt/produto/123", agent="Sevelora-completeness/1.0"),
                self.line("/pt/catalogo" + marker),
                self.line("/pt/catalogo?tipo=sample", ref="https://sevelora.eu/pt/categoria/x" + marker),
                self.line("/pt/inicio", ref="https://other.invalid/" + marker),
                self.line("/pt/inicio?_sevelora_qa=unrelated"),
                self.line("/en/inicio", when=self.now-timedelta(days=8), agent="SEO-Growth-Core/1.0")
            ]
            (folder / metrics.LOG_NAME).write_text("".join(lines))
            result = metrics.summarize(folder, now=self.now)
            totals = result["totals"]
            self.assertEqual(totals["page_requests"], 6)
            self.assertEqual(totals["google"], 1)
            self.assertEqual(totals["qa_requests"], 4)
            self.assertEqual(result["previous_window"]["comparable"], False)
            self.assertEqual(totals["direct_unknown"], 4)
            self.assertEqual(totals["other_external"], 1)
            self.assertNotIn("navigation-v1", json.dumps(result))

    def test_origins_prefetch_bots_and_private_report(self):
        lines = ''.join([
            self.line(ref='https://www.google.pt/search?q=private'),
            self.line('/catalogo?utm_source=facebook&utm_medium=paid_social'),
            self.line('/produto/123?_rsc=private', ref='https://sevelora.eu/'),
            self.line('/produto/123', ref='https://sevelora.eu/'),
            self.line(ref='https://www.bing.com/'),
            self.line(ref='https://notgoogle.pt/'),
            self.line(agent='Googlebot'),
            self.line(agent='SeveloraMetricsCheck/1.0'),
            self.line('/_next/static/foo.js', ref='https://www.google.pt/'),
            self.line(status=404),
            self.line(when=self.now - timedelta(days=8)),
        ])
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root)
            (folder / metrics.LOG_NAME).write_text(lines)
            result = metrics.summarize(folder, now=self.now)
            self.assertEqual(result['totals']['page_requests'], 5)
            self.assertEqual(result['totals']['client_route_requests'], 1)
            self.assertEqual(result['totals']['google'], 1)
            self.assertEqual(result['totals']['meta'], 1)
            self.assertEqual(result['totals']['internal'], 1)
            self.assertEqual(result['totals']['other_search'], 1)
            self.assertEqual(result['totals']['other_external'], 1)
            self.assertEqual(result['totals']['bot_requests'], 1)
            self.assertEqual(result['totals']['qa_requests'], 1)
            self.assertIn('affiliate_clicks_and_sales_require_vivelavita_reports', result['caveats'])
            metrics.write_report(result, folder / 'report.json')
            written = (folder / 'report.json').read_text()
            for sensitive in ['192.0.2.45', 'Mozilla', 'private', 'fbclid', 'notgoogle.pt', '/produto/123']:
                self.assertNotIn(sensitive, written)
            self.assertEqual((folder / 'report.json').stat().st_mode & 0o777, 0o600)

    def test_missing_is_not_zero_but_new_empty_log_is_zero(self):
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root)
            with self.assertRaises(ValueError):
                metrics.summarize(folder, now=self.now)
            (folder / metrics.LOG_NAME).touch()
            report = metrics.summarize(folder, now=self.now)
            self.assertEqual(report['totals']['page_requests'], 0)
            self.assertIsNone(report['first_observed'])

    def test_weekly_comparison_and_safe_locale_groups(self):
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root)
            started = (self.now - timedelta(days=20)).isoformat()
            (folder / metrics.LOG_NAME).write_text(''.join([
                self.line(when=self.now - timedelta(days=15)),
                self.line('/pt/categoria/casais', ref='https://www.google.pt/search?q=private'),
                self.line('/es/produto/123', when=self.now - timedelta(days=8)),
                self.line('/fr/inicio', agent='SeveloraMetricsCheck/geo'),
                self.line('/categoria/unknown-private'),
            ]))
            r = metrics.summarize(folder, now=self.now, recording_started=started)
            self.assertEqual(r['schema'], 3)
            self.assertTrue(r['previous_window']['comparable'])
            self.assertEqual(r['previous_window']['totals']['page_requests'], 1)
            self.assertEqual(r['totals']['page_requests'], 2)
            self.assertEqual(r['route_locale_counts']['pt'], 1)
            self.assertEqual(r['category_requests']['casais'], 1)
            self.assertNotIn('unknown-private', json.dumps(r))
            self.assertNotIn('/produto/123', json.dumps(r))
            r = metrics.summarize(folder, now=self.now, recording_started=self.now.isoformat())
            self.assertFalse(r['previous_window']['comparable'])
            self.assertIsNone(r['previous_window']['totals'])

    def test_rotated_gzip_and_symlink_rejection(self):
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root)
            (folder / metrics.LOG_NAME).touch()
            with gzip.open(folder / (metrics.LOG_NAME + '.1.gz'), 'wt') as stream:
                stream.write(self.line(ref='https://www.google.com/'))
            result = metrics.summarize(folder, now=self.now)
            self.assertEqual(result['totals']['google'], 1)
            (folder / (metrics.LOG_NAME + '.2')).symlink_to(folder / metrics.LOG_NAME)
            with self.assertRaises(ValueError):
                metrics.summarize(folder, now=self.now)


if __name__ == '__main__':
    unittest.main()
