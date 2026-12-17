"""Rebuild one reviewed CFIA edition. All six inputs must agree with the manifest."""
import argparse
from collections import Counter
import csv
from datetime import date
from hashlib import sha256
import io
import json
from pathlib import Path
import tempfile
from urllib.request import urlopen

WEB = Path(__file__).resolve().parents[1] / 'web'
FILES = ['dairy', 'eggs', 'seafood', 'meat', 'processed', 'fresh']
ASSESSMENTS = {'Satisfactory': 19790, 'Unsatisfactory': 133, 'Investigative': 76, 'No Decision': 487}
KINDS = {'Product': 18541, 'Environmental': 1945}


def require(test, message):
    if not test:
        raise ValueError(message)


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode()


def en(value):
    return value.partition('//')[0].strip()


def parse(data, source, fields):
    """Use header names. CFIA omits Product Type in the meat file."""
    reader = csv.reader(io.StringIO(data.decode('utf-8-sig'), newline=''), strict=True)
    headers = [en(x) for x in next(reader, [])]
    expected = [f for f in fields if f != 'Product Type' or source['id'] != 'meat']
    require(sorted(headers) == sorted(expected), f"Unexpected columns in {source['id']}")
    rows = []
    for raw in reader:
        require(len(raw) == len(headers), f"{source['id']} line {reader.line_num} has wrong width")
        values = dict(zip(headers, raw))
        rows.append([values.get(k, '') for k in fields])
    return rows


def check_file(rows, source):
    key = source['id']
    require(len(rows) == source['rowCount'], f'{key} row count changed')
    require(len(set(map(tuple, rows))) == source['distinctRows'], f'{key} repeated rows changed')
    for row in rows:
        require(row[0] == source['commodity'], f'{key} has a different commodity')
        require(all(en(x) for i, x in enumerate(row) if i != 8 and (i != 12 or key != 'meat')),
                f'{key} missing required field')
        require(bool(row[12]) == (key != 'meat'), f'{key} unexpected product type')
        require(date(2024, 4, 1) <= date.fromisoformat(row[9]) <= date(2025, 3, 31),
                f'{key} outside the sampling period')
    # Sorting complete tuples retains multiplicity. Equal totals cannot hide swapped
    # lab results, missing records replaced by repeats, or changed limit signs.
    require(sha256(encode(sorted(rows))).hexdigest() == source['contentSha256'],
            f'{key} contents changed, review this revision before publishing')


def validate(obj, manifest):
    require(all(obj.get(k) == v for k, v in manifest.items()), 'Unexpected edition metadata')
    require([s['id'] for s in obj['sources']] == FILES, 'Need all six CFIA files')
    require(len(obj['rows']) == obj['rowCount'] == 20486, 'Unexpected total')
    require(len(obj['fields']) == len(obj['values']) == 19, 'Bad schema')
    for column in obj['values']:
        require(all(isinstance(s, str) for s in column) and column == sorted(set(column)),
                'Invalid dictionary')
    raw, seen = [], [set() for _ in obj['values']]
    for row in obj['rows']:
        require(len(row) == 19 and all(type(n) is int and 0 <= n < len(obj['values'][i])
                                        for i, n in enumerate(row)), 'Invalid dictionary index')
        raw.append([obj['values'][i][n] for i, n in enumerate(row)])
        for i, n in enumerate(row):
            seen[i].add(n)
    require(all(len(s) == len(c) for s, c in zip(seen, obj['values'])), 'Unused dictionary values')
    offset = 0
    for source in obj['sources']:
        end = offset + source['rowCount']
        check_file(raw[offset:end], source)
        offset = end
    require(offset == len(raw), 'Unaccounted rows')
    require(Counter(en(row[4]) for row in raw) == KINDS, 'Sample kinds changed')
    require(Counter(en(row[18]) for row in raw) == ASSESSMENTS, 'Assessment counts changed')
    require(sum(not row[8] for row in raw) == 4199, 'Missing inspection IDs changed')


def check_snapshot(web=WEB):
    validate(json.loads((web/'ledger.json').read_bytes()), json.loads((web/'edition.json').read_bytes()))


def rebuild(folder=None, web=WEB):
    manifest = json.loads((web/'edition.json').read_bytes())
    raw = []
    for source in manifest['sources']:
        if folder:
            data = (folder / (source['id'] + '.csv')).read_bytes()
        else:
            require(source['url'].startswith('https://open.canada.ca/data/dataset/'), 'Unexpected host')
            with urlopen(source['url'], timeout=60) as response:
                data = response.read(32 * 1024 * 1024)
        require(sha256(data).hexdigest() == source['sha256'],
                f"{source['id']} download changed, review source bytes before rebuilding")
        rows = parse(data, source, manifest['fields'])
        check_file(rows, source)
        raw.extend(sorted(rows))
    columns = [sorted(set(c)) for c in zip(*raw)]
    indices = [{s: i for i, s in enumerate(c)} for c in columns]
    packed = [[bucket[x] for x, bucket in zip(row, indices)] for row in raw]
    with tempfile.TemporaryDirectory(dir=web) as tmp:
        staged = Path(tmp) / 'ledger.json'
        staged.write_bytes(encode(dict(manifest, values=columns, rows=packed)) + b'\n')
        validate(json.loads(staged.read_bytes()), manifest)
        staged.replace(web / 'ledger.json')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    options = cli.add_mutually_exclusive_group()
    options.add_argument('--from-dir', type=Path, help='Folder with dairy.csv, eggs.csv, etc.')
    options.add_argument('--download', action='store_true', help='Fetch pinned Open Canada files')
    args = cli.parse_args()
    if args.from_dir or args.download:
        rebuild(args.from_dir)
    check_snapshot()
    print('Verified all 20,486 CFIA rows across six files.')
