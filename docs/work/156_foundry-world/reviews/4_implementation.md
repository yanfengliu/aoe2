# Review 4: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/gates-recheck.patch` has SHA-256 `e0c66ad3e42d2252f3fcec786c05bbea6919dd9339ad13a9c13fa1e86eca002b`.

## Reviewers and coverage

Codex review_gates checked the six corrected files against the retained patch.

## Reports

The following reports are the reviewers’ own accounts.

## Codex correction review of G1 and G2

**Approved.** The six-path diff against main `73bb02632cd257be3f8cf084bdfb46e630952472` matches `gates-recheck.patch` (SHA-256 `e0c66ad3e42d2252f3fcec786c05bbea6919dd9339ad13a9c13fa1e86eca002b`). The SHA-256 of the six `shasum -a 256` lines sorted by relative path with `LC_ALL=C sort -k 2` is `1b8d7263fc80bce3eb393dfd577f017fbe4522fed6d52c3d4eb3b014d6a563f5`.

**G1 resolved.** Both capture tools preserve missing renderer values (`scripts/captureMapScreenshot.mjs:247–254`, `scripts/saveFrameRate.mjs:151–158`). The shared verifier rejects absent and software labels and requires Metal on Darwin GPU runs (`scripts/captureRasteriser.mjs:27,62–81`). The regression cases cover valid Metal, malformed labels, Windows Direct3D and SwiftShader (`tests/scripts/captureRasteriser.test.ts:37–51,66–90`). The independent Windows adapter check remains intact (`tests/browser/suite-renders-on-the-gpu.spec.ts:117–128`).

**G2 resolved within scope.** The comments now describe the pinned Ubuntu runner and platform-specific checks (`.github/workflows/ci.yml:251`, `tests/browser/suite-renders-on-the-gpu.spec.ts:21–27`). The historical policy note remains unchanged by design.

Scoped `git diff --check` passed. Static recheck only. The integrator reported six failing labels before the fix and 49/49 passing script tests afterward. I did not rerun tests, browsers or CI.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F9 | [Missing renderer accepted](#reports) | Resolved by preserving unavailable values and testing Mac renderer names. | Both capture entry points covered. |
| F10 | [Platform comments](#reports) | Resolved in the reviewed files. | No further correction. |

## Verification

The tooling reviewer inspected the corrected checks. Actual timed runs also reported Apple ANGLE Metal.

## Round outcome

Tooling review passed. Hosted execution remains a separate check.
