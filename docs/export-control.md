# External CSV check: empty bench versus eight required pieces

This control uses the **public sample CSV published by EZNESTING**, not an official OpenCutList regression fixture, a customer shop's live export, or evidence of actual construction. The input is used on both sides. We deliberately supply **no physical stock observations and no assignments**. If the comparison turned matching file contents into pieces on hand, the test would fail.

| Provenance | Recorded value |
|---|---|
| Publisher | [EZNESTING OpenCutList import guide](https://eznesting.com/import/opencutlist) |
| Original input | [opencutlist-parts-list.csv](https://eznesting.com/samples/opencutlist-parts-list.csv) |
| File fingerprint | 746 bytes; SHA-256 `6b045e66d4c11d2aad3318b475775eb69779c93da1a252f77128105cc72396d6` |
| Shape inspected independently | UTF-8 BOM, semicolon separator, 25 columns, five data rows. Quantities in file order: 2, 1, 2, 2, 1 — **8 required pieces**. |
| Scope | Named material, explicit metric dimensions and raw/final columns. Edge and face columns are present but empty. No grain column, inventory census or assignment is supplied. |

The publisher does not state a separate redistribution license for the sample on the cited import page. The CSV itself is **not** included in this MIT project. Local verification only reads its bytes and compares a hash; it does not execute a third-party tool or redistribute its content.

## Repeat the test

Save the source file with its **original bytes** outside this checkout. Set `CUT_LABEL_EXPORT_CSV` to its path, then run `node --test tests/export-control.test.mjs` from the source checkout. The URL is not immutable: if the publisher changes it, the test will fail rather than crediting new bytes with this result. Without the environment variable the external control is skipped; the project's original fixtures are independent of this file.

Observed on the fingerprinted input above, with the opt-in test enabled:

| Imported groups | Required pieces | Observed physical tags | Allocated | Still required |
|---:|---:|---:|---:|---:|
| 5 | 8 | 0 | 0 | 8 |

The test checks the first source line reference, separate raw and finished triples, missing grain declarations, per-group quantities, conservation of demand and unchanged source bytes after analysis. The case is a format and conservation check. It does **not** verify grain, machining, physical dimensions, or the condition of any real board.
