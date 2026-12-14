# Review 128: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/canopy100r.patch` has SHA-256 `58736e16cd2077984cbf7ae340e05de2dbe279c61d584c51d9045b120627ae48`.

## Reviewers and coverage

Codex review_whole checked the F91 wheel increments and F92 shadow origin against the frozen changes.

## Reports

### Codex review_whole

**Approved. F91 and F92 resolved.** Work 156 round 128, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 13 files in manifest SHA-256 `bfaad9a92e12f01bbc5eeae8de58c2b21069a6905bbc2a64d9966ac9247bdca6`. Comparison with pre100r reproduced patch SHA-256 `58736e16cd2077984cbf7ae340e05de2dbe279c61d584c51d9045b120627ae48`.

F91. Ordered thresholds keep the same detail through 1.20–1.28×. The regression checks the original wheel sequence and sweeps all four cohorts for visible and remembered trees.

F92. Shadow slabs now use the shared trunk center and retain the original vertical slices. Only X/Z slab centers changed in the seven affected models. Tests compare both horizontal bounds against decoded geometry for all eight species.

The supplied logs show the eight original failures, 97 focused passes, 39 browser passes and a successful build. Reviewed the paired 1.24× and software 2.4× captures. Static recheck only. I ran no tests or builds.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The regression cases failed eight times before repair. All 97 focused tests and 39 browser cases passed afterward. The hardware zoom captures at 1.2, 1.28, 1.5 and 2.4 remained identical. The other two 1.24 views corrected the foliage transition and the software views moved the projected shadows.

## Round outcome

Approved.
