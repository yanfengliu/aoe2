# Review 16: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/io12.patch` has SHA-256 `1257976b3c296beae82f0a1754690c812ff634e20ede7de89a90e8f1fecb35f4`.

Local review input `tmp/foundry-review/whole12.patch` has SHA-256 `a07707157f7deecd93471d788961568d3df030cfe758668eb926d6fce45a4447`.

## Reviewers and coverage

Codex review_io rechecked F35–F39 on both the recording patch and supporting integration changes.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_io

**Approve the five fixes on static review.** Verified `tmp/foundry-review/io12.patch` SHA-256 `1257976b3c296beae82f0a1754690c812ff634e20ede7de89a90e8f1fecb35f4` against main `73bb02632cd257be3f8cf084bdfb46e630952472`. Verified supplemental `whole12.patch` SHA-256 `a07707157f7deecd93471d788961568d3df030cfe758668eb926d6fce45a4447` for the mounted import, marker rendering and attachment tests omitted from the narrower patch.

- **P1 import integrity.** Both file paths reach `parseSessionBundleFile.ts:138–175` before bridge replacement. `replay-flow.integration.test.ts:245–300` exercises the three failing inputs with a mounted timeline, checks the live bridge and pause remain untouched, then imports the corrected file. `MarkerListPanel.replay.test.ts:142–163` covers free-form labels that cannot be coerced.
- **P1 tick bounds.** `replayTickBounds.ts:14–36` checks safe ordered bounds and limits traversal by recorded row count. `normalizeReplayEnd.ts:15–32` repeats the check after recovering a tail. See `parseSessionBundleFile.test.ts:145–189` and `replayHorizon.test.ts:45–57`.
- **P2 supersession.** `createApp.ts:196–199,217–218,244–246,262–265` and `loadPriorSession.ts:67–86` invalidate older requests before they can enter replay. `browserPauseOwnership.test.ts:121–147` controls deferred completion and stale rejection.
- **P2 attachment ownership.** `RecordingService.ts:390–393` captures the original sink. `RecordingService.lifecycle.test.ts:213–238` checks all twelve sidecars and the original session ID across restart.
- **P2 legacy playback.** `ReplayController.ts:391` and `replay-inspect-lib.mjs:44` share normalization. `replayHorizon.test.ts:16–43` covers seeking through stale headers and capping incomplete recordings at the durable tick.

No residual blocker identified within the five findings. I inspected the deterministic tests and matched the reviewed files to patch object IDs. No test execution, browser, gates, checkout edits or network access in this follow-up.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

The reviewer checked the repaired call sites and regression tests. The automated checks run by the coordinator are separate.

## Round outcome

Approved in the bounded recheck.
