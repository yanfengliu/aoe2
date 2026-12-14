# Review 208: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/roofTerraces173.patch` has SHA-256 `de9eddde983be92d0b70d98d56db058ea5939eb4eb865e20dcf68ee13204f67d`.

## Reviewers and coverage

Codex review_whole checked the two adobe streets, courtyard shades and stairs, six doors and mesh budgets.

## Reports

### Codex review_whole

**Approved.** Work 156 round 208, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 13 files and manifest SHA-256 `7bb9dd48c0b1cbb31a1ecd67ff4865a9b687a518253595af1e9bd23767405ba7`. Comparing pre173 with the working files and WebP hash reproduced patch SHA-256 `de9eddde983be92d0b70d98d56db058ea5939eb4eb865e20dcf68ee13204f67d`.

No material findings. The six packed door joints measured 0.650–0.653 tile after regional scaling. I checked the steps and headers separately. The lowest fringes above the approaches leave 0.729 and 0.714 tile for a 0.583-tile worker. All four homes fit a 1.92-tile maximum span with valid indices and 6,786–8,778 triangles. The additional region pack is registered. Only these four models changed among 24 entries in the repacked files.

Supplied logs show four initial failures, 1,692 unit and 74 browser passes, matching previews and nine scenes stable in both export orders. I reviewed the close, courtyard and software captures. The three existing blue strips are a separate follow-up. Static review only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Four new tests failed on the old geometry. Passed 1,692 tests, 74 browser checks, TypeScript, lint, repeatable art and previews. Four of 181 entries changed. Ten of 21 matched views were exact controls and one changed the selected portrait only. The close village measured 58–59 fps on this Mac.

## Round outcome

Approved.
