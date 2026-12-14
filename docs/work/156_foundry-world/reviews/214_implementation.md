# Review 214: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/bells178r.patch` has SHA-256 `e8c24263ebca2e486f38bfb1e03366c90b7b013e966f4f49344b5fe5c3125718`.

## Reviewers and coverage

Codex review_whole verified the two source materials, isolated triangle ranges, decoded shell checks and scope.

## Reports

### Codex review_whole

**Approved. F108 resolved.** Work 156 round 214, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all nine paths against manifest SHA-256 `d88f59850d2fd156ed38f2edb8fd2314428d79cd38d678bc6ee1d7434ed8fe8a`. Comparing pre178r with the working files and facade hash reproduced patch SHA-256 `e8c24263ebca2e486f38bfb1e03366c90b7b013e966f4f49344b5fe5c3125718`.

Both generators select the shell by its studio material. Only the two finish tables changed in the packs. Metal covers all 168 alpine and 56 pagoda shell triangles. The other 17,740 triangles retain their finishes, including the yokes and cords. Geometry, dye and sightlines are unchanged.

Correction to round 213. The old test already passed the model key. It omitted the finish assertion. The new check inspects every shell corner and counts the triangles. Both failures reproduced in the supplied logs, followed by 61 focused, 1,741 unit and 74 browser passes. The facade and both scene export orders matched. Static review only. I ran no tests or exports.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F108 | Lost metal on the two bell shells. | Resolved. The ray test already passed a finish key to the decoder. | The regression now checks the material at every shell corner and counts the original triangles. |

## Verification

Both new assertions failed on the old pack. 224 triangles now carry the metal finish. All 17,740 others and all 179 other model records match. Eighteen in-game comparisons leave the world unchanged outside the exposed bell, with the selected portrait and 124 variable HUD corner pixels as in round 213. The pagoda roof obscures its bell at game angle. All 1,741 tests, 74 browser checks, tsc, ESLint and export checks passed. M5 close runs held 60 FPS and the town ran at 52.1 to 53.8 FPS.

## Round outcome

Approved.
