# Review 100: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/traffic76.patch` has SHA-256 `a23431c838dfdb5d9746761fb4df16343822e53dd978f71533fad66312987ee4`.

## Reviewers and coverage

Codex review_whole checked selected-unit pathing, visibility, refresh and replay selection.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 100, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 19 targets in manifest SHA-256 `136ac877acf3ee471ab2e3801fcb9041b0f08de789bb810cbcd1de20da131aeb`. Comparing against pre76 reproduced patch SHA-256 `a23431c838dfdb5d9746761fb4df16343822e53dd978f71533fad66312987ee4`.

**F81. Replay focus still requires player 1 sight.** Under player 2 fog, click a player 2 villager outside player 1 sight. The inspector requires the current owner's unit (`unitTrafficDebug.ts:30`), but `makeReplayBridge.ts:271–273` forwards that pick to `unitSelectionOps.ts:113`, bound to player 1 by `wirePostSeedOps.ts:196–202`. The click clears selection at `voxelSelectionController.ts:206–209`. Both F2 views stay empty. Keep replay inspection local to a visible picked unit without changing gameplay selection. Test the player 2 click and redaction on switch or seek. The current browser test at `debug-performance.spec.ts:199–205` only verifies clearing before returning to player 1.

**F82. A leading sheep suppresses a valid unit.** Select an owned sheep then Shift-click a villager. The selection keeps that order (`selectionModifierOps.ts:37–41`) and reports the first entity's kind as resource (`selectionStateOps.ts:152–160,253`). Both views skip the villager at `debugOverlay.ts:186–188`. Choose the first qualifying projected unit in selection order. Test both orders and a sheep-only control.

The sampler masks unseen cells and destinations, filters neighbours by generation and excludes memory. I found no persistent simulation mutation. The supplied logs report 189 unit and 15 browser passes. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F81 | Player 2 picks still require player 1 sight. | Accepted. | Check the body against the active replay projection and recheck after a seek. |
| F82 | A sheep can lead a mixed selection. | Accepted. | Resolve the first eligible projected unit in selection order. |

## Verification

189 unit and architecture checks and 15 browser cases passed. Neither mixed selection order nor a positive player 2 pick was exercised.

## Round outcome

Changes requested. Recheck F81 and F82.
