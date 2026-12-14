# Review 211: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/plazas176.patch` has SHA-256 `183e1c12b899848e61a06698b03da2a1deb50bbe6514d1b671826d9f6e04b694`.

## Reviewers and coverage

Codex review_whole checked the town halls, door heights, copper and masonry assignments, artwork packing and retained regional coverage.

## Reports

### Codex review_whole

**Changes requested. F105 and F106 resolved.** Work 156 round 211, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 40 files and manifest SHA-256 `92cecc4ae81a9e01fa177c3ad1dd8c6859c2ea9934ce59665fc87a75d48ae1d8`. Comparing pre176 with the working files and WebP hashes reproduced patch SHA-256 `183e1c12b899848e61a06698b03da2a1deb50bbe6514d1b671826d9f6e04b694`.

**F107. The domed hall has detached rear trim and screens.** In `scripts/foundry/oasisHall.mjs:58–65,78–82`, a flat rear facade sits behind a tapered octagonal core. In the packed mesh, the core's rear extreme at the teal blocks' height is about z −1.169 at x 0 and recedes to −0.91 near x 0.67. The outer block occupies x 0.8455–0.9425, y 1.335–1.415 and z −1.267 to −1.183, with no supporting geometry. Both window backs sit at z −1.213 around x ±0.523. The loose teal blocks show beyond the right roof in `tmp/captures/oasis176-after.png`. Tie a flat rear wall into the core or fit these details to its facets. Check actual backing behind both outer blocks and screens in the packed mesh.

F105's 1,148 tower triangles and 1,608 dome triangles now use metal. F106's 128 alpine chimney triangles use stone. The gable ridge and balcony preserve wood. Across the 12 changed meshes I found no finish boundary shared across incompatible vertices, dye override or out-of-range index. The five halls stay within 8,868–11,700 triangles. All 12 door seams measure 0.632–0.696 tile against a 0.583-tile worker. The shorter balcony exposes the main door in the game view. The separate first-step correction was excluded.

Supplied logs show 61 focused, 1,716 unit and 74 browser passes, matching local previews and nine scenes matching in both export orders. Static review only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F105 | Copper classified as stone. | Resolved through explicit marks on the roof pieces. | Check both roofs after decoding. |
| F106 | The stack was shaded as wood. | Resolved through per-part marks on all seven stacks. | The timber ridge using the same paint keeps its wood finish. |
| F107 | Floating details at the back of the domed hall. | Confirmed. A flat set of screens is mounted over a curved room. | Provide backing across the full span and verify the assembled surfaces in the next review. |

## Verification

All 1,716 tests and 74 browser checks passed. The model packs and both export orders reproduced. The four paired close runs averaged 60 FPS. Village readings were 59 to 59.2 FPS. A separate ground-to-door survey found excessive rises at the curbs, to be corrected with the rear wall.

## Round outcome

Changes requested for F107.
