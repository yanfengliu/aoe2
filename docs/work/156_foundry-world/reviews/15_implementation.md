# Review 15: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/whole11.patch` has SHA-256 `50872c912744ba3aa478cdd45fb4084e3f830e1eb7c933446120a64fddbc3c08`.

## Reviewers and coverage

Codex review_whole checked the integrated 155 and 156 changes and their boundary conditions.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_whole

**Changes requested** on the proposed 155/156 integration, base `73bb02632cd257be3f8cf084bdfb46e630952472`, patch `whole11.patch` SHA-256 `50872c912744ba3aa478cdd45fb4084e3f830e1eb7c933446120a64fddbc3c08`. I verified the patch hash and matched the original working files to its Git blob IDs before reviewing. Findings and line numbers refer to that snapshot.

1. **High — a restored order can execute behind the menu and escape the recording.** `src/app/bootstrap/createApp.ts:274–289` installs the newly loaded, unpaused bridge before rebuilding the recording stack. Disposal calls the shared `pauseControl.resume()` against that new bridge at lines 247–258. The animation loop steps it at `src/app/AoeVoxelGameView.ts:385–399`. The previous recording still has to finish and the new one waits for storage before connecting at `src/game/recording/RecordingService.ts:278–294`. A delayed storage operation leaves enough time to drain the restored queue before recording starts. Even after connection the menu remains open because `src/ui/hud/saveLoadPanel.ts:257–258` closes only the Load subpanel. The browser test at `tests/browser/game-combat-and-meta-meta.spec.ts:245–260` explicitly permits time to pass while the Load button still has focus. Hold the incoming world paused through attachment and honor the menu and prior player pause independently of teardown. Test a saved, paused train or move through real Restore, delay recorder attachment, verify exact tick and pending queue across rendered frames, then resume and verify one recorded submission. This is a source-traced risk. I did not run a browser.

2. **High — a crossing can consume its own reserve.** `src/game/simulation/bridge/systems/aiFerryPhase.ts:185–203` returns a funding flag while waiting to buy the Dock or ship. In `systems/aiSystem.ts:231–237` that flag only suppresses ordinary construction. Production can still sell the earmarked wood, including via `systems/aiTownCenterPhase.ts:112–123`, which submits the trade with `countOnly`. I loaded `ai-ferry-train-fixture` with an owner 2 Market at (38,12), an Archery Range at (41,11), 120 wood and otherwise unchanged resources. Add the two building components and positions under maintenance before saving, then set wood via the codec as in `tests/simulation/aiFerry.test.ts:157–167`, without Shipwright. The first decision queued `sell-wood` and one villager. By tick 5 wood had fallen to 20, gold was 170 and the Dock queue was empty. Removing the range left wood at 120. Carry the owner's actual ferry reserve through all competing purchases, preserving a necessary House, and test the sale and the succeeding ship purchase.

3. **High — a terrain-only landing can strand the entire army.** `src/game/simulation/bridge/systems/aiFerryPhase.ts:218–240` floods to the objective and pickup with `isLandCell`. The predicate wired at `src/game/simulation/bridge/wireBridgeOps.ts:339` checks only terrain. `bridge/cellPassability.ts:198–204,249–269` distinguishes that from the walker's check for resources, structures and gates. I repeated the U-shaped enclosure from `tests/simulation/aiFerry.test.ts:42–55` with gold mines on grass replacing the forest, then saved and loaded. Each mine was a neutral resource with amount and maxAmount 800. Both militia stayed idle at (21,15) at ticks 80, 160, 240, 320 and 340. Opening just (19,15) put both west of the barrier and attacking by tick 160. Flood with the army's passability from usable approaches to the target footprint, including when the whole group is aboard. Keep the forest test and add a structural blocker case.

4. **Medium — remembered construction always reverts to the earliest stage.** `src/rendering/foundry/modelSelection.ts:186–190` treats missing health as zero progress. `src/game/simulation/bridge/systems/fogMemorySystem.ts:169–181` records the construction variant without stage or HP and `bridge/fogMemoryOps.ts:161–162` explicitly returns null for both HP fields. A visible hoist therefore turns back into stakes as soon as sight is lost. `tests/rendering/foundryRegions.test.ts:54–62` changes the memory flag on a live view that still has HP. Test real memory-shaped input. Preserve the last observed stage if the format supports it, or explicitly describe and use a neutral site without a progress estimate. Avoid consulting hidden state.

5. **Lower exposure — an existing gate is protected only while a project has open approaches.** `src/game/simulation/bridge/aiSitePlacement.ts:211` drops the builder-specific passability predicate when the project list is empty. The neutral flood at `bridge/placementSearch.ts:120–136` cannot see that gate. I repeated the one-gate layout in `tests/simulation/aiSealGuardFoundations.test.ts:124–160`. With the project it picked (0,4), and with `unfinishedSites: () => []` the same search picked (4,4), closing the only route through (6,4). Preserve gate access independently of unfinished work or qualify the broader guarantee. This has limited exposure since normal AI build orders omit gates.

**Coverage and limits.** I traced the offline art and runtime model selection, batched meshes, posed hit surfaces, shadow switching, fog and minimap caches, command admission and tick transfer, save/load, replay checkpoints, debug counters, AI and map setup. The credits list 46 Form Foundry recipes and 42 Polyfork sources. The paired site images and supplied raid, unit and building views show a substantial visible improvement in architecture, materials, figures, animals, ore and role recognition. A small generator check found no starting footprint overlaps or non-fish water spawns across the 54 larger menu openings. The ferry and gate cases above used small in-memory reproductions. I did not run builds, gates, the browser, network checks, the full map-control corpus or a performance benchmark. The media evidence cannot establish frame rate or replay parity. Separate review covers detailed recording I/O and the inspector. No checkout changes.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F40 | [Commands during a load](#reports) | Accepted. Pending commands can escape the new recording. | Hold the new clock through recorder attachment and re-evaluate pause ownership. |
| F41 | [Crossing reserve](#reports) | Accepted. Spending after the crossing decision can prevent a launch. | Protect the wood needed by the dock and ship when buying upgrades and troops. |
| F42 | [Coastal access](#reports) | Accepted. Terrain alone does not show whether a soldier can reach a pickup or leave a landing. | Use unit passability for the path to the beach and to accessible approaches at the destination. |
| F43 | [Remembered construction](#reports) | Accepted. A missing health reading is insufficient to infer progress. | A remembered unfinished building gets a neutral framed stage. |
| F44 | [Gate obstruction](#reports) | Accepted. Even a builder with no other open job must retain access. | Preserve access to existing gates with and without other jobs in progress. |

## Verification

Added deterministic save and recorder checks, focused ferry, access and placement tests and regional rendering checks. Replayed an eight-player Islands match through tick 24000 to check the resulting traffic.

## Round outcome

Round 17 checks these five repairs. The load issue also concerns work 155.
