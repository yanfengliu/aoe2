# Review 28: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/replay24.patch` has SHA-256 `0cff04452701d6e7be171ace9c3706ca0d296385459a78ce798c103be568a836`.

## Reviewers and coverage

Codex review_io checked memory use and isolation when importing a large file, terminal checkpoint accuracy and malformed input. The other CLI lane abstained because Claude was signed out and Antigravity was unavailable.

## Reports

The following report is the reviewer's own account.

### Codex review_io

Work 156 round 28, replay24. Request one fix. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, replay24.patch SHA-256 0cff04452701d6e7be171ace9c3706ca0d296385459a78ce798c103be568a836, replay24.sha256 SHA-256 95c0efe36ca91c1018a4e99e9c6a5806aa747d24aab7c49e1599aabf66171ec2 and all 15 manifest files at review start.

**P2. A terminated recorder can export evidence as complete.** src/game/recording/RecordingService.ts:250–264 checks metadata.incomplete. The installed civ-engine/dist/session-recorder.js:368–375 sets lastError and terminates writes immediately, but lines 173–179 set metadata.incomplete only at disconnect. Start with interval 2, issue a command, then inject a one-shot MemorySink.writeSnapshot failure at tick 2. The tick write already succeeded. Before stop, both file and playtest exports now synthesize the failed final checkpoint and raise persistedEndTick to 2. The inspector can report PASS for a source the recorder marks incomplete on shutdown. A failed tick write after a good periodic snapshot can likewise leave a stale prefix apparently complete. Check active.lastError ahead of the tick mismatch and checkpoint paths. Return detached incomplete metadata retaining the previous durable tick or explicitly reject the export. Test both failures before stop.

Healthy exports retain periodic cadence, use a detached end snapshot and leave the recorder untouched. Compact reads preserve key order, compare scalar values with Object.is, isolate ordinary diff edits and bypass unusual shapes or nesting over 64. Generic tools retain the ordinary reader. Minor edge outside the typed contract at recordedRows.ts:74–75. Assigning null or undefined to a whole diff restores the original on the next read because the getter uses nullish assignment.

Static review only. Inspected the new tests and inspector coverage checks. No tests, builds, heap measurements or browser runs.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F56 | [Interrupted recordings](#reports) | Accepted. Before disconnect the inspector could verify a terminated recording. | Check the recorder error before adding a checkpoint or returning a prefix. Test both writes. |
| F57 | [Whole diff replacements](#reports) | Accepted. A JavaScript caller can set a missing value explicitly. | Track the first read separately from the assigned value. |

## Verification

The inspector reproduced a gap in a three-step recording between snapshots. After the change the live preview retained its tick 4 snapshot and the file also had tick 5. All 90 focused tests and 15 browser tests passed. The inspector then verified all 1,748 transitions over seven segments at the end of an eight-player Islands match. Both the original 629,444,969-byte file and the new 631,878,792-byte file retained their exact byte count and SHA-256 during import and serialization. Tests added after review reproduced both false passes and the missed replacement.

## Round outcome

The owner accepted both findings. See round 29 for the repair check.
