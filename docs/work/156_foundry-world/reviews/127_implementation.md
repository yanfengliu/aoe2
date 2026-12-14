# Review 127: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/sprig100.patch` has SHA-256 `88280bef5bea6e7148532df456106f602ea6f43bb4d9bdfde18ec78c899c31f2`.

## Reviewers and coverage

Codex review_whole checked the three tree detail levels, selection, zoom invalidation and shadow alignment.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 127, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 41 files in manifest SHA-256 `1575e3c166f8e293c0b6c92d3acaf9b020417090b5bb110d24bb93400b555f07`. Comparison with pre100 including WebP hashes reproduced patch SHA-256 `88280bef5bea6e7148532df456106f602ea6f43bb4d9bdfde18ec78c899c31f2`.

**F91.** `src/rendering/foundry/treeDetail.ts` lines 8 and 49. Zooming from 1.20 to 1.24 to 1.28 with two −40 wheel deltas takes the first quarter of visible trees from sprays to leaves and back to sprays. The lower ramp reaches 5 before the upper one restarts at 4. This reverses geometry, exact hit surfaces and sun shadows while zooming in, even paused. Clamp the lower ramp at 4. Cover a fixed in-view seed of 0.1 across the boundary in live and memory modes.

**F92.** `scripts/foundry/build.mjs` lines 35–50 and `scripts/foundry/silhouette.mjs` lines 10–11 and 35. The visible mesh uses the shared trunk frame while projected shadow slabs subtract the opaque mesh's own center. Seven trees have displaced software shadows. The horizontal center difference between decoded spray bounds and combined slab bounds is 3.12% of height for oak (about 0.05 tile), 2.54% for linden and 2.23% for cedar. Use the shared frame center for slab X/Z, preserve actual Y slicing and check these bounds within quantization tolerance.

Only eight trees changed among 65 landscape IDs. Individual shoots and leaves stay within 11,958 triangles. All 42 repeat-bake hashes matched. Supplied evidence includes 88 focused and 39 browser passes, 17,280 center picks without a miss, four visual samples and eight timing rows. The two new 2.4× runs reached 58.5 and 59.7 FPS. The build passed with a 4,111 kB settlements chunk warning. Static review only. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F91 | Small wheel steps could remove fine leaves as the camera approached. | Accepted. | Order both sets of thresholds and verify the transition with a fixed seed, memory and the full zoom range. |
| F92 | Software shadows used the old center instead of the shared tree frame. | Accepted. | Use the mesh frame for the slab center. Check all eight decoded outlines and the software captures. |

## Verification

The full 17,280 rotation sweep found no missed selections. Two bakes matched across 42 files. The final run passed 88 focused checks and 39 browser cases. Add coverage for the two review findings.

## Round outcome

Changes requested for F91 and F92.
