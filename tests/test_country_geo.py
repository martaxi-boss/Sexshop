import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('geo', Path(__file__).parents[1] / 'scripts/compile-country-geo.py')
geo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(geo)


class GeoTests(unittest.TestCase):
    def test_exact_countries_and_ipv6(self):
        rows = [
            ['1.0.0.0','1.0.0.255','PT'],
            ['1.0.1.0','1.0.1.255','ES'],
            ['1.0.2.0','1.0.2.255','FR'],
            ['1.0.3.0','1.0.3.255','DE'],
            ['1.0.4.0','1.0.4.255','GB'],
            ['2001:db8::','2001:db8::ffff','PT'],
        ]
        lines, counts = geo.compile_ranges(rows)
        self.assertIn('1.0.0.0/24 PT;\n', lines)
        self.assertIn('2001:db8::/112 PT;\n', lines)
        self.assertNotIn('GB', ''.join(lines))
        self.assertEqual(set(counts), geo.COUNTRIES)
        with self.assertRaises(ValueError):
            geo.compile_ranges(rows[:-1])
        with self.assertRaises(ValueError):
            geo.compile_ranges(rows + [rows[-1]])

    def test_bad_values(self):
        for row in [['not-an-ip','1.0.0.1','PT'], ['1.0.0.1','1.0.0.0','PT'], ['1.0.0.0','::1','PT'], ['1.0.0.0','1.0.0.1','PT;']]:
            with self.assertRaises(ValueError):
                geo.compile_ranges([row])


if __name__ == '__main__':
    unittest.main()
