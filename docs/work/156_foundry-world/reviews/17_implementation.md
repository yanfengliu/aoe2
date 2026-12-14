# Review 17: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/whole12.patch` has SHA-256 `a07707157f7deecd93471d788961568d3df030cfe758668eb926d6fce45a4447`.

## Reviewers and coverage

Codex review_whole checked the five repairs from round 15 and the new tests.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_whole

**Changes requested on the remaining replay-to-live case in finding 1.** Findings 2–5 are resolved in the inspected code. Bounded R10 follow-up on `whole12.patch` SHA-256 `a07707157f7deecd93471d788961568d3df030cfe758668eb926d6fce45a4447`, base `73bb02632cd257be3f8cf084bdfb46e630952472`.

1. **Partly resolved, medium residual.** The hold in `src/app/bootstrap/createApp.ts:240–259` now protects recorder attachment. The delayed startup and live menu cases have direct tests in `tests/app/browserPauseOwnership.test.ts:90–119` and `tests/browser/loaded-orders.spec.ts:5–64`. One path still releases an order behind the menu. With F3 off, enter replay, use the menu button and restore a save containing a parked order. `src/app/bootstrap/liveClock.ts:19` ignores the menu pause during replay. `src/ui/hud/saveLoadPanel.ts:204–258` permits Restore and closes only the Load subpanel. `src/app/bootstrap/replaceBridgeForLoad.ts:12–19` exits replay, then the incoming world loses its only pause when recording becomes ready. The order can now be recorded, but executes before Resume. Acquire the menu pause after replay exit if the game menu is still open. Extend the held-tick and single-submission test to this path. The replay test at `browserPauseOwnership.test.ts:183–203` closes the menu first.
2. **Resolved.** `src/game/simulation/bridge/systems/aiFerryPhase.ts:194–212`, `aiSystem.ts:232–245` and `aiPurchases.ts:212–233` protect the House and ferry budget across decisions and competing orders, including count-only sales. `tests/simulation/aiFerry.test.ts:221–278` covers the exact 120-wood sale, a competing cart, rebuilding through a ship order and housing.
3. **Resolved.** `aiFerryPhase.ts:179–181,229–238,249–257` uses the soldier's passability from objective approaches and pickup, including a fully boarded force. `aiFerry.test.ts:77–125` covers forest, gold on grass, embarkation across a save and gate ownership.
4. **Resolved.** `src/rendering/foundry/modelSelection.ts:186–191` uses a neutral remembered frame, as documented at `design/spec-final.md:2109`. `tests/rendering/foundryRegions.test.ts:54–85` checks both null and supplied HP in memory alongside the live stages.
5. **Resolved.** `src/game/simulation/bridge/aiSitePlacement.ts:184–195,213–215` retains the builder predicate even without open projects. `tests/simulation/aiSealGuardFoundations.test.ts:124–161` checks the completed-project variant and actual path length.

**Limits.** Static inspection of the five repairs and test sources only. I verified the patch and base hashes and matched revised source files to patch blob IDs. I did not execute tests, browser scenarios, builds or gates. The residual is a source trace. No checkout files changed.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F45 | [Menu during replay load](#reports) | Accepted. The menu can already be open when a live clock takes ownership. | Test both live and replay entry paths. Restore the menu hold if the menu is still open when the live game is installed. |

## Verification

The replay path in loaded-orders.spec.ts reproduced the issue. After the repair, all three cases passed. An interactive recording of the paused order kept 200 food at tick 0 on reload and spent 50 food once after resuming.

## Round outcome

F41–F44 approved in the recheck. F40 and F45 have direct browser regressions. This closes the bounded review.
