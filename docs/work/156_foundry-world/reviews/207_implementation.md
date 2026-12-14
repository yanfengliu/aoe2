# Review 207: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/courtyards172.patch` has SHA-256 `9081f083ccb80360fb8a6b5436665bbd3cd11ce6de7b5b33f329595dcd4282a1`.

## Reviewers and coverage

Codex review_whole checked courtyard and facade geometry, six doorways, lot and frame bounds, testing and bake.

## Reports

### Codex review_whole

**Approved.** Work 156 round 207, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 18 files and manifest SHA-256 `a9974d615dec328d83678dd4f4916b09e391d1d3bad9deefcdc0c3158bf577b5`. Comparing pre172 with the working files and WebP hashes reproduced patch SHA-256 `9081f083ccb80360fb8a6b5436665bbd3cd11ce6de7b5b33f329595dcd4282a1`.

No material findings. Only the four chalet and villa models changed among 30 packed entries. The six door probes measured 0.643–0.649 tile after regional scaling. I checked the steps, projecting headers and sloping loggia separately. Even the lower loggia edge leaves about 0.621 tile for a 0.583-tile adult. All four fit a 1.92-tile maximum span, with valid indices and 7,204–10,494 triangles each. The supplied views show open balcony rails, continuous roof courses and distinct courtyard entrances.

The four new cases failed before the change. Supplied logs show 1,688 unit and 74 browser passes, matching previews, nine scenes stable in both export orders and unchanged draw counts in the paired scenes. Static review of sources, packed data, captures and logs only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Four new tests failed on the old models. Passed 1,688 tests, 74 browser checks, TypeScript, lint and repeatable art and previews. Four of 181 entries changed. Eleven of 21 matched views were exact controls. The new village reached about 59 fps on this Mac.

## Round outcome

Approved.
