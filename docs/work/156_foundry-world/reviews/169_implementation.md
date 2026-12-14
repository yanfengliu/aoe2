# Review 169: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/standard140.patch` has SHA-256 `7268b2df1e56aaa626d7cba3548d218c529d031155204ff4d4e4092bd04bbc6f`.

## Reviewers and coverage

Codex review_whole checked the three new profiles and two clothing replacements, silhouette selection, banner and costume attachment, joint and motion limits, replay boundaries and regression coverage.

## Reports

### Codex review_whole

**Approved.** Work 156 round 169, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 35 files and manifest SHA-256 `591af66c5682e472ca95b9ab432f8afa35dd6be31d7b25627138ae16c28b7ffc`. Comparing pre140 with those files reproduced patch SHA-256 `7268b2df1e56aaa626d7cba3548d218c529d031155204ff4d4e4092bd04bbc6f`.

No material findings. The four roles resolve separately, including their elite variants where applicable. Only the Conquistador inherits the riding clip and saddle fit. The five changed or added actors preserve donor sockets and original joint tracks. Both detail levels retain sole supports and distinct finishes. The Samurai banner uses index 31 within the existing 32-joint pose and picking layout. Its motion is baked and adds no replay state.

I checked the parade, gait and brim images and the regression coverage for pupil clearance, a single case, head clearance across 32 phases and three action blends, anchored cloth and repeat sampling. Supplied logs show 31 initial failures, two brim failures, 694 focused passes, 66 browser passes and 59 matching bake entries. The variable village timings do not establish performance parity. Static review only. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

694 focused tests and 66 browser scenarios passed. Typecheck, lint, production build and 59 asset checks passed. Two models changed and three were added. The other 169 models matched. Eleven of 39 matched capture pairs were identical. Other changes followed the new outfits, their accessories and shadows. In the first M5 eight-player village comparison the new build measured 10.4 and 11.4 fps. The reverse order measured 57.5 and 53.1 vs 53.8 and 53.1. The longer 24-second runs measured 55.9 and 43.2 vs 43.9 and 42.4. The cause of the early slowdown remains uncertain under variable machine load. The isolated profile indicated work in the recording mirror and simulation copy paths.

## Round outcome

Approved.
