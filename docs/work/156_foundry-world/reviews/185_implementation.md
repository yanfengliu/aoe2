# Review 185: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/coach153.patch` has SHA-256 `ee5b52a03558c7b54b56d9029267b868b66c293d7551e920458c25b0c43aea49`.

## Reviewers and coverage

Codex review_whole checked the shared harness, placement, livery and finishes, pennant and marker transforms, selection, movement, rendering cost and refreshed portraits.

## Reports

### Codex review_whole

**Approved.** Work 156 round 185, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 28 files and manifest SHA-256 `884fae5a9aa596605575cd4cd71f8ca667ab5f83dbd2b19775059cd23e00c47c`. Comparing pre153 with those files and WebP hashes reproduced patch SHA-256 `ee5b52a03558c7b54b56d9029267b868b66c293d7551e920458c25b0c43aea49`.

No material findings. All 60 model keys survived repartitioning and only `warWagon` changed. The packed folds clear the wheels and both drawbar bands align with the dray. Shared axle offsets keep the body, wheels and horse in one selection. The elite standard accounts for its off-center pole and the health bar accounts for projected height. The supplied side and overhead views support these placements.

Static review only. The twelve-heading test checks the hitch and pole transforms. Its height assertion uses the initial pose, so it provides limited coverage of projected bar clearance after turning. Logs show 933 focused and 90 browser passes, 61 matching bake entries, refreshed portraits passing verification and nine scenes matching both export orders. The paired scenes show stable rates but do not establish dense wagon capacity. Neighboring icons can vary slightly with shared WebP compression. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. The health bar test samples the initial header position. The village benchmark does not isolate large wagon formations. | Accepted with limits. | Keep the village rates scoped to the measured scene. Extend the rotating pennant test in a separate check. |

## Verification

Four new cases failed on the former wagon. A follow-up test reproduced the misplaced pennant. After moving it the preview verifier detected the eight stale team sheets. Regenerating those resolved the mismatch. All 61 outputs matched on a repeat bake, all 21 previews matched locally and all scenes matched in reverse order. One model changed out of 180. Verified 28 screenshot pairs, with 14 identical. The two adjacent teams have 0.246 tile lateral clearance. All 933 focused tests, 90 browser cases, TypeScript and lint passed. The village ran at 59 FPS in both versions.

## Round outcome

Approved.
