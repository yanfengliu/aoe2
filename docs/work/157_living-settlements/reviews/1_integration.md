# Review 1: integration

## Target

aoe2 main at `8922029f15cc31ccc2ac09418b56cfac37e77b0d` against `3f30eccb1343853bf0f02b5921f86e6eb7607e3a`. Only F0 through F4 from [round 0](0_implementation.md).

## Reviewers and coverage

The same two local Codex reviewers inspected their fixes independently, without access to an external reviewer. The working tree and index stayed clean during this check. The coordinator reproduced the last timing case and ran the tests.

## Reports

### Codex review_art_157

Approved. Both observations from 3f30eccb1343853bf0f02b5921f86e6eb7607e3a are resolved at 8922029f15cc31ccc2ac09418b56cfac37e77b0d.

`design/spec-final.md:1057` and `src/input/voxelSelectionController.ts:428` now qualify 4.8 screen pixels as the radius at 1.2 zoom. The unchanged four-iso-pixel radius at `src/input/voxelSelectionController.ts:429` and opening calculation at `src/input/voxelCameraController.ts:14` give the stated 6.75 pixels at 1920×1080.

`tests/rendering/haulLoads.test.ts:18` and `tests/rendering/woodlots.test.ts:18` now compare entire packed records, including the material ranges read at `src/rendering/foundry/decodeArtwork.ts:203`. All eight shipped records matched fresh recipes. Removing one range endpoint from each copy in memory broke equality in all eight cases.

### Codex review_opponent_157

Two findings resolved, one partially resolved. I compared 3f30eccb1343853bf0f02b5921f86e6eb7607e3a with 8922029f15cc31ccc2ac09418b56cfac37e77b0d by static inspection. The integration owner runs the tests.

**Medium, blocking.** Deployed and transitioning trebuchets now keep firing, but a packed one can still stall on the tick it starts unpacking. Add `'packed'` to `tests/simulation/aiTradeTargets.test.ts:112–122` with the existing `attacking: true`. The control at line 130 starts idle. At `src/game/simulation/bridge/systems/aiSystemAttackPhase.ts:65–68` the unit can still walk, so lines 169–173 queue a distant target. The old attack runs after the AI in `src/game/simulation/bridge/systems/playerCommandsSystem.ts:142–164` and begins unpacking in `src/game/simulation/bridge/systems/attackCommandStep.ts:323–325`. The new order arrives next tick, finishes unpacking and then waits indefinitely at lines 299–302. Treat a standing Market attack that will start unpacking this tick as stationary for this redirect.

**Resolved.** `src/game/simulation/bridge/systems/aiTradePhase.ts:106–137` counts all owned Market queues and filters producers for usable exits before selection. `src/game/simulation/bridge/systems/aiSystemGating.ts:226–239` preserves queue and ID ordering. `tests/simulation/aiTradeRoutes.test.ts:103–115` checks both queues and spending on split and connected terrain.

**Resolved.** `src/game/simulation/bridge/systems/aiTradePhase.ts:91–104` checks both legs before assigning an idle cart. `tests/simulation/aiTradeRoutes.test.ts:166–180` checks that a stranded cart waits, resumes once and delivers the expected gold. No other material side effects found within these fixes.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F0 | [Screen scale](#codex-review_art_157) | Closed. Both examples match the opening zoom. | 39 camera and input tests passed. |
| F1 | [Model records](#codex-review_art_157) | Closed. Dropping a material endpoint breaks each comparison. | 36 model tests passed. |
| F2 | [Market pool](#codex-review_opponent_157) | Closed. Carts can train at the second Market without exceeding the owner limit. | Two layouts in `aiTradeRoutes.test.ts`. |
| F3 | [Pending deployment](#codex-review_opponent_157) | Accepted the remaining case. The old command advances between the decision and the next order. | `51ccb0cbb83457a5b2976bfe785ca436b312f459` checks the impending transition and proves the hit. |
| F4 | [Return route](#codex-review_opponent_157) | Closed. The idle cart waits for a route to a home Market. | Regression includes reopening and a paid delivery. |

## Verification

For F3 the packed attacker switched to a distant building at the reviewed revision and dealt no damage through 220 ticks. The repair checks the standing target against both range limits. The order and damage checks now pass for all three deployment states. A packed unit still on the road can change destinations, as can an idle one. The coordinator ran 82 affected tests, 173 architecture tests, typecheck and lint at the repair. The visual checks and simple trade cases are in [round 0](0_implementation.md).

## Round outcome

The independent recheck accepted F0, F1, F2 and F4. The coordinator confirmed and repaired the remaining part of F3 through deterministic tests after the recheck. The reviewers did not see that final repair. No additional review round was run.
