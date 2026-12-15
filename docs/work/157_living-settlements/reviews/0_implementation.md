# Review 0: implementation

## Target

aoe2 main at `3f30eccb1343853bf0f02b5921f86e6eb7607e3a` against `15a93342503582ea1e32f556ea1c51aae6a03d50`. Includes the camera, terrain, foundry art, projection, opponent decisions, trading, tests and specification in that range.

## Reviewers and coverage

Two independent local Codex reviewers inspected the committed changes. `review_art_157` checked the presentation and controls, including the packed assets. `review_opponent_157` checked decision making, movement, trade, persistence and tests. Both had repository access. The parent ran the game and gates. There was no external vendor review. Working tree and index were clean and unchanged across review.

## Reports

### Codex review_art_157

Approved with two minor observations. I reviewed the graphics and controls in 3f30eccb1343853bf0f02b5921f86e6eb7607e3a against 15a93342503582ea1e32f556ea1c51aae6a03d50. I found no blocking visual, fog, picking, lifecycle or packaging defect.

Minor documentation inconsistency. `design/spec-final.md:1057` and `src/input/voxelSelectionController.ts:428` still describe 4.8 screen pixels at boot. The four-iso-pixel rule remains correct. At 1920×1080, `src/input/voxelCameraController.ts:14` opens at 1.6875, making that radius 6.75 screen pixels. Qualify the example as applying at 1.2 zoom. The current-window reset in `src/app/bootstrap/dePlayHotkeys.ts:70` matches `design/spec-final.md:1060`.

Minor test gap. `tests/rendering/haulLoads.test.ts:17` and `tests/rendering/woodlots.test.ts:17` compare decoded meshes without supplying the optional finish key. Removing a shipped material range would pass these comparisons because `src/rendering/foundry/decodeArtwork.ts:181` skips the finish attribute, while the textured runtime supplies the key at `src/rendering/foundry/ModelBatch.ts:110`. Comparing the complete packed records would catch that drift. I regenerated both packs in memory and verified exact parsed JSON equality, including finishes, for all eight models.

The projection limits cargo to local returning villagers at `src/game/simulation/bridge/visibility.ts:193`. Fog reconstruction at `src/game/simulation/bridge/fogMemoryOps.ts:144` omits harvest stages. `src/rendering/foundry/WorldModels.ts:400` excludes smoke from hit ranges and suppresses hearths during damage and memory. `src/rendering/foundry/ModelBatch.ts:160` caches the finite quarry variants from `src/rendering/foundry/quarry.ts:11`. I inspected the retained opening, home and random half-cut woodline screenshots. Browser play, performance measurements and full gates remain with the coordinator.

### Codex review_opponent_157

Request changes on 3f30eccb1343853bf0f02b5921f86e6eb7607e3a against 15a93342503582ea1e32f556ea1c51aae6a03d50. This was a static review of the simulation, specification and tests. The integration owner runs the gates.

**Medium, blocking.** An isolated Market can prevent all cart production. `src/game/simulation/bridge/systems/aiTradePhase.ts:109–126` checks just the producer returned by `src/game/simulation/bridge/systems/aiSystemGating.ts:214–240`. With two empty Markets and only the higher ID connected to a partner, the lower ID wins every decision and training always returns early. With both connected and ample funds, the same code can queue four carts because `src/game/simulation/bridge/playerQueries.ts:119–122` counts only the selected queue. The per-building count predates this change. Filter available producers by route while preserving queue and ID order, and enforce the two-cart limit across the owner. Test both layouts by inspecting every queue before the first cart finishes.

**Medium, blocking.** An unpacked trebuchet firing at a trading partner can stop firing indefinitely. `src/game/simulation/bridge/systems/aiSystemAttackPhase.ts:62–66` accepts a walk to an alternative outside firing range. The trade redirect at lines 160–171 bypasses the wall branch's trebuchet exclusion. Reveal a distant Town Center through another soldier while a new cart starts trading. The replacement order stays active because `src/game/simulation/bridge/systems/attackCommandStep.ts:299–302` holds a stationary trebuchet in place. Test that it keeps firing unless an alternative is in range, including during unpacking.

**Minor.** If a wall cuts a cart off from every home while it stands beside a foreign Market, `src/game/simulation/bridge/tradeCommandStep.ts:97–107` clears its route, but `src/game/simulation/bridge/systems/aiTradePhase.ts:87–97` reissues it and treats that Market as profitable every decision. Check for a reachable home before assigning an idle cart and test closing and reopening the return path.

The ram and support candidates use enemy ownership, foundation state and footprint sight. The patrol derives destinations without reading survivor positions. I found no new cache invalidation or save-state defect. The pre-existing AI Market scan still considers unscouted Markets despite the general scouting language in `design/spec-final.md:544`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F0 | [Click radius](#codex-review_art_157) | Accepted. Opening zoom varies by desktop. | `8922029f15cc31ccc2ac09418b56cfac37e77b0d` gives both examples. |
| F1 | [Packed finishes](#codex-review_art_157) | Accepted. Compare the packed record as well as the decoded geometry. | `be9c0d255b07252f4ddcecfd4016d7dc9fce9cd2` covers all eight recipes. |
| F2 | [Market choice and pool limit](#codex-review_opponent_157) | Accepted. Both behaviours reproduced before the fix. | `c2090bd1d8d5441f5661a196b0579f609619557b` checks candidate exits and all home queues. |
| F3 | [Stationary attackers](#codex-review_opponent_157) | Accepted. The AI could replace a working order with one that never advances. | `a63354d66c4d45aaccba6acb57738cec457fe898` uses the movement rule of the command step. |
| F4 | [Cart stranded at a partner](#codex-review_opponent_157) | Accepted. It received four unusable orders over 95 ticks. | `4a1c89b57d17ad56813515e6f6b5aeabe1dd0abc` tests reopening the route through delivery. |

## Verification

The coordinator ran 75 pairs of in-game captures with pixel differences, a complete human-seat match and a gapless replay of 36,099 transitions, plus 30 paired Standard games. The repair runs passed 122, 79 and 83 simulation checks respectively. The two presentation changes passed 36 and 39 checks. The 173 architecture checks, typecheck and lint passed for each change.

## Round outcome

The original target required changes for F2 and F3. All five findings advanced to one integration check. The pre-existing difference between AI Market knowledge and the scouting requirement for human input is outside these fixes.
