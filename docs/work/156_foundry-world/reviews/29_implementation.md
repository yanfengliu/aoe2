# Review 29: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/replay24b.patch` has SHA-256 `e2ffff417aa74a5e22ae6fffadd175e67279d8692df7afd69e90e417f5da9c43`.

## Reviewers and coverage

Codex review_io checked only the repairs for F56 and F57 and the new regression cases.

## Reports

The following report is the reviewer's own account.

### Codex review_io

Work 156 round 29. Approve both repairs. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, replay24b.patch SHA-256 e2ffff417aa74a5e22ae6fffadd175e67279d8692df7afd69e90e417f5da9c43, replay24b.sha256 SHA-256 e6788b16b85829a992c28eb2079d0eff131671006913585de4c2aaed922c2fc9 and all four manifest files against the checkout.

RecordingService.ts:250–258 checks lastError before the tick mismatch and checkpoint paths. It marks a detached metadata copy incomplete and preserves the last durable tick. tests/scripts/liveReplayEnd.test.ts:11–44 covers interrupted writeSnapshot and writeTick before stop, checks all three read paths, rejects inspector PASS and confirms independent metadata. Healthy reads retain their existing behavior.

recordedRows.ts:70–86 tracks initialization separately, preserving explicit undefined, null and object replacements while keeping the first read lazy. tests/replay/importedRecordingRows.test.ts:41–53 checks replacements and private row isolation.

No outstanding finding or side effect identified in these repairs. Static recheck only. I inspected the tests without rerunning them.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F56 | [Interrupted recordings](#reports) | Resolved. All three read paths retain the last durable tick and report incomplete metadata. | Keep both failure cases. |
| F57 | [Whole diff replacements](#reports) | Resolved. Per-reader state survives replacement. | Keep the missing-value and object tests. |

## Verification

Before repair, the inspector returned PASS for each interrupted write and the replacement test observed the original object. All 92 focused tests now pass, including both failure paths and explicit replacement. Type checking and lint passed. A Chromium file import opened at tick 39000. Seeking forward to the end, back one tick, back to 39375 and forward to 40748 reproduced the defeat and all eight scores. Escape restored the original paused game.

## Round outcome

Approved for this scope.
