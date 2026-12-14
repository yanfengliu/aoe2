# Review 49: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/marks34.patch` has SHA-256 `c796317725bf421807e7553c432f4810be357f2c1a30e003a95a5b3950ba46a6`.

## Reviewers and coverage

Codex review_whole checked the live selection, preview, drag and meter layer, its input path, renderer statistics, and the separate voxel adapter.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 49, R10. No material regressions found in the marker and live drag changes.

Paused selection and pointer changes produce fresh model frames. The drag uses canvas CSS coordinates, independent of roof depth and camera position. Highlights and meters use projected figures and skip fog memory. I traced the separate voxel fallback, hit surfaces, bridge reset, buffer growth and disposal. The supplied comparisons show both drag directions, three zoom levels, buildings and healing.

The active layer submits one instanced draw, two triangles per mark, and updates only the active attribute ranges. Unchanged model frames skip the writes. A large translucent drag still shades its whole rectangle. The supplied logs show 163 focused tests and 54 plus 3 Chromium passes. Those runs do not measure sustained full-screen drag cost. The healing case checks 10/66 HP and above, leaving the minimum 1.5-pixel positive fill untested.

Both supplied hashes matched. All 16 files reconstructed from pre34 matched the manifest and checkout. Static review only. Patch SHA-256 `c796317725bf421807e7553c432f4810be357f2c1a30e003a95a5b3950ba46a6`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | Measured the two remaining cases below. |

## Verification

163 focused tests passed. The first browser sweep exposed the retired four-piece ring and six-piece click counters. Tests now check both the unchanged voxel count and the exact number of model marks. An initial thickness check caught an overlapping preview ring. The scan now crosses a clear part of the edge. All 54 focused browser cases passed on Metal. The three pixel checks also passed with SwiftShader and a 2× device scale. TypeScript, lint with the host globals for the optional .mjs script, pixel diffs, and git diff --check passed.

The 0.7× repair fixture showed two red pixels at x628 and x629 on rows 297 and 298 of a 1280×800 shot. On the M5 at 1600×900, four Arena runs of 300 pointer moves went without a drag, twice with one, and without one again. Both 1367×738 drag runs had eight previews plus the rectangle at 60.0 frames per second. The other two measured 59.8 and 60.0. These short runs measure a particular system and scene. The first probe missed the canvas and was discarded.

## Round outcome

Approved.
