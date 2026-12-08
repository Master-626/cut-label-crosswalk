# From a drawing revision to a bench decision

The two exports describe design demand. The stock register describes what someone actually counted. An assignment connects **one observed tag** to **one unit of revised demand**. None of these records edits a SketchUp model, generates a cut, or prints a new label.

## 1. Prepare the two lists

Export **Parts List → CSV**, English headers, UTF-8. Use commas, semicolons or tabs. Quoted fields, doubled quotes, quoted line breaks and a UTF-8 BOM are supported. Do not use the Summary, List of Instances, XLSX or a translated/renamed group-number column. Inspect both exports in OpenCutList before comparing: if any groups were hidden or only a selection was exported, use `scope: "selection"` for the comparison. A piece absent from an incomplete list cannot be declared removed.

| Fields (order does not matter) | How Crosswalk uses them |
|---|---|
| `No.`, `Designation`, `Quantity` | Required headers. Number is a **string** such as `07`; it must identify exactly one group within a list. Quantity is the design count, a positive integer. Equal number or designation can bring a conflicting candidate into view, but never makes it eligible. |
| `Material type`, `Material name` | Only named sheet-good panels are eligible. The accepted type spellings `Sheet Good` and `Sheet Goods` compare equivalently, case-insensitively; original type text remains in the evidence. Material names must match; no catalog lookup, abbreviation expansion or substitution. |
| `Length - raw`, `Width - raw`, `Thickness - raw`; `Length`, `Width`, `Thickness` | Compare ordered (length, width, thickness) triples separately for cutting and finished size. Do not swap axes or fill absent cutting sizes from finished dimensions. |
| `Edge Length 1`, `Edge Length 2`, `Edge Width 1`, `Edge Width 2`; `Frontside`, `Backside` | Compare the treatment at each named position, not just the number of treated edges/faces. A present, empty cell means **no treatment recorded**, not that the physical panel was inspected. A missing column or an unnamed marker such as `X` leaves evidence insufficient. |
| `Grain` or `Grain direction` | One explicit field. Use `length`, `width` or `none` (also understood: `longitudinal`, `transverse`, `ungrained`). A cabinet maker may add this named column to an export copy using a documented material/orientation specification. Do not infer it from shape or silently mark blanks as “none.” Preserve the original exports. |

Declare `unit` as `mm` or `in` for cells without units; both lists must use that convention. Explicit metric and inch tokens are converted to millimeters (e.g. `2.54 cm`, `1"`, `1' 2 1/2"`). A blank, approximate or unsupported dimension is unknown, not zero. The numeric comparison allows roundoff only (0.000001 mm), not shop fit tolerance.

## 2. Count and assign

A stock record looks like `{"tag":"R-01","old":"12","stage":"edged"}`. Each record represents exactly one piece. Number records as observed; do not assign a whole pile to one tag. The only supported stages are `cut` and `edged`. Stage is the operator's observation, **not** an exemption from comparing finish or edge fields. If a difference might be reworked, set that part aside for a separate shop decision.

1. Call `analyze(case)` with an empty assignments array. For each tag it resolves the old group and shows revised candidates with the same core profile or an identity hint. A candidate is eligible only when all required fields are known and the compared attributes agree.
2. In the workbench inspect the source lines and record the physical check. An assignment requires a destination, reviewer and note. For an integration, add `{tag, to, reviewer, note, sourceId}` to the assignments array using the current report's `sourceId`. Numbers are strings. Re-run the audit to see which assignments survived; do not infer acceptance from the request alone.
3. For each unique revised group with valid quantity, `remaining = quantity − allocated`. Count only accepted assignments. If two pieces request the same last slot on the same source, neither wins. Duplicate tags, excess counted pieces from an old group or duplicate claims on one tag also block affected records. Correct the register or release conflicting claims, then run the audit again.

| Tag result | What to do |
|---|---|
| `ready` | One compatible destination has capacity. Check identity at the bench; nothing has been assigned. |
| `ambiguous` | More than one feasible destination. Use evidence the export cannot supply (for example a verified drilling drawing and tag), or leave it unresolved. |
| `blocked` | Read the differences, missing fields, scope or capacity reasons. Re-export missing facts or correct the register. A reviewer cannot override incompatible dimensions in this tool. |
| `unmatched` | No compatible or identity-related row in a list declared complete. This is not an instruction to scrap the piece. |
| `allocated` | The current audit accepted one named choice against available design demand. A physical fit check remains a shop responsibility. |

## 3. Exchange evidence and recover

| Artifact | Contains | Reopen or reproduce |
|---|---|---|
| Case | Source CSV texts, declaration, stock and assignments. The CLI can read separate local source/stock/assignment files instead. | `node cli.mjs audit bench.json` |
| Saved workbench session | Case plus a version marker, source fingerprint and audit fingerprint. | **Shop handoff → Open session**. If fingerprints or assignments do not validate, the active job stays open. |
| JSON packet / CSV handoff | Analyzed physical and demand records with evidence. The CSV distinguishes `tag` from `demand` records. | Use the browser export buttons or `node cli.mjs audit bench.json --format csv --out new-handoff.csv` (JSON remains the CLI default). Share as a review result, not an editable session. Use **Save session** as well if the next shift needs to revise decisions. |
| Standalone HTML | Print-friendly review packet regenerated from a case by the CLI. | `node tools/print-handoff.mjs bench.json new-handoff.html`; open the desired evidence details before printing. |

The engine hashes each input CSV's UTF-8 text with SHA-256. `sourceId` binds those two digests, title, unit, scope and ordered stock records; `auditId` additionally binds the decision list. Changing even source line endings or stock order changes that binding. Saving on a new source requires fresh signoff. Fingerprints detect accidental changes; these files are not digitally signed and possession of a hash does not authenticate a human.

**Recovery at the bench:** save your current session before changing a list or the physical census. If a new CSV is malformed, the previous comparison remains active: fix the draft or choose **Revert draft**. On a valid source/stock change, the UI asks before discarding existing assignments. To undo that change without redoing the old signoffs, reopen the saved, unchanged session. Refreshing or closing the page is not a save operation.

## Implementation boundaries

Both the browser (`src/app.mjs`) and Node CLI (`cli.mjs`) use the same deterministic engine (`src/engine.mjs`) and CSV handoff serializer (`src/handoff.mjs`). CSV keeps its existing columns, UTF-8 BOM, CRLF record separators, quoted fields and leading-apostrophe protection for spreadsheet formula-like values. The UI runs on a loopback-only server; files opened from the workbench are read in the browser. There is no runtime package installation, telemetry or database. The CLI does not post files anywhere. Result files use exclusive creation to avoid replacing inputs. Input file paths are relative to the case JSON; output paths are relative to the working directory. A missing or empty `--out` value is a usage error, and a filename beginning with `--` can be written as `./--name`.

The engine limits each CSV to 4 Mi characters and 12,000 part groups, with a maximum of 4,000 physical records. Comparison/evidence budgets can reject very broad pairs rather than producing a partial result. If you narrow the scope to one assembly, declare it as a selection. This is a rectangular sheet-goods handoff, not a claim about machining, grain continuity, mirror handedness, adhesives, damage or structural use.
