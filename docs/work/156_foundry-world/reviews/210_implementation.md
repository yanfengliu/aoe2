# Review 210: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/clockHalls175.patch` has SHA-256 `f342216f67acdb75a63dc52671dfcc25e760d72bbbe8ec725138c596135bfced`.

## Reviewers and coverage

Codex review_whole checked the two civic buildings, five entrances, roof and chimney finishes, and the sealed boards.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 210, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 17 paths and manifest SHA-256 `05c8d8f0cf76f9e518d91f46115eb55bdb8cf247d3b548e8ed831f8f33484ae9`. Comparing pre175 with the working files and WebP hashes reproduced patch SHA-256 `f342216f67acdb75a63dc52671dfcc25e760d72bbbe8ec725138c596135bfced`.

**F105. The Mediterranean tower tiles shade as stone.** All eight verdigris shades in `scripts/foundry/lagoonHall.mjs:10,129` bypass the tile list in `src/rendering/foundry/surfaceTypes.ts:33–36,177` and reach line 187. All 1,148 affected triangles lack dye or finish overrides. This reduces daylight gloss from 0.135 to 0.055 and changes relief. The palace roof alone passes the aggregate count in `tests/rendering/civicDoors.test.ts:27,40`. Assign the intended tile or copper finish and check the tower independently.

**F106. The alpine chimney gets plank grain.** The new stack in `scripts/foundry/alpineHall.mjs:32` uses six brick colors from `scripts/foundry/masonry.mjs:5`. All 128 brick triangles, including the exposed top course, satisfy the wood fallback at `surfaceTypes.ts:186`. This selects wood mapping and relief in `surfaceShader.ts:30,41`. Map and test those bricks as masonry on the alpine hall. Keep the mapping scoped because `lagoonHall.mjs:48` also uses 0x8d5744 on balusters.

Five door seams measure 0.632–0.675 tile against a 0.583-tile farmer. The two halls stay below 12,000 triangles. Both packed porch decks share contiguous board edges. The known balcony obstruction remains a separate follow-up. Supplied logs show four initial failures, 1,700 unit and 74 browser passes, matching previews and nine scenes stable in both export orders. Static review only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F105 | Green Mediterranean tower sheets pick up a stone finish. | Accepted. Clay on the hall concealed the problem in the whole-building check. | Check the tower metal by swatch in the next review. |
| F106 | Chimney bricks at the alpine hall pick up wood grain. | Accepted. Keep the balcony rails as timber. | Match the chimney palette on this model and cover both materials. |

## Verification

Four tests failed on the previous doors and porch. Passed 1,700 tests, 74 browser checks, TypeScript, lint, repeatable assets and previews. Ten exact controls, one isolated selection portrait change and thirteen intended scenes. Village 58.8–59 fps on this Mac.

## Round outcome

Repair F105 and F106 before accepting the materials.
