# Review 102: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/paint77.patch` has SHA-256 `6ea93d1ea1ec2aa01a6188f5522f19647c8c35c9a1603cd24a8f8d7d03b0ec5d`.

## Reviewers and coverage

Codex review_whole inspected ownership changes, rendering, lazy requests and the generator.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 102, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 18 targets in manifest SHA-256 `41a42f3314486a3f925c727199772a82815e001041eeb630174e3eef729e7af4`. Comparing against pre77 including the eight new layer hashes reproduced patch SHA-256 `6ea93d1ea1ec2aa01a6188f5522f19647c8c35c9a1603cd24a8f8d7d03b0ec5d`.

**F83. A conversion can repaint a whole group or leave the converted member in its former colour.** Select two player 1 soldiers and let a player 2 monk convert one while both remain visible. The conversion changes the owner in place (`monkTaskAppliers.ts:325–327`), leaving both references current (`selectionInputOps.ts:413–432`). Only the first member supplies the owner (`selectionStateOps.ts:152–160,254`). `selectionPanel.ts:223` and `hudAtelier.css:219,227–233` apply it to every portrait. Converting the leader paints both red. Converting the second leaves both blue. Apply the visible member's own paint at each portrait and invalidate it when that owner changes. Test both positions with unchanged IDs, including removal of the foreign colour when that member leaves the projection.

All eight hashes match the earlier bake. The single-owner examples, request log, base-sheet fallback and grid checks look sound. The supplied logs show 691 unit and 51 browser passes. Static review only. I ran no tests or exports.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F83 | Converting one of several units can repaint other members or leave the converted one in its old uniform. | Accepted. | Update each visible member separately using the active projection. |

## Verification

Every layer matched on repeat and the base atlas remained identical. All eight seats were selected in a real replay. 691 focused unit and architecture checks and 51 browser tests passed. The initial cases did not include in-place ownership changes within one group.

## Round outcome

Changes requested. Recheck F83.
