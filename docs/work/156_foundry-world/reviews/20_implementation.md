# Review 20: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/ui14.patch` has SHA-256 `c4791ddaeff13077995f1b0001d527560832a95723618ecb66ebb2e9e2c1f3f9`.

## Reviewers and coverage

Codex review_io traced keyboard dispatch, dialog refresh and the displayed time controls.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_io

R10 static review of 156 UI. Request fixes for replay keyboard ownership and stale controls. Verified main at 73bb02632cd257be3f8cf084bdfb46e630952472 and tmp/foundry-review/ui14.patch SHA-256 c4791ddaeff13077995f1b0001d527560832a95723618ecb66ebb2e9e2c1f3f9. All 48 patch postimage identifiers matched the checkout. I also read the surrounding hotkeys, clock and setup sources. setupScreen.ts (33d03d45) and setup-screen.spec.ts (fbdf827f) were outside this patch.

- **P2. Replay Space skips validation and UI refresh.** src/app/bootstrap/createApp.ts:421–436 registers dePlayHotkeys.ts:73–78 first. HotkeyRegistry.ts:137–141 stops before ReplayHotkeys.ts:33–40. Start playback, let a tick render, then press Space. ReplayController.ts:478–483 cancels the frame without notifying TimelinePanel.ts:125–127,226–230. The paused timeline still says Pause, including its accessible name. Space can also throw on a commandless recording with a positive span despite disabled Play. Delegate Space in replay by returning false as Home does. Test both registrations together against a mounted timeline, including the disabled fixture from tests/replay/TimelinePanel.test.ts:367.
- **P2. Live shortcuts intercept modal keys.** src/ui/replay/replayLoadDialog.ts:271–284 stops only four tab navigation keys. With focus on Cancel or a prior row, Space reaches the document registry, centers the live camera if selected and prevents native button activation. F3 can change the live pause under the modal. Keep keydowns inside the dialog and preserve native defaults outside tab navigation. Test Space, Escape and F3 with the real registry.
- **P3. The prior list can show stale active rows.** src/ui/replay/replayLoadDialog.ts:242–265,304 clears the cache but leaves the old DOM. List once, close, reopen on Live, then switch to Prior with a deferred listing. Clicking an obsolete row increments generation at line 174 and discards the new list. Clear old rows on invalidation and test that no prior button is actionable while loading.
- **P3. Replay time advertises live controls.** src/ui/hud/tooltipCopy.ts:45 still advertises F3 and speed changes after showGameSpeed hides speed. liveClock.ts:19–20 ignores F3 then, while dePlayHotkeys.ts:57–58 changes the hidden live speed. Switch the hint on mode change, guard live speed adjustments and test replay entry and exit.

No additional material issue found in static checks of counter writes, manual/menu pause separation, command targets, portrait fallback, setup choices, escaped session summaries, source formatting or time arithmetic. Below 1240px src/replay.css:143–156 hides the source and its title. Consider exposing it through the visible progress control there. I inspected tests without running them, browser checks, builds or gates. Persistence was outside scope.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F49 | [Replay Space](#reports) | Accepted. Replay playback owns pause while watching. | Use the replay handler, update controls, guard seeking and leave live speed alone. |
| F50 | [Dialog shortcuts](#reports) | Accepted. Background state could change during a file selection. | Keep the modal keyboard events in the dialog, including F3. |
| F51 | [Stale rows](#reports) | Accepted. A pending or failed request could leave old options active. | Clear obsolete rows when a new request starts. |
| F52 | [Replay time tooltip](#reports) | Accepted. F3 changes live play only. | Use replay-specific clock copy, preserve the compact title and block live speed changes during playback. |

## Verification

Coordinator and ferry_access checked the affected paths. See round 22 for reruns.

## Round outcome

Rechecked in round 22.
