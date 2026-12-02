# Cut Label Crosswalk

[![Cut Label Crosswalk — the shop tag rack](docs/media/cover.png)](https://master-626.github.io/cut-label-crosswalk/)

[![Verify](https://github.com/Master-626/cut-label-crosswalk/actions/workflows/verify.yml/badge.svg)](https://github.com/Master-626/cut-label-crosswalk/actions/workflows/verify.yml) · [中文说明](README.zh-CN.md) · [Recorded walkthrough](https://master-626.github.io/cut-label-crosswalk/) · [Download the offline kit](https://github.com/Master-626/cut-label-crosswalk/releases/tag/v1.0.0)

**The cabinet drawing changed after the boards were cut. Which old shop tags still have a place on the revised list?** Crosswalk compares two OpenCutList parts-list CSVs with your count of actual tagged pieces. It shows candidate destinations, keeps conflicting evidence visible and subtracts a piece from revised demand only after a valid human assignment.

## Walk the rack

Unzip the release kit and run `node cli.mjs serve` with **Node.js 22+**. Open the printed local address. No npm install or SketchUp session is needed. Use `--port 0` to select a free port.

1. **Tag rack** opens an original shop exercise. Select a physical tag to inspect its old list row and possible destinations. Compare raw and finished dimensions, material, edge/face details and grain, not just part numbers. A single candidate still needs a person to choose it.
2. For your own job, save the example if you edited it, then choose **Lists & stock → New job**. Import the old and revised UTF-8 Parts List CSVs into the fresh draft and declare their units and scope. Compare the lists before adding a unique observed tag for each physical piece, with its old part number and the stage actually observed. Leave the rack empty until someone has counted it.
3. Assign a tag to a compatible revised item only after checking its identity on the bench. **Revised demand** shows what the accepted assignments actually cover. Open slots are not a purchase order.
4. **Shop handoff** exports JSON or CSV evidence. Save a session before closing to retain the lists, observations and named decisions. A session may contain private shop or customer data; keep it local.

**Try it on the Alder Lane reading cabinet.** In the untouched example, rack tickets `R-01` and `R-02` each fit two documented shelf profiles, revised numbers `42` and `43`. For practice, choose `R-01 → 42`, enter a reviewer and a note stating that this is an exercise, then record the assignment. Number `42` has no open slots and `43` still needs one. Release the assignment and that capacity returns. Next, compare `R-04`: two named edge positions disagree. The unchanged old number on `R-05` is no shortcut either; its revised length is different. [Inspect the full-size workstation](docs/media/workbench.png).

## Bring a case to a shift handoff

```sh
node cli.mjs demo bench.json
node cli.mjs audit bench.json --out bench-evidence.json
node tools/print-handoff.mjs bench.json shift-copy.html
```

Open the standalone HTML to inspect or print the tag and demand records. It recomputes the comparison from the case; **it does not print replacement labels**. New output paths are required. To supply source files directly, use this case shape:

```json
{"title":"Cabinet revision","baselineFile":"old-list.csv","candidateFile":"new-list.csv","unit":"mm","scope":"complete","stockFile":"counted-tags.json","assignmentsFile":"reviewed-assignments.json"}
```

Paths are relative to the case JSON. A fresh count or decision list may be `[]`; this does not manufacture an allocation. For automation, `node cli.mjs audit bench.json --fail-on-findings` exits 3 for unresolved tags, remaining demand or demand issues. Exit 2 signals invalid input/usage/I/O. Otherwise exit 0 means the report ran, not that a cabinet is ready to assemble.

[Format, stages and matching rules](docs/architecture.md) · [Why existing shop labels matter](docs/research.md) · [Independent CSV import control](docs/export-control.md)

This workbench is not a nester, SketchUp editor, stock purchaser, tolerance calculator or substitute for checking the actual part. A matching rectangle does not establish hole patterns, handedness, condition or load suitability.

## Reproduce

From the **source checkout**: `npm test` (Node 22), `python tools/package_smoke.py`, then `python tools/package.py` (Python 3.10+ for packaging). The smoke check builds two identical ZIPs and audits the example from one extracted kit. Verify downloaded bytes with the release's `SHA256SUMS.txt`. For browser tests, install development-only packages with `npm ci --ignore-scripts`, then run `npm run test:browser` with Chrome available; override `CHROME_PATH` if needed.

[MIT license](LICENSE). Independent, AI-assisted project; not affiliated with OpenCutList or EZNESTING.

**From bench to print:** pass the JSON from **Save session** directly to the audit or printable handoff command. The CLI recomputes both fingerprints before writing; the evidence-only export is not a resumable job.
