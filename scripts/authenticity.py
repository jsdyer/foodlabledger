"""Pin and normalize CFIA's six 2024–25 food authenticity CSVs."""
import argparse
import csv
import hashlib
import io
import json
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1] / "web" / "authenticity"
EXPECTED = {"fish": (63, 7, 0), "meat": (89, 6, 0), "juice": (152, 12, 8),
            "honey": (66, 15, 0), "olive-oil": (57, 28, 0), "cheese": (31, 6, 0)}
PROVINCES = {"B.C.": "British Columbia", "Alta.": "Alberta", "Sask.": "Saskatchewan",
             "Man.": "Manitoba", "Ont.": "Ontario", "Que.": "Quebec", "N.B.": "New Brunswick",
             "N.S.": "Nova Scotia", "N.L.": "Newfoundland and Labrador",
             "P.E.I.": "Prince Edward Island", "PEI": "Prince Edward Island"}


def parse(key, source, raw):
    rows = csv.reader(io.StringIO(raw.decode('utf-8-sig'), newline=''), strict=True)
    if next(rows, None) != source['headers']:
        raise ValueError(f"{key}: changed CSV headers")
    results = []
    for row in rows:
        if not any(row):
            continue
        if len(row) != len(source['headers']):
            raise ValueError(f"{key}: incomplete row")
        cells = [v.strip() for v in row]
        oil = key == 'olive-oil'
        province = cells[1 if oil else 2].split('/')[0]
        if province not in PROVINCES:
            raise ValueError(f"{key}: unrecognized province")
        results.append(dict(id=cells[0], province=PROVINCES[province],
                            product=cells[4 if oil else 5], origin=cells[2 if oil else 3],
                            trade='' if oil else cells[1].split(' - ')[0],
                            species=cells[7] if key in ('fish', 'meat') else '',
                            note=cells[8] if key == 'juice' else '',
                            status=cells[7] if key == 'juice' else cells[-1]))
    if hashlib.sha256(raw).hexdigest() != source['sha256']:
        raise ValueError(f"{key}: CSV differs from the reviewed capture")
    return results


def checked(samples):
    if samples.keys() != EXPECTED.keys():
        raise ValueError('Incomplete file set')
    for key, rows in samples.items():
        counts = Counter(r['status'] for r in rows)
        if len(rows) != sum(EXPECTED[key]) or tuple(counts[k] for k in ['S', 'U-I', 'INV']) != EXPECTED[key]:
            raise ValueError(f"{key}: assessment counts changed")
        if len(set(row['id'] for row in rows)) != len(rows) or any(
                not r['id'] or not r['product'] or r['province'] not in PROVINCES.values() for r in rows):
            raise ValueError(f"{key}: missing or duplicate records")
    return samples


def verify(folder):
    raw = (folder / 'samples.json').read_bytes()
    if hashlib.sha256(raw).hexdigest() != SNAPSHOT:
        raise ValueError("Unexpected authenticity snapshot")
    checked(json.loads(raw))
    manifest = json.loads((folder / 'sources.json').read_bytes())
    if manifest.keys() != EXPECTED.keys() or any(
            not item['url'].startswith('https://open.canada.ca/data/dataset/') or
            not item['url'].endswith('.csv') for item in manifest.values()):
        raise ValueError('Review authenticity source links')
    return manifest


SNAPSHOT = '1b6f0fefa9b97e28f3b4579b653580fc8de4df1b0c120e2aad678df57596f914'


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--from-dir', type=Path, help='Read saved CSVs named after the source keys')
    flags = cli.parse_args()
    samples = {}
    for key, item in json.loads((ROOT / 'sources.json').read_bytes()).items():
        if flags.from_dir:
            raw = (flags.from_dir / (key + '.csv')).read_bytes()
        else:
            with urlopen(item['url'], timeout=60) as response:
                raw = response.read()
        samples[key] = parse(key, item, raw)
    contents = json.dumps(checked(samples), ensure_ascii=False, indent=2) + '\n'
    print('Snapshot SHA-256', hashlib.sha256(contents.encode()).hexdigest())
    (ROOT / 'samples.json').write_bytes(contents.encode())
