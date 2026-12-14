# Review 110: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/house86b.patch` has SHA-256 `eb70291a52728f505c1de4233bdc01cc531f964682be92f50eed6a9deb24f4c3`.

## Reviewers and coverage

Codex review_whole checked worker ownership, legality and access, the bounded search, fallback and compatibility with earlier replays.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 110, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all nine files in manifest SHA-256 `9f91c21cee915cc581d6317be13551ec28e6bc3ed51ecccc04d7f72e81abfe0d`. Comparison with pre86 reproduced patch SHA-256 `eb70291a52728f505c1de4233bdc01cc531f964682be92f50eed6a9deb24f4c3`.

No material findings. Only the builder’s own villagers on both legs of a supply trip inform the House preference. It checks the whole footprint against the sole open side of a three-cell lane. Bounds, legality, connectivity and access to projects still apply first. The search preserves the first legal fallback and scans at most one extra ring in the same range. Schema 2 replay bypasses the preference.

Reviewed the three initial failures, the 30 passing cases in lanes86b and all three clean self-play passes in fixed86. The paired lane trace shows fewer delayed trips, with some long waits still present. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | Keep measuring long waits and losses in the computer matches. |

## Verification

The placement tests failed on three cases first. The revised rule passed all 30 tests in five focused files, including the builder ownership case. Both original self-play files passed again, with all three tests run and no limits changed. Both trial matches crossed Castle Age, with two delivered relics and a completed victory in the standard game. See the [computer matches](../../../debugging/2026-12-12-computer-matches.md) for 15 paired seeds and the remaining long waits.

## Round outcome

Approved.
