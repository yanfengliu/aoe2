# Review 174: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/limbs144.patch` has SHA-256 `e4d2c58fa1401edf7fd8fa6237c4b6d4b363b0c057a1b95b97882cf63dd210b6`.

## Reviewers and coverage

Codex review_whole checked broadleaf geometry, attachment, picking, coverage, budgets, shared bushes, repeat builds and simulation isolation.

## Reports

### Codex review_whole

**Approved.** Work 156 round 174, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 12 files and manifest SHA-256 `9159b39194222a91f2fab54bfa201a7348bf44ece6b8b6bb5051bf52a5d8feb6`. Comparing pre144 with those files reproduced patch SHA-256 `e4d2c58fa1401edf7fd8fa6237c4b6d4b363b0c057a1b95b97882cf63dd210b6`.

No material findings. The offline forks start at nearby branch caps. Both leaf sizes use the bent twig for attachment. Only the five broadleaf packs changed. All other landscape packs, including bushes, match byte for byte. The highest middle and close counts are 2,147 and 11,286 triangles. No simulation or replay state changed.

The leaf connectivity test is a coverage check. The oak recipe emits 864 blades from 72 shoots of 12, one below the plan's exact lower bound at line 146. This is a documentation detail.

Static review only. I inspected the grove and motion frame. The supplied logs show five initial failures and three intermediate budget and lean failures. All 337 focused and 39 browser checks then passed, including the existing root, picking and shadow coverage. All 60 bake entries matched. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| Note | The connectivity count included one extra surface on the oak. | Accepted. | Corrected the plan to 72 shoots of 12 leaves each. |

## Verification

All five coverage checks initially failed. Limiting the smallest side leaves at middle zoom and bending the leading elm shoots fixed three integration failures. 171 models stayed unchanged. All 60 outputs repeated. 30 matched pairs with seven identical controls, 337 focused checks, 39 browser cases, TypeScript and lint passed. Matched sessions ran at 60 FPS close and 59.2 at village zoom.

## Round outcome

Approved.
