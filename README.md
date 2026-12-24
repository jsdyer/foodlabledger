# Food Lab Ledger

[Explore the 2024–25 files](https://coolcode.ca/foodlabledger/) · [Try lettuce](https://coolcode.ca/foodlabledger/#food=Lettuce) · [See processing environments](https://coolcode.ca/foodlabledger/#kind=Environmental)

Look up what Canadian Food Inspection Agency laboratories tested, what they measured and how CFIA assessed each result. Select a food, a processing environment or a sampling plan. Narrow by origin, choose a test, then select an assessment to inspect matching records. Open a row for the method, sample identifiers, unit and source file.

<!-- coolcode:guide -->
Choose pasteurized milk cheese and select E. coli count. The file contains 538 results for that test, including 15 marked unsatisfactory. A sample can produce several results, so those figures cannot establish how often shoppers encounter a problem.
In [Food authenticity](https://coolcode.ca/foodlabledger/authenticity/), select Unsatisfactory to see seven of 70 targeted fish samples. Search a declared name or species and narrow by sampling province. CFIA’s targeted results cannot estimate a national substitution rate.
<!-- /coolcode:guide -->

**Copy link** preserves filters in a URL fragment. **Download matching CSV** includes all matching rows across pages. The export uses English column names and preserves original bilingual values. Spreadsheet-sensitive cells beginning with a formula character get a leading apostrophe. Use the linked CFIA downloads for the unmodified files.

## Food authenticity and species substitution

[Explore the six files](https://coolcode.ca/foodlabledger/authenticity/) · [Look up red snapper](https://coolcode.ca/foodlabledger/authenticity/?food=fish#search=snapper&province=Ontario) · [Maple syrup totals](https://coolcode.ca/foodlabledger/authenticity/?food=maple-syrup)

The [2024–25 CFIA food fraud report](https://inspection.canada.ca/en/about-cfia/science-and-research-cfia/our-research-and-publications/food-fraud-report-2025#a6) covers 640 targeted samples. The six linked CSVs cover fish, meat, juice, honey, olive oil and grated hard cheese. Their 540 individual samples are searchable. Maple syrup (43) and other expensive oils (57) appear as separate report totals only. The original 20,486 microbiology results remain separate. Marketplace surveys and label checks are outside this view.

Every shape represents one sample. The denominator is the number matching the selected food, search and sampling province before an assessment is selected. A species on a label is a declaration. The fish file does not identify replacement species. Sampling location cannot establish where a problem arose. A targeted unsatisfactory result alone cannot establish intent or estimate a population rate. Juice has 152 satisfactory, 12 unsatisfactory and 8 investigative CSV rows. The chart instead gives 151, 12 and 9. Using the CSV, the combined counts reconcile with the overall 550, 82 and 8 in the report.

### Expand or customize the authenticity snapshot

The six source URLs, bilingual field names and file digests are in `web/authenticity/sources.json`. Run `python3 scripts/authenticity.py` to verify and rebuild all six or supply `--from-dir DIRECTORY` with files named after their source keys, such as `fish.csv`. Only the sample assessment is counted. Fields are trimmed, provinces expanded and empty trailing records skipped. The interface uses English fields. CFIA’s original CSVs carry the complete bilingual fields and additional measurements. The download exports filtered rows only. Search stays in the URL fragment, with the public food category in the query string.

For a new edition preserve this capture first. Review header and assessment changes, pin file digests, compare `EXPECTED` with independently tallied sample IDs and update `SNAPSHOT` after checking the result. Check both report summaries in `web/authenticity/model.mjs`, source notes, dates, metadata and tests. Use the build and publication steps below. This is a fixed edition checked December 24, 2026. Contains information under the Open Government Licence – Canada.

## Reading the figures

The [National Microbiological Monitoring Program](https://open.canada.ca/data/en/dataset/8375c1c5-b5dd-48c6-b4c1-7074c56cc3c4) covers targeted sampling at facilities and other locations. This fixed edition covers April 1, 2024 through March 31, 2025. Open Canada lists the six resources as modified on June 12, 2026. CoolCode checked these files on December 17, 2026.

| Input | Published rows | Distinct full rows |
| --- | ---: | ---: |
| Dairy | 2,982 | 2,828 |
| Eggs | 1,173 | 957 |
| Fish and seafood | 4,368 | 2,931 |
| Red meat and poultry | 8,270 | 5,997 |
| Processed fruit and vegetables | 196 | 153 |
| Fresh fruit and vegetables | 3,497 | 2,913 |
| Total | 20,486 | 15,779 |

- Counts use all published rows. The 4,707 exact repeats cannot be reliably identified as separate analyses or accidental duplicates. We retain them and avoid inferring the number of samples. Inspection sample numbers are blank on 4,199 rows.
- There are 18,541 food results and 1,945 environmental results. Meat lacks the Product Type column. The importer inserts a blank at that position and offers the original sampling plans for navigation. It never fills in a guessed product.
- CFIA supplied 19,790 satisfactory, 133 unsatisfactory, 76 investigative and 487 no-decision assessments. Each remains distinct. Test bars show the count for each test as a share of the selected records before filtering by test or assessment. The assessment totals respond to the chosen test. Selecting a verdict then narrows the record list and CSV.
- A value such as `<5 CFU/g` is an upper bound. The original comparison sign and unit stay together. A result of “Not Detected” applies to the examined portion. This edition provides no basis for ranking risk, evaluating an individual package or establishing a recall.
- [Recall Radar](https://coolcode.ca/recallradar/?issuer=CFIA#charts) opens with CFIA selected. [Food Licence](https://coolcode.ca/foodlicence/) searches a separate register. These files do not support matching a lab row to a brand, a licence holder or a recall.

Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada/). The Canadian Food Inspection Agency supplies the data. CoolCode independently prepares and presents these summaries.

## Privacy

The browser reads a static local copy of the release from this site. Filtering, sorting and CSV generation run on the device. Filter selections appear in browser history and shared links. CoolCode’s shared navigation and aggregate page counter load on the public site. No account or API key is required.

## Build and verify

Use Python 3.12 and Node.js 24. The production build uses Python's standard library and never downloads data. The browser test alone requires Playwright and Chromium.

```sh
python3 scripts/ledger.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server --directory dist 8000
```

Open [the local preview](http://localhost:8000/). The browser test also serves the project under its real subpath, checks mobile and desktop layouts, selects product and environmental results, opens a row, pages, exports, checks link restoration and simulates a damaged file. Set `CHROME_BIN` to use an existing compatible Chromium executable.

## Expand or customize

1. Edit `web/config.mjs` for shortcuts, initial test count and page size. To add another food, append `{label:'Salmon', food:'Salmon'}` to `presets`. The first entry opens by default. All valid food, test and origin options come directly from the release. Keep both limits positive integers.
2. Review `web/edition.json` for the six source URLs, resource timestamps, field order, totals, exact byte digests and order-independent content digests. Run `python3 scripts/ledger.py --download` to fetch this exact edition again. Alternatively, save the linked CSVs as `dairy.csv`, `eggs.csv`, `seafood.csv`, `meat.csv`, `processed.csv` and `fresh.csv` in one folder and run `python3 scripts/ledger.py --from-dir /path/to/folder`. Neither path updates the review date.
3. A changed byte digest stops publication, even for a file reordered by the provider. Inspect the headers, row counts and complete row multiset before accepting a replacement. The content digest is SHA-256 of the UTF-8 compact JSON array of sorted full rows after named-column mapping. It preserves repeated rows. Raw and content digests guard against different problems.
4. Treat new editions as separate releases. Keep the earlier edition and manifest available under their own dated path before adding a new one. Review definitions, columns, missing values and sample selection before introducing any year comparison. Update the manifest, the period and reconciliations in `scripts/ledger.py`, the model guards, displayed dates, search metadata, tests and guide in the same review. This edition has no scheduled collector.
5. Run the build and verification commands above, inspect the screenshots in `browser-checks/`, then commit the reviewed source and snapshot. Push the tested branch with `git push origin main` to trigger Pages. Verify the public page and deep links and follow the [CoolCode release checklist](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md) for catalogue, guide and monitoring changes.

The importer checks every column, date, source, dictionary index, digest and total before atomically replacing `web/ledger.json`. The builder validates the staged snapshot again before replacing `dist/`. Each compressed row consists of 19 integer indices referencing the corresponding columns of `values`. Row positions have no meaning across downloads.
