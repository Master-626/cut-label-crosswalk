# Cut Label Crosswalk

[![Cut Label Crosswalk — the shop tag rack](docs/media/cover.png)](https://master-626.github.io/cut-label-crosswalk/)

[![Verify](https://github.com/Master-626/cut-label-crosswalk/actions/workflows/verify.yml/badge.svg)](https://github.com/Master-626/cut-label-crosswalk/actions/workflows/verify.yml) · [中文说明](README.zh-CN.md) · [Recorded walkthrough](https://master-626.github.io/cut-label-crosswalk/) · [Download the offline kit](https://github.com/Master-626/cut-label-crosswalk/releases/tag/v1.0.0)

**The cabinet drawing changed after the boards were cut. Which old shop tags still have a place on the revised list?** Cut Label Crosswalk compares two OpenCutList Parts List CSVs with your count of actual tagged pieces. It shows compatible destinations and conflicting evidence, then subtracts a piece from revised demand only after a valid human assignment.

- Keep design quantities separate from the physical pieces someone has counted.
- Compare raw and finished dimensions, material, four edge positions, two faces and declared grain.
- Hold duplicate tags, incompatible or stale decisions, missing evidence and overcommitted demand for review.
- Carry the comparison to another shift as JSON, CSV or a printable HTML packet; save a session to resume work.

The browser app, CLI and core checks run offline with **Node.js 22+**, without installing npm packages. There are no runtime dependencies, accounts or external API calls. Browser automation has a separate development dependency.

## Quick start

From a source checkout or an extracted release kit:

```sh
node cli.mjs serve --port 0
```

Open the local address printed in the terminal. The server listens on `127.0.0.1`; `--port 0` selects a free port. Omit the option to use port 8798. No SketchUp session is needed to review exported lists.

## Walk the rack

1. **Tag rack** opens an original shop exercise. Select a physical tag to inspect its old list row and possible destinations. Compare raw and finished dimensions, material, edge/face details and grain, not just part numbers. A single candidate still needs a person to choose it.
2. For your own job, save the example if you edited it, then choose **Lists & stock → New job**. Import the old and revised UTF-8 Parts List CSVs into the fresh draft and declare their units and scope. Compare the lists before adding a unique observed tag for each physical piece, with its old part number and the stage actually observed. Leave the rack empty until someone has counted it.
3. Assign a tag to a compatible revised item only after checking its identity on the bench. **Revised demand** shows what the accepted assignments actually cover. Open slots are not a purchase order.
4. **Shop handoff** exports JSON or CSV evidence. Save a session before closing to retain the lists, observations and named decisions. A session may contain private shop or customer data; keep it local.

**Try it on the Alder Lane reading cabinet.** In the untouched example, rack tickets `R-01` and `R-02` each fit two documented shelf profiles, revised numbers `42` and `43`. For practice, choose `R-01 → 42`, enter a reviewer and a note stating that this is an exercise, then record the assignment. Number `42` has no open slots and `43` still needs one. Release the assignment and that capacity returns. Next, compare `R-04`: two named edge positions disagree. The unchanged old number on `R-05` is no shortcut either; its revised length is different. [Inspect the full-size workstation](docs/media/workbench.png).

## Inputs and review rules

Use English OpenCutList **Parts List** CSV exports, not Summary or List of Instances exports. Semicolon, comma and tab delimiters, quoted multiline cells and a UTF-8 BOM are supported. Declare `unit` as `mm` or `in` for cells without explicit units and `scope` as `complete` or `selection`. Missing evidence remains unresolved; an incomplete selection cannot establish that a part was removed.

Each stock record describes **one** observed piece:

```json
{"tag":"R-01","old":"12","stage":"edged"}
```

Use `cut` or `edged` for the observed stage. Part numbers and tags are strings, including leading zeroes. A stage does not waive dimension or finish checks. Both already-supported material-type spellings, `Sheet Good` and `Sheet Goods`, are compared equivalently, while the original CSV text remains in the evidence and fingerprints.

| Result | Meaning |
| --- | --- |
| `ready` | One compatible destination has capacity; no assignment has been made. |
| `ambiguous` | Several destinations have capacity; a person must resolve identity. |
| `blocked` | Evidence, identity, capacity or an assignment needs correction. |
| `unmatched` | No related destination in a declared complete list; this is not a scrap instruction. |
| `allocated` | One reviewed assignment was accepted against current demand. |

## CLI handoffs

```sh
node cli.mjs demo bench.json
node cli.mjs audit bench.json --out bench-evidence.json
node cli.mjs audit bench.json --format csv --out bench-handoff.csv
node tools/print-handoff.mjs bench.json shift-copy.html
```

`audit` writes JSON to stdout by default. `--format json` is explicit equivalent behavior; **`--format csv` exports the same handoff as the browser's CSV button**. Omit `--out` to write the selected format to stdout. Use `--out` for a CSV file to preserve its exact UTF-8 bytes without shell redirection conversions. Output files are created exclusively: an existing file is never overwritten. For a basename beginning with `--`, supply a path such as `./--handoff.csv` so it cannot be mistaken for an option.

CSV uses a UTF-8 BOM, comma separators, CRLF record separators and quoted cells. It includes both `tag` and `demand` records, in that order, with these unchanged columns:

```text
record,physical_tag,old_part,stage,status,new_part,reviewer,note,quantity,allocated,open,evidence_json,source_id,audit_id
```

Evidence cells contain JSON. Spreadsheet formula-like values receive a leading apostrophe; use JSON or a saved session when exact original text is needed. The format retains unresolved tags and remaining demand.

Open the standalone HTML to inspect or print the tag and demand records. It recomputes the comparison from the case; **it does not print replacement labels**. New output paths are required. To supply source files directly, use this case shape:

```json
{
  "title": "Cabinet revision",
  "baselineFile": "old-list.csv",
  "candidateFile": "new-list.csv",
  "unit": "mm",
  "scope": "complete",
  "stockFile": "counted-tags.json",
  "assignmentsFile": "reviewed-assignments.json"
}
```

Input paths are relative to the case JSON; `--out` is relative to the current working directory. Use either an inline field (`baseline`, `candidate`, `stock`, `assignments`) or its `File` counterpart, never both. `stock` and `assignments` files contain JSON arrays. An empty array `[]` records no observations or decisions; it does not manufacture an allocation.

### Exit status

```sh
node cli.mjs audit bench.json --format csv --out bench-review.csv --fail-on-findings
```

| Exit | Meaning |
| --- | --- |
| `0` | The command succeeded. Without `--fail-on-findings`, unresolved findings can still be present. |
| `2` | Invalid input, invalid/missing arguments, stale saved-session fingerprints or an I/O error. |
| `3` | With `--fail-on-findings`, at least one tag is not allocated, demand remains, or demand has issues. The requested report is still written. |

Exit 0 means the report ran; it does not establish that a cabinet is ready to assemble. Run `node cli.mjs --help` for command syntax.

## Save sessions separately from evidence

The JSON from **Save session** can be reopened in the workbench or passed directly to either `audit` format or the printable handoff command. The CLI recomputes both fingerprints before writing. Changing source text, stock, scope or decisions invalidates the corresponding saved fingerprint.

A JSON packet or CSV handoff is an evidence report, not a resumable job. Save the session as well when the next shift needs to edit decisions. Fingerprints detect accidental changes; they do not authenticate a reviewer.

[Format, stages and matching rules](docs/architecture.md) · [Why existing shop labels matter](docs/research.md) · [Independent CSV import control](docs/export-control.md)

This workbench is not a nester, SketchUp editor, stock purchaser, tolerance calculator or substitute for checking the actual part. A matching rectangle does not establish hole patterns, handedness, condition or load suitability.

## Development and verification

From the **source checkout**, these commands require only Node.js 22+ and npm; they do not download dependencies:

```sh
npm run lint
npm test
npm run build
```

Lint checks JavaScript syntax, JSON, UTF-8 text, whitespace, merge markers and the runtime file manifest. Tests use `node:test`, with explicit file discovery and a failure if no tests are found. Temporary paths and child processes work without shell-specific syntax. The existing optional third-party CSV control is skipped unless `CUT_LABEL_EXPORT_CSV` points to the verified fixture described in [the import-control guide](docs/export-control.md); all bundled regression tests run offline.

The build copies the declared browser files and license to `dist/web/`. Serve that directory over HTTP for a static deployment. It does not create the downloadable release kit.

For release packaging, use Python 3.10+ from the full checkout:

```sh
python tools/package_smoke.py
python tools/package.py
```

The smoke check builds two byte-identical ZIPs and audits the example from an extracted kit. Release packaging requires every file in `kit-members.json`, including `docs/media/cover.png` and `docs/media/workbench.png`. A source archive with media stripped can run lint, tests and the static build, but cannot pass that complete-kit check. Verify downloaded release bytes with `SHA256SUMS.txt`.

For the separate browser suite, install the locked development packages and provide Chrome:

```sh
npm ci --ignore-scripts
npm run test:browser
```

Set `CHROME_PATH` when Chrome is not at its usual location. CI runs lint, unit tests, the static build and the strict release-package smoke check on Ubuntu and Windows with Node 22, plus the existing browser suite on Ubuntu.

## 中文简介

Cut Label Crosswalk 用于柜体改版后的实物标签核对：比较旧、新 OpenCutList CSV 与现场逐件清点记录，保留尺寸、材料、封边、木纹及数量冲突，只有有效的人工确认才占用新版需求。Node.js 22+ 可离线运行，无需安装运行时依赖。

运行 `node cli.mjs serve --port 0` 打开工作台。命令行新增 `audit bench.json --format csv --out handoff.csv`，与网页导出的 CSV 格式一致；默认仍输出 JSON。输出文件不覆盖已有文件。需要继续编辑时保存会话，交班证据不能代替会话。完整中文操作说明见 [README.zh-CN.md](README.zh-CN.md)。

[MIT license](LICENSE). Independent, AI-assisted project; not affiliated with OpenCutList or EZNESTING.
