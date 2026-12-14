# Review 204: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/ground169p.patch` has SHA-256 `b9d908ecdd8ba0832041472f24652da8fc928e1ed7546f6cd97fd1dfaa76ac04`.

## Reviewers and coverage

Codex review_whole independently revisited the software sampling budget and fog along the vertical face.

## Reports

### Codex review_whole

**Approved. F103 resolved.** Work 156 round 204, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, three files and manifest SHA-256 `4ef0567508bca32cbe71b678cd7f7b102eb68f9b08034ec0e9d6287d203e3b9c`. Comparing pre169p with the working files reproduced patch SHA-256 `b9d908ecdd8ba0832041472f24652da8fc928e1ed7546f6cd97fd1dfaa76ac04`.

Software selects the bank address and mip before the sole detail lookup inside the known-cell loop. Shared helpers consume that sample without another fetch. The exact cell still gates visibility and the bank retains fog alpha. Full blending keeps the horizontal surface and restricts the bank fetch to visible side fragments.

The expanded source check caught two reads before repair and covers the current shared helper and sea conditionals. Supplied logs show 12 focused, 143 unit and 31 browser passes. I confirmed 14 byte-identical controls and changes limited to four CPU edge captures. Static recheck only. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F103 | The shared edge shader drew a second detail sample. | Repaired and verified. | Select one layer inside the known-cell check, guard the blended face, and count shared lookups in the test. |

## Verification

The expanded test counted two lookups on the original path and one now. All 143 unit and 31 browser checks, lint, build and type checks passed. Only four of 18 paired frames changed, each on the software edge.

## Round outcome

Approved.
