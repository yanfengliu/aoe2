# Review 151: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/pasture122.patch` has SHA-256 `bee949060f466342219aefe35d2d85d463ae630c1caa932dbe4f144bc098764a`.

## Reviewers and coverage

Codex review_whole evaluated the mapping in both rendering paths, distortion bound, fog and rendering cost.

## Reports

### Codex review_whole

**Approved.** Work 156 round 151, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all six paths and manifest SHA-256 `8f8c17b32070321faa0258d19214ef6b093fe8e051af4adf8b183d03c2810a48`. Comparison against pre122 reproduced patch SHA-256 `bee949060f466342219aefe35d2d85d463ae630c1caa932dbe4f144bc098764a`.

No material findings. Both tiers use the same grass and hill coordinates. The gradient check covers all 16,384 wrapped bilinear cells at the shader's actual sampling scale, bounding local drift plus the orthogonal sine displacement below 0.5. Terrain, shore and visibility still sample world coordinates. The warp has no clock or camera state and adds no texture reads. The program key changed for both tiers.

Static review only. The supplied regression failed at 1.079 before the change. Logs show 192 focused and 34 browser passes, with a 0.735 single-sample to blend frame-cost ratio on SwiftShader. Paired close and village views retain draw counts. The comparison shows the landing streaks cleared. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Passed 192 focused and 34 browser checks with type check and lint. The two tiers agreed at all 108 samples. The software frame cost ratio was 0.735. Reviewed all 31 image pairs including the two untouched fog controls. On M5, close runs held 60 FPS. The village stayed between 58.8 and 59.2 FPS against 59 to 59.2.

## Round outcome

Approved.
