# Review 177: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/reins147.patch` has SHA-256 `53633354bca466db031ae6810b4ba54f5fecd6f3d1ce0ff904daf4fd496df41e`.

## Reviewers and coverage

Codex review_whole checked finger shape and rein curves at both detail levels, budgets, gameplay captures, rig and picking.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 177, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 17 files and manifest SHA-256 `09085e7f6b3a8a81232d264b590d38047d15ab3151ab2d0750a94f0080a38131`. Comparing pre147 with those files reproduced patch SHA-256 `53633354bca466db031ae6810b4ba54f5fecd6f3d1ce0ff904daf4fd496df41e`.

**F97 — Field simplification breaks a rein below zoom 1.86.** In `scripts/foundry/saddlery.mjs:52` only the terminal ring has Reins as its primary joint. The lock at `scripts/foundry/actorDetail.mjs:20–24` misses every blended ring. Grouping the packed field triangles by shared vertices shows the dun's previously connected negative-X rein now split into two pieces with disjoint bind-space Z intervals of 0.376–0.765 and 0.931–1.188. The barded horse and camel also have split positive-X reins. These are the field indices used by `WorldModels.ts:349`. Preserve the two continuous strips through reduction, including the muzzle endpoints. Require a connected indexed path from each tip to its muzzle in both detail levels. The contact check at `tests/rendering/reinContact.test.ts:43–47` only samples the tips and the new curve check at lines 84–92 reads all close vertices.

Static review only. The five intended rider models and four mounts changed. Joint and triangle budgets hold. The supplied paired images and travel sample show improved close grips. Logs show nine initial failures, 762 focused passes, 66 browser passes, 60 matching bake entries and stable paired frame rates. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F97 | Three distant bridles break part way along the strap after simplification. | Accepted. | Preserve full straps, verify indexed paths for each side at both distances and request a new review. |

## Verification

Nine initial failures. 167 models unchanged. 60 repeat-bake checks. 37 pairs with four unchanged, 762 focused checks, 66 browser cases, TypeScript and lint. 60 FPS close. The village comparison ran at 59 vs 58.8 and 59 FPS.

## Round outcome

Changes requested for F97.
