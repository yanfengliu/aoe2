# Review 145: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/dapple116.patch` has SHA-256 `f07c61259c2d9baad5a04888be4b629a3456c754fc633073631c7ff409ce8554`.

## Reviewers and coverage

Codex review_whole checked the fan, offline light sampling and coverage for all 544 tiles, masked depth, restoration and data lifetimes.

## Reports

### Codex review_whole

**Approved.** Work 156 round 145, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 26 paths and manifest SHA-256 `4b4cc5881090a1eca5a9f9aa29fa53cc3071949b2125c2daa1f1d52df2e9da8b`. Comparison against pre116 reproduced patch SHA-256 `f07c61259c2d9baad5a04888be4b629a3456c754fc633073631c7ff409ce8554`.

No material findings. Only 17 landscape models gained shade data. All 544 masks have coverage and two clear border texels. Fan projection uses the live heading. The nearest mask differs by at most 5.625°. Piece keys preserve UV assignment after depth sorting. Clear fragments discard before depth writes, other casters use solid coverage, and fog memories cast nothing. Reviewed atlas creation, buffer growth, disposal and bridge rollback.

The lazy 1,792 × 1,008 RG atlas uses 3.45 MiB. Supplied timings stayed near 16 FPS close and 13 wide. Logs show 51 matching outputs, 316 focused and 42 browser passes. Static inspection and supplied comparisons only. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

316 focused cases and 42 browser tests passed. The 23 scene pairs showed changes confined to software resource shadows, including unchanged fog controls and seven hardware views. The build reproduced and type and lint checks passed. Over 6,120 orientations the highest fan count was 19 of 64. On a 960×600 software test, alternating builds gave 15.5–16.1 and 12.7–13 FPS at the two distances.

## Round outcome

Approved.
