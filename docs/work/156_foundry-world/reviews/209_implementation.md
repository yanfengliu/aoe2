# Review 209: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/slidingScreens174.patch` has SHA-256 `df1398a8db041f4663512027f0301e9aa98f08fd4bef662071d8e5fddbdea343`.

## Reviewers and coverage

Codex review_whole checked the lattice doors, clay tiles, courtyard, rooftop screens, meshing and exports.

## Reports

### Codex review_whole

**Approved.** Work 156 round 209, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 17 files and manifest SHA-256 `004337d68538f9f41070803584c333bab5fb9d163bd5cb801db3ff5790ff5fe6`. Comparing pre174 with the working files and WebP hash reproduced patch SHA-256 `df1398a8db041f4663512027f0301e9aa98f08fd4bef662071d8e5fddbdea343`.

No new material findings. All three sliding entrances measure 0.647 tile against the 0.583-tile farmer. The two packed pavilions have 11,706 and 9,194 triangles with valid indices and a 1.92-tile maximum span. The four slopes share their hip curves. The tests sample both roof orientations, the lifted corners and ridge. All five regional builders replace the old fallback. Only the two pavilions and the two terrace variants changed among 24 repacked entries. The new screen clears the ladder and owner marker in the supplied views.

The supplied logs show four initial failures, 1,696 unit and 74 browser passes, matching previews and nine scenes stable in both export orders. Porch seam aliasing remains a separate follow-up. Static review only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | Subpixel spaces between porch boards can break into dots. | Follow up locally without changing the building scale. | Check shared board edges in the next set of matched views. |

## Verification

Four new tests failed on the former houses. Passed 1,696 tests and 74 browser checks, TypeScript, lint, repeatable art and previews. Eleven control views matched. Four of 181 assets changed. Village measured 59–59.2 fps on the test Mac.

## Round outcome

Approved.
