# Review 150: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/silver121.patch` has SHA-256 `2c3da624bd4b7f5328930053d0695e697b6791995e800932bbfeed81e97a6de1`.

## Reviewers and coverage

Codex review_whole checked mesh detail, bent tail projection, clicking, fog, the shared depth pass, wake placement, replay time and rendering cost.

## Reports

### Codex review_whole

**Approved.** Work 156 round 150, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 18 paths and manifest SHA-256 `801f158b8eac521e119ac88a35fe89cfe442cb0fdd75ca6049138779680f2037`. Comparison against pre121 reproduced patch SHA-256 `2c3da624bd4b7f5328930053d0695e697b6791995e800932bbfeed81e97a6de1`.

No material findings. Only fish changed among 52 packed assets. The 622 and 1,950 triangle meshes share outer bounds. Three bodies use one live batch and the same signed tail bend for rendering, click surfaces and wake placement. Displayed time drives the motion. Memory skips motion, wake and live hit ranges. The wake still checks current water and shroud coverage. The shared depth pass retains equal-depth blending and paired disposal. Both passes count toward 3,732 triangles per distant school and 11,700 close up, plus a single wake quad.

Static review only. Inspected the close-up comparison and supplied logs showing 51 matching outputs, 200 focused and 42 browser passes, and zero reported misses in the 400-school checks at both zooms. I ran no tests or performance measurements.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Passed 200 focused cases, 42 in the browser, type check and lint. Repeated the art build and all 43,200 click samples. Compared 30 pairs including software rendering. The island view has one school on its upper boundary at tile (4,1). Repeating the old executable reproduced the command-panel background variation. The 198-frame near-shore study decoded at the recorded resolution and duration.

## Round outcome

Approved.
