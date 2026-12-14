# Review 27: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/host17.patch` has SHA-256 `40734bdb765e28817770ff93761a2b2129b2983b428085ab90342bc422e1a8d9`.

## Reviewers and coverage

Codex review_io checked release of processed ticks during playtest export and the regression test for the reported memory issue.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_io

Approve host17. The prior P2 Playwright export cursor finding is resolved. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, host17.patch SHA-256 40734bdb765e28817770ff93761a2b2129b2983b428085ab90342bc422e1a8d9, host17.sha256 SHA-256 cc48723accbcc5ada97caa56dd7ffc42545f3de6f9ff1fd8465c6afbcd83bd1d and both manifest files.

scripts/playtest-llm-host.mjs:35–40,63–71 copies the tick array and clears each cursor slot immediately after serialization. Consumed wrappers and their memoized diffs can now be collected between pieces. The cursor keeps array length and output order, and the finalizer removes it. tests/scripts/playtestRecordingCursor.test.ts forces three separate pieces, checks the remaining wrapper counts [2, 1, 0], compares reconstructed JSON and a fresh recording read, and verifies cleanup.

Static recheck of this finding only. No tests, browser runs or heap measurements.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No further finding | The recheck confirms the cursor drops each serialized tick. | No change |

## Verification

The failing three-piece test retained three wrappers after each piece. The corrected test observed two, then one, then none. The reassembled output matched the original JSON and a fresh read. TypeScript, lint and the three focused tests passed. A real Chromium run exported a 420-tick session in 15 pieces. Its SHA-256 matched a separate browser read. After closing the recording, an export through the session list had the same tick entries and commands. The inspector matched all 420 transitions against the new terminal checkpoint.

## Round outcome

Approved for this scope.
