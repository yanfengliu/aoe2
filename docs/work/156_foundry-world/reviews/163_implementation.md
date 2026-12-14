# Review 163: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/face134.patch` has SHA-256 `8b98e644a64e7f81dd8f237a07d93f379b61134c5a9380e91a4194588c542839`.

## Reviewers and coverage

Codex review_whole checked face boundaries, the two reductions, retained eye and mouth geometry, skin finishes, shared bind and projection tests.

## Reports

### Codex review_whole

**Approved.** Work 156 round 163, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 16 paths and manifest SHA-256 `7b88b8db8ff9789cdf1b52d8a1f5b7fc69f350cc18f8ce0af17da11cf47007b2`. Comparing pre134 with those files reproduced patch SHA-256 `8b98e644a64e7f81dd8f237a07d93f379b61134c5a9380e91a4194588c542839`.

No material findings. Only the 19 exposed human faces changed by model ID. The two index sets retain identical pupil, eye opening and lip seam vertices, with brow geometry on both sides. Skin has no player dye. Finish ranges remain disjoint. The body prefixes retain their geometry and weights, with a single one-step ambient change on the swordsman. Rigs, sockets and decoded sole anchors are unchanged despite vertex renumbering. The largest reduced tail uses 24.73% of the available triangle budget against the 28.5% limit.

Static review only. I checked the supplied face and field views, 56 matching bake entries and logs showing 19 initial failures, six intermediate failures, 572 focused passes and 66 browser passes. The paired captures reached 60 fps close and 59–59.2 fps in the village on both builds. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

All 19 field faces failed the initial tests. Three of those models had already lost eyelid coverage during the close pass, so both reductions now honor the same landmarks. The focused suite passed 572 tests and the browser suite passed 66. After an explicit clothing prefix assertion, TypeScript and lint passed. Checked 56 repeated pack files and 65 matched views. The unoccupied, dock and shore controls were identical. Pixel differences in the other 62 were localized to characters. Only 19 of 167 models changed. One of each exposed face totals 104,205 field triangles, up from 100,881. The two runs in each order measured 60 fps close and 59 to 59.2 fps in the village.

## Round outcome

Approved.
