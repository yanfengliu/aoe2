# Review 1: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Some initial diffs were superseded before a patch was retained. The fingerprints and reconstructed reports below identify those inspections but cannot recover the earlier inputs. The final integration requires a separate review on preserved inputs.

## Reviewers and coverage

Codex review_pause exercised command boundaries, snapshots, recording, replay and forks in the local engine. File lists and limits follow.

## Reports

The following reports are the reviewers’ own accounts.

### /root/review_pause

**R10 review of work 155 — five material findings, all reproduced.** Base `73bb02632cd257be3f8cf084bdfb46e630952472`. Implementation SHA-256 `e0b802211f0e086dc3a9afa9fbcd127acb88e21f56803040d251070a84da3714` covers the C-sorted `shasum -a 256` manifest of changed and untracked `src/game` files excluding `/ai[A-Z]|/placementSearch.ts`, plus `scripts/playtest-self-improve-lib.mjs`.

1. **High — recorded diffs retain consumed orders.** `humanCommandBoundary.ts:85–93,135–138`, `tier3SyncSystem.ts:154`. The engine clears dirty keys at tick start. Publishing `[]` before stepping means the recorded diff omits the retirement. With a move parked in an initial or intermediate checkpoint and no snapshot at the following tick, `snapshotAtTick` still contained the move. Live serialization and `openAt` showed `[]`, and `selfCheck()` passed. A move canceling a monk’s active conversion also left the old task in the folded snapshot. Republish changed slots during the following tick’s output, preserving legacy omissions. Assert folded, simulated and live snapshots agree between checkpoints, including a canceled monk task.

2. **High — active recording exports drop paused orders.** `RecordingService.ts:350–353,366–370`. Start recording, issue a paused move, then read `bundle()` or `exportBundle()` before stopping. Both replayed with zero pending orders at tick 0 and again at tick 1 after an earlier stance command. Both methods read the previous sink snapshots. Include a detached current checkpoint when pending orders exist, coalescing same-tick snapshots. `loadCurrentSession.ts:33`, `loadPriorSession.ts:50` and `replayLoadDialog.ts:134` also prevent opening a no-step recording containing only parked input. Test both exports and allow that exact snapshot without enabling forward playback.

3. **High — reentrant bridge steps and saves escape the guard during execution.** `commandTransfer.ts:10–23`, `createSimulationBridge.ts:298–338`, `saveGameOps.ts:55–58`. From the first `onCommandExecution` of two waypoints, `saveGame()` returned a tick-0 snapshot containing only the first move and an empty FIFO. From `onDiff`, admitting a move then catching a nested `bridge.step(100)` error caused the outer `step(100)` to run **two ticks**. The nested call had already consumed the order and increased the accumulator. Reject nested bridge stepping before accumulator mutation and guard public save/input during unfinished execution. Keep the recorder’s ordinary post-output snapshots working.

4. **Medium — legitimate counterfactual forks fail.** `createReplayAdvance.ts:36–45,48–54`. Forking at a parked initial move and dropping or replacing it produced a synthetic bundle rejected on reopening because the original checkpoint still contains the move. Forking earlier and replacing a stance with deletion of the actor threw on a subsequent checkpoint’s forced readmission. The ordinary engine fork recorded the expected `unit_not_found` rejection. Give counterfactual continuations a separate path that respects substitutions and later rejection while retaining strict original-recording checks. Test drop, replace, and a later now-ineligible actor.

5. **Medium — terminal admission checks differ across playback and scrub.** `createReplayAdvance.ts:29–33,48–54`, `humanCommandBoundary.ts:147–158`, `ReplayController.ts:174–177,272–277`. A terminal move changed to `unitId=99999` passed `scrubTo(1)` but threw during playback after advancing the world to 1 while displaying 0. In the militia fixture, changing the actor to owner 2 passed `selfCheck()` and moved that opponent on live resume. Preflight noninitial parked inputs consistently before accepting an exact checkpoint, including human actor eligibility beyond generic engine precheck. Preserve stale initial-save rejection semantics.

**Clean evidence.** Serial in-memory Node probes verified repeated detached JSON saves, human FIFO before AI, accepted-only automatic order eviction, partial-tick retention, one late rejection, `onCommandResult` save rejection, malformed schema-3 rejection, legacy live upgrade and replay omission. The base revision’s actual schema predicate accepted 1/2 and rejected 3. No files changed, external transfers or full gates.

#### Review scope and provenance

I reconstructed this report from my original in-session handoff and recorded tool results. The scope and fingerprint details below supplement that handoff. I retained no patch or separate copy of the reviewed source. The digest identifies the reviewed bytes but cannot recover them.

I independently reviewed the uncommitted implementation in the aoe2 primary checkout on main against work 155’s design and plan. I read the facade, simulation, recording and replay paths, the installed civ-engine implementation, and the focused tests. I excluded concurrent AI, rendering, graphics and CI work except where it touched the command boundary. I ran local probes only. No browser, external reviewer or hosted check was used. The test files were still being finished separately and are outside the implementation digest.

The original fingerprint recipe used repository-relative paths from that working tree. Its 34 implementation files are listed below.

```sh
{
  git diff --name-only 73bb02632cd257be3f8cf084bdfb46e630952472 -- src/game scripts/playtest-self-improve-lib.mjs
  git ls-files --others --exclude-standard -- src/game
} | grep -Ev '/ai[A-Z]|/placementSearch.ts' | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
```

```text
scripts/playtest-self-improve-lib.mjs
src/game/recording/RecordingService.ts
src/game/replay/ReplayController.ts
src/game/replay/createReplayAdvance.ts
src/game/replay/replayControllerHelpers.ts
src/game/simulation/bridge/bootScenarioOrLoad.ts
src/game/simulation/bridge/bridgeStateSerialize.ts
src/game/simulation/bridge/createWorldResult.ts
src/game/simulation/bridge/debugSnapshotOps.ts
src/game/simulation/bridge/gatherCommandOps.ts
src/game/simulation/bridge/humanCommandBoundary.ts
src/game/simulation/bridge/humanCommandCodec.ts
src/game/simulation/bridge/humanInputOps.ts
src/game/simulation/bridge/hydrateFromWorldState.ts
src/game/simulation/bridge/monkTaskOps.ts
src/game/simulation/bridge/pendingCommandQuery.ts
src/game/simulation/bridge/placementOps.ts
src/game/simulation/bridge/registerBridgeSystems.ts
src/game/simulation/bridge/saveGameOps.ts
src/game/simulation/bridge/sheepCommandOps.ts
src/game/simulation/bridge/systems/replayPendingCommandDrainSystem.ts
src/game/simulation/bridge/trainingMarketOps.ts
src/game/simulation/bridge/tributeOps.ts
src/game/simulation/bridge/unitCommandOps.ts
src/game/simulation/bridge/wireBridgeOps.ts
src/game/simulation/bridge/wirePostSeedOps.ts
src/game/simulation/bridge/wirePreSeedOps.ts
src/game/simulation/commandTransfer.ts
src/game/simulation/createSimulationBridge.ts
src/game/simulation/createSimulationBridgeOptions.ts
src/game/simulation/prototypeEconomyRules.ts
src/game/simulation/replay/createReplayWorldOnly.ts
src/game/simulation/saveSchema.ts
src/game/simulation/types.ts
```

I also inspected the new test files `tests/architecture/humanCommandBoundary.test.ts`, `tests/replay/pausedReplayCheckpoints.test.ts`, `tests/replay/pendingHumanCommands.test.ts`, `tests/simulation/humanOrderFacades.test.ts` and `tests/simulation/pendingHumanCommands.test.ts`. Their combined SHA-256 in that order, using `shasum -a 256 <paths> | shasum -a 256`, was `e7d51090feaff148f531e3c1ee54b687243825a038c4cb1c2cc6761632cababc` at the final read.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F0 | [Stale consumed queue](#reports) | Accepted. The engine clears dirty keys at tick entry. | Mark the boundary in the recordable tick. |
| F1 | [Active export](#reports) | Accepted. A parked order could disappear. | Include terminal intent in a detached export. |
| F2 | [Reentrant save and step](#reports) | Accepted. Execution was outside the guard. | Guard the entire execution boundary. |
| F3 | [Counterfactual fork](#reports) | Accepted. A legitimate branch may replace a move. | Validate against the fork’s actual commands. |
| F4 | [Terminal admission](#reports) | Accepted. Direct and scrub paths differed. | Apply a shared admission policy. |

## Verification

The reviewer reproduced all five. The targeted regression run reproduced 19 failing cases before correction and passed 230 after correction.

## Round outcome

Return the command and replay lifecycle to the reviewer.
