# Review 213: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/abbeys178.patch` has SHA-256 `0a9cd2f8ca1fcd554509adf66c199174c9e0a4161c8e9d1c26c9899e71d0a2b4`.

## Reviewers and coverage

Codex review_whole verified the five monasteries, extracted joints, packed models, pigment and bell openings.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 213, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 26 paths in manifest SHA-256 `1a4fc48388b5cfb5293871e9757c7ab81e7f054fe15ac8e493c6209dbeae9567`. Comparing pre178 with the working files and facade hash reproduced patch SHA-256 `0a9cd2f8ca1fcd554509adf66c199174c9e0a4161c8e9d1c26c9899e71d0a2b4`.

**F108. Both visible bells lose their metal finish.** `scripts/foundry/alpineAbbey.mjs:63–69` imports the studio's metal steeple bell and `scripts/foundry/pagodaAbbey.mjs:14–21,56` uses the shrine's alloy bell. All 168 alpine shell triangles in #ba9442 and 56 pagoda shell triangles in #c9b69d lack finish tags and dye. They resolve to wood and stone respectively at `src/rendering/foundry/surfaceTypes.ts:186–187`. This applies plank grain to the bronze bell and suppresses the metal highlight on both in `surfaceShader.ts:30,41,77–84`. Tag the shells during assembly, preserving the yokes and cords. Pass the model key to the decoder and check the hit faces' finish in `tests/rendering/monasteryStreets.test.ts:13–21`. The current rays establish color and sightlines only.

Only the five intended models changed among 30 regional records. The extracted fittings preserved both halls. The abbeys have 6,354–11,610 triangles, valid indices, independent dye, unobstructed bell sightlines and door seams of 0.642–0.677 tile for a 0.583-tile worker. The known pyramid tread depth is deferred. Supplied logs show 13 initial failures, then 71 focused, 1,741 unit and 74 browser passes, preview agreement and nine matching scenes in both orders. Close pairs ran at 60 fps. The two village samples per build are insufficient to isolate timing effects. Static review only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F108 | The two visible bell shells fell back to wood and stone. | Accepted. The rays already request surface data, but the test used only the color. | Tag the two shell meshes, check the decoded finish and verify that the supports and cords stay unchanged. |

## Verification

The 13 new failures turned green. All 1,741 rendering and input checks, 74 browser checks, typecheck and lint passed. All 176 other model records stayed identical. Retaking the selected temple isolated 124 pixels of antialiasing on the HUD corners. The repeated comparison had no changes there. M5 close ran at 60 FPS. The village ran at 51.3 and 52.1 before, 49.6 and 47.0 after. The difference warrants further profiling. The 11.5 cm tread on the steepest flight needs a longer run.

## Round outcome

Changes requested.
