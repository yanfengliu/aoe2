# Review 35: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/timer26.patch` has SHA-256 `e48b22c17e07cf4887b7eb259ced256e1d6e5ec444e47942f922c082a63bcf27`.

## Reviewers and coverage

Codex review_io checked the clock on save loading and replay, including the inspector and the file picker.

## Reports

The following report is the reviewer's own account.

### Codex review_io

Work 156 round 35. Request changes for two P2 cases. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, staged tree ef7488c7edd88ea716aeea29b7b0472cbc855a26, timer26.patch SHA-256 e48b22c17e07cf4887b7eb259ced256e1d6e5ec444e47942f922c082a63bcf27, timer26.sha256 SHA-256 88016fddb2c3e393be7ed11ce5d672781e3443b99c466a9d050a88c62e196d35 and all 20 listed files.

1. P2. From file cannot supply an overridden limit on a fixed seed. The live bridge accepts the override at src/game/simulation/bridge/createWorld.ts:250. src/game/replay/replayScoreTimer.ts:6–10 classifies every registered timer on that seed as fixed and src/ui/replay/replayLoadDialog.ts:297–304 opens it immediately. Use record('score-timer-victory-fixture', 60) from tests/scripts/scoreTimerPlayback.test.ts:8–24. Seek to tick 31 from the checkpoint at 30. Playback awards victory while the recorded game is still running. Offer an editable fixture default or equivalent explicit override and test that seek.

2. P2. A recorded absence of the timer is lost on fixed seeds. Before this patch, loading a fixed-seed save left scenario null and src/game/simulation/bridge/wireBridgeOps.ts:316 passed scenario?.gameLength. Resume such a save before tick 30, record a command and cross that tick. The manifest explicitly lists no score timer (civ-engine/dist/session-recorder.js:73). src/game/replay/replayScoreTimer.ts:26 and scripts/replay-inspect-lib.mjs:54–70 let an undefined deadline reach createWorld.ts:250, re-enabling the 30-tick timer. Playback ends the match early and verification can diverge. Honor explicit absence when replaying in both paths. Retain the live save fallback and test against that legacy recording.

Static review only. I traced load, verification, session replacement, seeking and selection invalidation, and inspected the targeted tests. No additional material issues or stored-format changes found within scope. I did not run tests, browsers, builds or gates.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F61 | A fixture playtest may set a different limit | Accepted. A seed alone cannot identify the override. | Make the default editable and check a seek past the usual limit. |
| F62 | An older recording can have a fixed seed and no timer | Accepted. Loading an older save dropped its clock. | Require a recorded timer for replay and verify the original older files. |

## Verification

The original timer regression cases failed before implementation. After the first change 116 focused cases and eight browser cases passed. Continuous playback and the inspector each matched 21 checkpoints per corpus game with the original 20,000-tick limit.

## Round outcome

Changes requested. Both findings are covered in round 36.
