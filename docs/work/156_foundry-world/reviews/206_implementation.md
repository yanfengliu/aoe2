# Review 206: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/housefronts171.patch` has SHA-256 `fedfabf1963e20f888b7697db1b8e6e55a053c7ecf90ab8d695974ba8e8c89e5`.

## Reviewers and coverage

Codex review_whole checked the three doorways, packed roof and plot bounds, visibility, baking and regression coverage.

## Reports

### Codex review_whole

**Approved. F104 resolved.** Work 156 round 206, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 30 files and manifest SHA-256 `cae5f909bd5940f534bda583b7566ebb8c1bad4a2ea7ac923e7d628c02a03f04`. Comparing pre171 with the working files and WebP hashes reproduced patch SHA-256 `fedfabf1963e20f888b7697db1b8e6e55a053c7ecf90ab8d695974ba8e8c89e5`.

The packed cottage, croft and gable clearances measured 0.644, 0.646 and 0.645 tile against the 0.583-tile farmer. I also checked the raised sills, door boards, headers and cabin awning. Drawing and picking share the variant heights and retain the two-tile plots. Only these three models changed among 17 packed entries. All indices were valid and each house stayed below 12,000 triangles.

The new checks reproduced the earlier door, thatch and exposed masonry failures. Supplied logs show 1,684 unit and 74 browser passes, matching previews and nine scenes stable in both export orders. I reviewed the supplied captures and paired measurements. Static review only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F104 | Croft and gable doorways were too short. | Resolved. Check every occupied threshold in the final geometry. | Reprofiled both homes, fitted steps and lifted the porch. |

## Verification

Four new tests initially failed. A magnified comparison and twelve sample rays identified three patches of timber through the stone base. Removed its duplicate backing. Passed 1,684 tests, 74 browser checks, TypeScript and ESLint. Repeated mesh, preview and order checks passed. Of 181 model entries only the three houses changed. Reviewed 19 matched views including five unchanged controls. The second build reached 60 fps close and 59–59.2 across the village.

## Round outcome

Approved.
