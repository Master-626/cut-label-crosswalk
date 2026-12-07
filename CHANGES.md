# Maintenance changes: CLI CSV handoffs and offline checks

## Suggested PR title

Add CLI CSV handoffs and strengthen offline verification

## Suggested one-line repository description

Offline workbench and CLI for reconciling physical cut-piece tags with revised OpenCutList CSVs and exporting reviewable handoffs.

## Apply this change set

Extract the contents of `cut-label-crosswalk-changes.zip` into the root of the existing repository, preserving its directory structure. The archive contains only the 16 changed/new UTF-8 text files listed below, at repository-relative paths with no wrapper directory. It is a maintenance overlay, not a complete checkout.

**Files to delete: none.** Existing media and other unchanged files remain in the checkout. No dependency was added or changed; `package-lock.json` is byte-identical to the supplied source and is omitted from this patch.

## One small feature: CSV handoffs from the CLI

```sh
node cli.mjs audit bench.json --format csv --out shift-handoff.csv
node cli.mjs audit saved-session.json --format csv --out session-handoff.csv --fail-on-findings
```

`--format csv` uses the same serializer as the browser's existing CSV button. It preserves the existing column order, UTF-8 BOM, CRLF record separators, quoted cells, formula-prefix protection, physical-tag rows, demand rows and JSON evidence cells. There is no format-version change. Without `--out`, the chosen format goes to stdout. Existing files cannot be overwritten.

JSON remains the default; `--format json` is explicitly supported. Both formats retain saved-session fingerprint validation and `--fail-on-findings`: unresolved findings return exit 3 after writing the report; invalid input/usage/I/O returns 2. Unknown, missing or repeated format options fail before output is written.

## Demonstrable bugs fixed

### 1. Two supported sheet-good spellings incorrectly blocked a valid assignment

**Failing case:** load `examples/case.json`, change the revised material type from `Sheet Goods` to `Sheet Good`, and assign `R-01` to `42` using the freshly computed `sourceId` and a reviewer/note. Both spellings already pass the parser's material-type validation with no issues. Before this patch, the assignment was nevertheless `blocked`, with `Requested target is not eligible: Material type`.

The new regression was run before the fix and failed with actual `blocked`, expected `allocated`. Comparison now normalizes only the two previously accepted spellings, while retaining case-insensitive matching. Original type values, source CSVs and fingerprint rules remain unchanged. Unsupported types still block allocation.

Tests cover both spelling directions, mixed case, preserved raw evidence, independently computed SHA-256 fingerprints, input immutability and six unsupported material types in either/both source lists.

### 2. A missing output filename swallowed the next CLI option

After creating `bench.json` with `node cli.mjs demo bench.json`, the original command:

```sh
node cli.mjs audit bench.json --out --fail-on-findings
```

created a file literally named `--fail-on-findings` and exited 0. The intended findings flag was never applied. Passing an empty argument (`--out ""`) also exited 0 and silently emitted JSON to stdout; the bundled example produced 19,703 stdout bytes.

The CLI now rejects absent, empty and switch-like `--out` values with exit 2 before reading/writing a report. A literal basename beginning with `--` remains accessible using an explicit path such as `./--handoff.csv`. Existing valid output paths, including paths with spaces, retain exclusive creation semantics.

Regression tests exercise both JSON and CSV, verify empty stdout and no created files for malformed arguments, and confirm normal paths and explicit `./--name` paths still work.

## Every changed/new file

| Repository-relative path | Status | Why |
| --- | --- | --- |
| `.github/workflows/verify.yml` | Changed | Runs the new lint and static-build commands in the existing Ubuntu/Windows Node 22 matrix; preserves package smoke checks, the browser job and all existing Action refs. |
| `README.md` | Changed | Adds a clear quick start, input/result reference, CLI CSV examples, exit-code table, session guidance, accurate verification/build instructions and a short Chinese summary. Preserves all existing link and image targets. |
| `README.zh-CN.md` | Changed | Keeps Chinese CLI, comparison, path and verification instructions consistent with the English README; preserves existing links/images. |
| `CHANGES.md` | New | Records this complete file inventory, feature, reproduced bugs, validation, limitations, deletion list and suggested PR/repository wording. |
| `cli.mjs` | Changed | Adds `--format json|csv` using the shared renderer and fixes missing/empty/switch-like `--out` argument handling. |
| `docs/architecture.md` | Changed | Documents the accepted material-type equivalence, shared CSV renderer, CLI export and input/output path rules. |
| `kit-members.json` | Changed | Includes the shared handoff module in complete offline release kits, retaining all original members. |
| `package.json` | Changed | Adds dependency-free lint/build scripts and routes tests through explicit discovery; dependency declarations remain unchanged. |
| `runtime.json` | Changed | Allows the loopback server to serve the new shared browser module, retaining all existing public files. |
| `src/app.mjs` | Changed | Reuses the shared CSV renderer, retaining the original download filename, contents and UI feedback. |
| `src/engine.mjs` | Changed | Equates the two already-valid sheet-good type spellings during comparison without changing evidence or validation. |
| `src/handoff.mjs` | New | Extracts the existing browser CSV serialization into one dependency-free function shared by browser and CLI. |
| `tests/cli-csv.test.mjs` | New | Adds six real-process integration tests for output compatibility, file handling, exit statuses, relative sources, sessions, invalid options and fully allocated cases. |
| `tests/engine.test.mjs` | Changed | Adds two material-type regression tests, including negative controls and evidence/fingerprint checks. |
| `tests/handoff.test.mjs` | New | Adds three CSV tests with an independent reader for schema, evidence, Unicode, escaping, formulas, empty racks and unknown quantities. |
| `tools/check.mjs` | New | Provides standard-library lint, explicit portable test discovery with a zero-test failure, and a validated static build to `dist/web/`. |

## Validation

Executed locally on Linux using **Node.js 22.18.0**:

| Check | Result |
| --- | --- |
| `npm run lint` | Passed. Checks JavaScript syntax, JSON, UTF-8 text, whitespace, merge markers and the runtime file manifest. |
| `npm test` | Passed: **27 passed, 0 failed, 1 skipped; 28 total**. There are 11 added tests. |
| `npm run build` | Passed: 7 files, including the shared module and license, copied to `dist/web/`. |
| Existing CSV compatibility | Executed the original browser exporter from the untouched source and compared its bundled-example output to the new renderer: byte-identical, 11,829 UTF-8 bytes. |
| Check failure propagation | Isolated checks confirmed nonzero exits for zero tests, a failing test, invalid JS, missing build input and an unknown command. Missing build input preserved the previous output. Test/root paths containing spaces worked. |
| Patch integrity | Only changed/new text files are included. No deletions, binary changes, dependency changes or lockfile changes. Both READMEs retain all original link/image targets. |

The single skipped test is the pre-existing, opt-in third-party CSV control in `tests/export-control.test.mjs`. It requires `CUT_LABEL_EXPORT_CSV` and the exact external fixture described in `docs/export-control.md`; all bundled regression tests run offline without it.

**Windows:** the tests use `fileURLToPath`, `path`, temporary directories and `process.execPath` with argument arrays, without shell-dependent commands. The existing Windows Node 22 CI matrix is retained and now runs lint/test/build. Windows itself was not available for local execution. The former literal test glob also works on the tested Node 22 version; explicit discovery is a tooling improvement with a zero-test gate, not a claimed reproduction of a Windows bug.

**Browser suite:** attempted with a preinstalled Playwright/Chromium, but Chromium could not start because this execution environment denies a required socket operation (`Operation not permitted`). No browser-test pass is claimed. The existing browser test and its strict CI job are unchanged; CI continues installing the repository's locked Playwright version.

**Complete release packaging:** `python tools/package_smoke.py` cannot complete from the supplied media-stripped source: it stops at missing `docs/media/cover.png`; `docs/media/workbench.png` is also absent. Both original required members and the strict packaging gate are preserved. No placeholder images, skipped checks or silent success were introduced. The Node static build uses the browser runtime files and passes independently.

## Compatibility and scope

The case/session/report schemas, versions, source-binding rules, default JSON output, browser CSV schema, manual allocation policy and exclusive output creation are retained. The material comparison correction affects only the already-supported spelling pair. The release kit includes the new runtime module. No binary/media files, generated build output, dependency folders or unrelated repository files are part of this change set.
