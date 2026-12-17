import csv
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from ledger import WEB, check_file, parse, rebuild, validate


class LedgerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((WEB/'edition.json').read_bytes())
        cls.obj = json.loads((WEB/'ledger.json').read_bytes())
        cls.fields = cls.manifest['fields']
        cls.dairy = cls.manifest['sources'][0]
        cls.meat = cls.manifest['sources'][3]
        cls.rows = [[cls.obj['values'][i][n] for i,n in enumerate(row)]
                    for row in cls.obj['rows'][:cls.dairy['rowCount']]]

    def test_reconciles_full_snapshot_including_repetitions(self):
        validate(self.obj, self.manifest)
        self.assertEqual(sum(s['distinctRows'] for s in self.manifest['sources']), 15779)
        check_file(list(reversed(self.rows)), self.dairy)

    def test_changed_value_and_equal_count_substitution_fail(self):
        changed = [row[:] for row in self.rows]
        changed[0][16] = '0'
        with self.assertRaises(ValueError):
            check_file(changed, self.dairy)
        with self.assertRaises(ValueError):
            check_file(self.rows[1:]+[self.rows[-1]], self.dairy)
        with self.assertRaises(ValueError):
            check_file(self.rows[:-1], self.dairy)

    def test_invalid_dictionary_index(self):
        rows = [[-1] + self.obj['rows'][0][1:]] + self.obj['rows'][1:]
        with self.assertRaisesRegex(ValueError, 'index'):
            validate(dict(self.obj, rows=rows), self.manifest)

    @staticmethod
    def csv_bytes(headers, row):
        stream = io.StringIO(newline='')
        csv.writer(stream).writerows([headers,row])
        return stream.getvalue().encode('utf-8-sig')

    def test_named_columns_even_if_reordered_and_meat_omission(self):
        source = self.rows[0][:]
        source[5] = 'A, B\n"C" // FR'
        content = self.csv_bytes(self.fields[::-1],source[::-1])
        self.assertEqual(parse(content,self.dairy,self.fields),[source])
        headers = self.fields[:12]+self.fields[13:]
        data = self.csv_bytes(headers,source[:12]+source[13:])
        source[12] = ''
        self.assertEqual(parse(data,self.meat,self.fields),[source])
        with self.assertRaises(ValueError):
            parse(data,self.dairy,self.fields)
        with self.assertRaises(ValueError):
            parse(self.csv_bytes(self.fields,source[:-1]), self.dairy, self.fields)
        with self.assertRaises(ValueError):
            parse(self.csv_bytes(self.fields[:-1]+[self.fields[0]], source),self.dairy,self.fields)

    def test_bad_download_cannot_replace_accepted_edition(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root/'edition.json').write_bytes((WEB/'edition.json').read_bytes())
            (root/'ledger.json').write_bytes(b'previous')
            (root/'dairy.csv').write_bytes(b'<html>access denied</html>')
            with self.assertRaisesRegex(ValueError, 'download changed'):
                rebuild(root,root)
            self.assertEqual((root/'ledger.json').read_bytes(), b'previous')
