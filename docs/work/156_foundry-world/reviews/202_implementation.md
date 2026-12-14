# Review 202: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/view168.patch` has SHA-256 `d807fa5f0e9d3af2bdbcf5e2d29f4e6f08204edd960a1aa2b218f31ef6ecb618`.

## Reviewers and coverage

Codex review_whole checked fixed projection and PCF bounds, model reuse, fallback, picking and capture evidence.

## Reports

### Codex review_whole

**Approved.** Work 156 round 202, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, seven files and manifest SHA-256 `3e73a5089396cb306d6c7c6a6b62edcb952b6ceb55a7fe70657d6bc5d9a5415d`. Comparing pre168 with the working files reproduced patch SHA-256 `d807fa5f0e9d3af2bdbcf5e2d29f4e6f08204edd960a1aa2b218f31ef6ecb618`.

No material findings. The runtime camera and daylight directions match the bounds. Testing the two extrema of the horizontal-to-vertical scale ratio conservatively retains camera fronts and PCF shadow backs. Rotated or out-of-range placements, previews, reflections, sails and general viewers keep full faces. Distinct cache keys preserve reuse across scale and crop changes. Meter vertices and visible click triangles remain intact. Memory stays outside the click list.

Of 34 supplied pairs, 29 matched byte-for-byte. The other five differed at lower HUD edges. Logs show three initial failures, 1,322 unit and 74 browser passes. Village model triangles fell from 908,806 to 785,154 at 506 draws with similar sampled rates. The coverage test checks transformed faces across 15 building types. Dense click comparison covers the forge only. Static review of source, logs and supplied images. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The three new tests first failed. Then 1,322 unit and 74 browser cases, type checking, lint and the build passed. All 34 game views preserved world pixels, including the software path. Two same-build repeats reproduced slight HUD corner variation. Across 300 regional placements, all visible and shadow faces survived and the two views gave identical answers at 96,900 click points. On the M5 the village drew about 2.95 million triangles per frame instead of 3.21 million at 59–60 FPS. Software at that load still ran at 3.6–3.9 FPS.

## Round outcome

Approved.
