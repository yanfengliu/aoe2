# Review 22: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/ui14b.patch` has SHA-256 `efbd122bc84e41e5262d96502b6e0756cc433a9302fbddf108df6b34a3d64b62`.

## Reviewers and coverage

Codex review_io rechecked the four corrections from round 20.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_io

Approve the four UI14 corrections. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, tmp/foundry-review/ui14b.patch SHA-256 efbd122bc84e41e5262d96502b6e0756cc433a9302fbddf108df6b34a3d64b62 and all 52 postimage identifiers against the checkout.

- src/app/bootstrap/dePlayHotkeys.ts:74–78 delegates replay Space to ReplayHotkeys.ts:33–40, including the commandless guard and immediate refresh on play and pause.
- src/ui/replay/replayLoadDialog.ts:266–282 keeps open-dialog keydowns away from the game and preserves native activation, focus traversal and Escape.
- The same dialog at lines 119–151 and 293–311 clears old rows before showing the picker and discards superseded lists. Refresh exposes a loading status without actionable stale rows.
- dePlayHotkeys.ts:54–60 protects live speed in replay. gameSpeedReadout.ts:25–34 switches the tooltip with the mode. TimelinePanel.ts:120–126 mirrors the exact source title onto the compact clock.

Inspected the combined hotkey, deferred-list, modal, title and replay entry/exit regression tests. No remaining material finding in scope. Static recheck only. No tests, builds, gates or browser runs.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

34 focused keyboard tests passed. The combined browser rerun passed all 54 Chromium tests.

## Round outcome

Approved.
