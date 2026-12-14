# Review 26: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/rows17.patch` has SHA-256 `f0a66ae9f770853adcdaddd7173f008faf697afd8c1a5b27acd8cb928c21a104`.

## Reviewers and coverage

Codex review_io checked the recorder's internal state sharing, the public inspection boundary, persistence, replay and the result hint.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_io

R10 static review of rows17. Request one memory fix. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, tmp/foundry-review/rows17.patch SHA-256 f0a66ae9f770853adcdaddd7173f008faf697afd8c1a5b27acd8cb928c21a104 and rows17.sha256 SHA-256 75e23602cf5b68300b058735852a954b23fd9dcfee1daea2c4776d6e73b3a159. All eight manifest files matched.

**P2. Playtest export retains a second history of expanded diffs.** src/game/recording/RecordingService.ts:378 returns tick wrappers whose getter in recordedRows.ts:74 caches a full structuredClone on access. scripts/playtest-llm-host.mjs:35–39,61–71,163–191 holds every wrapper in the page cursor until final cleanup. JSON.stringify reads each diff, so serialized ticks remain reachable with their copies across all subsequent pieces. This defeats sharing during a long export and can exhaust the browser heap even though strings are bounded. Release each serialized tick slot in the cursor’s private tick array or use a dedicated streaming source. A deterministic test can force multiple pieces over repeated rows, check that consumed slots release wrappers before the next piece, and compare the exported JSON and a fresh read with the original.

No other material findings. The engine clones each tick before TeeSink, reuse respects positions and key order, and a new sink resets the cache. Inspected diffs are private per reader. Events, metrics and debug retain their earlier shallow references. Direct file export bypasses the wrappers. Reviewed IndexedDB writes and reconstruction, replay reads, regression fixtures, the mode-specific result hint, Escape test and REPLAY_END screenshot path. No builds, tests, browser or memory measurements run.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| P2 | Playwright retained inspected copies of each tick during the entire export. | Accepted. The cursor kept a reference after sending the data. | Give the cursor its own array and clear each consumed slot. See round 27. |

## Verification

Before the change, a recording retained duplicate rows and a caller could change a recorded diff through the inspector. The regression tests failed on both. After the change, 369 recording and replay tests, type checking and targeted lint passed. The four- and eight-player comparisons matched all 420 tick diffs and final world snapshots in both runs per build. The corrected replay hint changed only the text area of the 594 MB recording at the final tick. Ten browser tests covered the live and replay outcomes and timeline controls.

## Round outcome

The recheck follows in round 27.
