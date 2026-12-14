# Review 14: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/io11.patch` has SHA-256 `aba5a5276233c743466abe494e7de5ebd12e54480ebe2db769b428ec80b8c0ff`.

## Reviewers and coverage

Codex review_io checked recording, import, prior sessions and replay startup independently.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_io

**Recommendation — request changes before shipping.** Reviewed `tmp/foundry-review/io11.patch` SHA-256 `aba5a5276233c743466abe494e7de5ebd12e54480ebe2db769b428ec80b8c0ff` against main `73bb02632cd257be3f8cf084bdfb46e630952472`. All eight reviewed files matched the patch's post-image object IDs. The streaming codec looks suitable for ordinary SessionBundle data. The findings concern existing behavior in the surrounding import, execution and lifecycle paths, now also reachable through large recording files.

**P1 — a rejected import can leave the live game paused and the wrong bridge mounted.** `src/game/replay/parseSessionBundleFile.ts:121–145` checks that the collections are arrays. `src/game/replay/ReplayController.ts:427–451` commits the swap and pause before notifying `src/game/replay/TimelinePanel.ts:214–218,274–278,339`. The timeline and the engine's hotspot reader can still throw. I reproduced this with the real dialog, timeline and controller mounted in jsdom, a fresh 4×4 World recording from `createRecordingService`, `World.deserialize` as replay factory and a minimal bridge exposing player resources. The untouched file entered replay and closed the dialog. Replacing only `markers` with `[null]` and appending 1 MiB of JSON whitespace raised a read of `data`. A small file with `failures: [null]` raised a read of `tick`. A padded file with `ticks: [{tick:1,events:[],metrics:{}}]` raised a read of `total`. All three parsed successfully, displayed “Replay failed”, kept the dialog open and left the controller in replay with the live bridge paused. Validate the fields read synchronously by the timeline and marker list before committing. Exercise both size paths with the mounted components and assert the original bridge, pause and mode survive.

**P1 — tick bounds need checking before engine execution.** Static trace at `src/game/replay/parseSessionBundleFile.ts:139–145`, `src/game/replay/ReplayController.ts:404–405` and the installed engine's `dist/session-replayer.js:139–153`, `dist/session-continuity.js:12–17`. A number can be nonfinite or outside the safe integer range. The continuity check increments a counter through the requested range and stores every missing tick before it throws. An invalid range can stall the tab or exhaust memory. Reject unsafe, negative and inverted bounds, and check that the playable span is supported by the recorded rows before any such traversal. Respect incomplete and failed-tick caps. Test rejection before the engine call. I did not execute an unbounded traversal.

**P2 — an older marker-list request can supersede a newer file.** Static trace at `src/app/bootstrap/createApp.ts:222–230,247–258,368`, `src/game/replay/loadPriorSession.ts:45–60`, `src/ui/replay/replayLoadDialog.ts:200–216`. Defer a marker-list prior-session read while live commands are present, then open the HUD replay dialog and import a file. Resolve the prior read last. Its caller supplied no cancellation signal, so it can replace the file replay. If it finishes during file reading, the file silently cancels and the dialog stays open. Invalidate old requests when a new source takes over or the annotation stack is disposed. The dialog's own generation guards cover competing selections within it.

**P2 — concurrent recorder restart can break attachment export.** Reproduced with an in-memory service, twelve screenshots each 65,537 bytes and `Promise.allSettled([service.exportBundle(), service.stop(), service.start()])`. Stop and restart fulfilled. Export rejected with “sidecar … not found”. `src/game/recording/RecordingService.ts:275,390–391,456–461` reads a mutable sink after each attachment await. Capture the sink associated with the source bundle once. Assert all exported attachment bytes and the original session ID survive restart.

**P2 — older complete recordings can appear frozen in the browser.** Static trace at `src/game/replay/replayControllerHelpers.ts:82–95` and `src/game/replay/TimelinePanel.ts:51–69`. With a complete recording containing commands and ticks, set `metadata.endTick` to `startTick` while keeping a later persisted checkpoint. This is the pre-1.1.4 case documented in the installed engine's `dist/session-bundle.d.ts:145–160`. Both browser bounds stop at the opening frame. `scripts/replay-inspect-lib.mjs:21–33` already normalizes the complete run. Align the browser with that behavior while preserving incomplete limits.

**Coverage and limits.** One Node 24.22.3 process with tsx exercised the two reproduced failure classes and compared 5,000 deterministic mutated JSON inputs in randomized byte chunks against native decoding and parsing. All 1,640 accepted reference objects reserialized byte-for-byte. The single reader difference was a leading UTF-8 BOM stripped by the reference decoder. Browser import handles that explicitly. Raw CLI input still expects the opening brace after optional JSON whitespace. I traced CLI call sites, chunk reads, separators, key ownership, checkpoint handling and cancellation. No full gates, build, browser, network, checkout edits or real over-cap allocation in this review. Each individual value or top-level array entry still needs string headroom, and the parsed bundle must fit in memory. The integration owner handles real over-cap and browser checks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F35 | [Timeline fields](#reports) | Accepted. The first draw could fail after partial installation. | Validate the timeline before attaching a replay and test restoration of the current match. |
| F36 | [Tick bounds](#reports) | Accepted. A malformed endpoint could reach execution. | Reject unsupported or unsafe ranges before any seek. |
| F37 | [Prior session races](#reports) | Accepted. Out-of-order resolves can replace a newer selection. | Invalidate outstanding marker requests on a new intent, load or disposal. |
| F38 | [Attachments during restart](#reports) | Accepted. A recording service can change while an export awaits storage. | Keep reads bound to the recording selected at export start. |
| F39 | [Legacy end ticks](#reports) | Accepted. A valid older session can have a stale header. | Recover the supported effective end from recorded evidence. Check both complete and live recordings. |

## Verification

Focused replay, import and recording regressions and a second static review covered the five failure classes. The full gate remains separate.

## Round outcome

Repairs in the following inputs were checked in round 16.
