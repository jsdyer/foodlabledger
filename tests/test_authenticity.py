import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import authenticity as source


class Snapshot(unittest.TestCase):
    def test_checked_release(self):
        manifest = source.verify(source.ROOT)
        self.assertEqual(manifest.keys(), source.EXPECTED.keys())
        for item in manifest.values():
            self.assertTrue(item['url'].startswith('https://open.canada.ca/data/dataset/'))

    def test_corrupt_records_fail(self):
        for replace in [lambda x: x.pop(), lambda x: x.__setitem__(1, x[0]),
                        lambda x: x[0].update(status='unknown')]:
            samples = json.loads((source.ROOT/'samples.json').read_bytes())
            replace(samples['fish'])
            with self.assertRaises(ValueError):
                source.checked(samples)

    def test_download_shape(self):
        manifest = source.verify(source.ROOT)
        with self.assertRaisesRegex(ValueError, 'headers'):
            source.parse('fish', manifest['fish'], b"surprise,new,column")
