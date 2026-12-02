# The moment this starts

A design revision arrives after someone has already cut and labeled parts. The new list describes what the design now requires. It does not say which labels are physically on the bench, or whether an older part has already been edged or surfaced. A reused part number is not proof that the workpiece is reusable.

In [OpenCutList issue #377](https://github.com/lairdubois/lairdubois-opencutlist-sketchup-extension/issues/377#issuecomment-1013318977), a woodworker describes cutting and labeling parts, changing the model and finding the labels on real pieces no longer correspond to the list. A maintainer explained that the internal identity **at that time** involved the material, component definition, dimensions and flipped state. This was a 2022 discussion, since closed. It is not a claim that the same historical bug exists today.

**Design inference:** make the physical census a separate input. Keep the old and new list, but do not invent eight observations just because a revised CSV requests eight pieces. Record the operator's selection and unresolved exceptions rather than trying to stabilize SketchUp identifiers.

| If the task is… | Use… | Why this desk is different |
|---|---|---|
| Derive a parts list, labels or cutting diagrams from a SketchUp model | [OpenCutList](https://docs.opencutlist.org/features/parts), with its [parts-list/instance export options](https://docs.opencutlist.org/features/parts/export-to-csv) | This desk starts after export. It neither invokes SketchUp nor renumbers its components. |
| Convert a parts list into a sheet layout | [EZNESTING's OpenCutList importer](https://eznesting.com/import/opencutlist) maps cutting size, quantity, material and units into its nesting optimizer; it explicitly lists edge banding and veneers as outside that import | Here the inputs describe parts already cut. A nesting solution does not establish that a particular tagged workpiece can satisfy a revised demand line. |
| Reconcile a physical label against revised demand | Cut Label Crosswalk | Keep quantities, source rows, the observed piece and the reviewer's assignment together. An equal rectangle alone is not a manufacturing approval. |

[OpenCutList's export customization](https://docs.opencutlist.org/features/parts/export-to-csv/customization) supports renamed or hidden columns and computed fields. Raw and final dimensions are not interchangeable. Hidden material groups may not have been exported at all. Verify scope with the designer before treating remaining demand as a purchasing decision. No third-party exporter, optimizer, Ruby formula or SketchUp model is run by this desk.
