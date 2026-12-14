# Review 36: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/timer26b.patch` has SHA-256 `5f4e8303d98c97f363d4c2b6e364439a234f2d09a06b4d827c43da2394236e34`.

## Reviewers and coverage

Codex review_io checked only the F61 and F62 repairs against the round 35 working files.

## Reports

The following report is the reviewer's own account.

### Codex review_io

Work 156 round 36. Approve both round 35 repairs. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, staged tree ef7488c7edd88ea716aeea29b7b0472cbc855a26, timer26b.patch SHA-256 5f4e8303d98c97f363d4c2b6e364439a234f2d09a06b4d827c43da2394236e34, timer26b.sha256 SHA-256 95076b3dede1c401eb7f80122e180e58901f5040052935f597b979bf2ef9c7aa and all eight listed files.

- Fixed override. From file suggests 30 ticks and passes the edited deadline on submit (src/ui/replay/replayLoadDialog.ts:252–276, 299–309). Tests cover 30 and 60 (tests/ui/replayFileRead.test.ts:168–184).
- Resumed untimed replay. Seed fallback on load is live-only (src/game/simulation/bridge/createWorld.ts:232–235, 255). Both controller and inspector use the same registration-aware factory, which honors an explicit override first and leaves unregistered recordings untimed (src/game/replay/replayScoreTimer.ts:6–9, 20–32, ReplayController.ts:400, scripts/replay-inspect-lib.mjs:54–71). Tests cover tick 31 and correct and incorrect inspector arguments (tests/scripts/scoreTimerPlayback.test.ts:42–69).

Static recheck limited to these two findings. The supplied tmp/endgame/legacy26t.log records complete coverage and matching full state at tick 31 for all three prior recordings. I did not rerun tests, browsers or gates.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F61 | Fixed timer override | Resolved. Confirm or edit the original tick limit. | The file picker passes the chosen value to the selected recording only. |
| F62 | Untimed recording on a fixed seed | Resolved. The replay factory checks the registered systems. | Both playback and inspection preserve an untimed game. |

## Verification

Three new cases failed before the repair. All 118 focused cases, 14 browser cases, TypeScript and targeted ESLint passed afterward. The previous code produced three recordings on the same seed. Both the inspector and a full state comparison at tick 31 matched each recording. Chrome and WebKit also reproduced all three outcomes through the file picker. The original resumed match was still running at tick 61.

## Round outcome

Approved for these two changes. Custom match lengths still need the original external value. No save or recording field changed.
