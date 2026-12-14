# Review 1: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/round3.patch` has SHA-256 `81bd2de740a2c86aa3d181f82200234be1ca8cd7b5f7069f553729e3f8003f2b`.

Some initial diffs were superseded before a patch was retained. The fingerprints and reconstructed reports below identify those inspections but cannot recover the earlier inputs. The final integration requires a separate review on preserved inputs.

## Reviewers and coverage

Codex review_ai checked landings, buildings and connectivity. Codex review_runtime checked pause and global hook repairs. Codex review_route exported and replayed actual recordings from the preserved baseline.

## Reports

The following reports are the reviewers’ own accounts.

### review_ai — AI follow-up review

Reconstructed by the reviewer from the earlier recheck, the retained digest and the direct reproduction used for the next round. The original message text is unavailable.

The working tree on `main` at base `73bb02632cd257be3f8cf084bdfb46e630952472` had ordered SHA-256 `22b08e08e4df3aacd48f37fe2a73cfbd82256349169078d9376c3628a1d5928f`. I rechecked the three AI issues, including forest-enclosed beaches and reachable groups, spare approaches to unfinished projects and the restricted-civilization build fallback. The terrain files remained in the manifest for continuity. This recheck excluded the independently tracked movement-cache tie after hydrating altered Islands terrain. The owner reported 43 targeted tests passing.

The original cases were addressed. I found one further access issue.

**P2 — A House can block the only owned gate to an unfinished project.** In `placementSearch.ts`, `placementKeepsGroundConnected` can skip the builder's connectivity check when the proposed building covers no working cell directly. The neutral passability check cannot see an owned gate. It can therefore approve a placement which leaves the builder no path through the wall.

On a 10×10 grid, put the builder at (2,4), a 2×2 unfinished project at (8,4) and a wall at x=6. Leave x=7 open and give the builder passage at (6,4). Search from (6,4) with only House anchors (4,4) and (0,4) allowed. The near House covers no working cell at x=7. It cuts the five-step path to the project, yet the search accepts it. The fallback at (0,4) preserves all five steps. With a second owned gate at (6,7) the near House is valid and the path takes ten steps.

Check the builder's border when an owned gate adds a neighbor, including when the neutral border has only one cell. Keep the neutral connectivity guard and allow a real alternate route. Test both gate layouts using an independent walk to the project after placement.

I did not retain a patch of this uncommitted target.

The ordered 18-file manifest covers the following paths in the aoe2 working tree. From the repository root, use Bash or Zsh with brace expansion. The second SHA-256 hashes the lines printed by the first command, including filenames and newlines.

```sh
shasum -a 256 src/game/simulation/bridge/{aiSitePlacement,placementSearch,trainingMarketOps,systems/aiFerryPhase,systems/aiSystem,systems/aiSystemAttackPhase,systems/aiSystemBuildingPhase}.ts tests/simulation/{aiFerry,aiSealGuardFoundations,aiSiteSearch}.test.ts src/rendering/voxel/{aoeVoxelLaneBatches,aoeVoxelResources,aoeVoxelSnapshotDelta,aoeVoxelTerrain,aoeVoxelTerrainFrame}.ts tests/rendering/{aoeVoxelFogCache,aoeVoxelOpaqueDelta}.test.ts src/game/simulation/bridge/aiWalkableGround.ts | shasum -a 256
```

### Codex (review_runtime)

I reconstructed this report from my original response in the review conversation and added the exact ordered scope. I reviewed the uncommitted fixes in aoe2 on primary `main`. I retained no patch.

All three original findings are resolved. **No release blocker in the corrections.** Base `73bb02632cd257be3f8cf084bdfb46e630952472`. Eight-file SHA-256 in assignment order, using `shasum -a 256 <paths> | shasum -a 256`, was `a93806d830ad8a89cbfa7605c1fcbcecc4534473c84bf5b79ea9b2a30869fd11`.

Single-process probes verified test pause after player resume and replay exit, player pause after automation resume, read-only and accessor hooks, rollback after partial publication, and ten overlapping HMR replacements with no disposed owners retained.

One pre-existing edge remains at `createApp.ts:145–159,440–441,458–460`. Calling `pauseControl.pause()` **during** a replay, then exiting, left the text reporting `paused: true` while the next live step advanced one tick. Guarding live pause controls during replay would keep the saved player state consistent. I exercised the control directly. I did not run a browser or full gates.

The ordered scope and fingerprint command from the repository root follow.

```zsh
shasum -a 256 src/app/bootstrap/{browserTestApi.ts,browserTestGlobals.ts,browserTestTicks.ts,createApp.ts} src/game/control/PauseControl.ts tests/app/{browserGlobalOwnership.test.ts,browserPauseOwnership.test.ts} tests/browser/debug-performance.spec.ts | shasum -a 256
```

### Codex independent reviewer (review_route) — historical compatibility

Reconstructed by the reviewer from the substantive report and supporting results delivered in this session on 2026-12-12 UTC. The original was a message, and no separate report file or patch was retained by this reviewer. This was a bounded follow-up on historical recordings and saves, before any compatibility repair.

**P2 historical compatibility finding.** On aoe2 `73bb02632cd257be3f8cf084bdfb46e630952472` plus the reviewed changes, all five genuine v0.3.283 recordings opened. Four failed `SessionReplayer.selfCheck()` on unit positions. Events, executions and coverage were complete. The straight control passed.

| Old recording | Current playback | Scrub to same tick |
|---|---|---|
| Diagonal, tick 40 | (28,11) | (29,12) |
| Pocket, tick 18 | (2,4) | (3,3) |
| Open map, tick 70 | (2,24) | (6,28) |
| Pocket after checkpoint 1000, tick 1010 | (2,4) | (3,3) |

Removing only the custom heuristic at `moveDestinationSearch.ts:233` in a memory-only control restored all five exports across six segments. For a narrow compatibility fix, use the legacy replay distinction at `createReplayWorldOnly.ts:22–24` to request the old tie order only for replay worlds lacking `aoe2.pendingHumanCommands`. Keep modern movement for live save upgrades and new recordings. Retain strict checks and identify any remaining historical divergence explicitly. The old algorithm itself disagrees after a synthetic checkpoint immediately after crossing a cell at tick 9.

The existing policy permits historical changes under updated rules (`design/spec-final.md:687,1172,2169`, `docs/changelog.md:253`). `ReplayController.ts:393–405` currently opens a bundle without running `selfCheck`. Opening alone cannot certify integrity.

All five schema-2 saves restored their units, transforms and orders and upgraded cleanly to schema 3. New recordings made after those loads passed all 30 segments with zero skips.

Samples, scripts and results in `/private/tmp/aoe2-compat-73bb0263` came from disposable contexts in one headless Chromium instance. The browser is closed. No checkout changes.

**Scope and fingerprint recipe.** I verified the preserved production JavaScript response against the baseline file, then used the game's HUD Save Game and Prior Sessions export controls. The five exports were bundle schema 1, engine 2.9.0. The current-source checks used the production parser, controller, replay advance, replay world factory and live bridge through tsx. An additional control substituting just the base commit's `moveDestinationSearch.ts` in memory passed all six genuine intervals. The extra checkpoint was inserted into a separate copy using `snapshotAtTick`. At tick 17 the base algorithm took the scout to (3,3) in continuous play and (2,4) after that checkpoint. The new solver reached (2,4) both ways, which still differs from the recording.

Run the following from the reviewed aoe2 tree to fingerprint the original browser entry point and the inspected uncommitted source files individually, in order.

```sh
shasum -a 256 tmp/baseline/dist/assets/index-DefNDxU1.js src/game/simulation/bridge/moveDestinationSearch.ts src/game/replay/ReplayController.ts src/game/replay/createReplayAdvance.ts src/game/simulation/replay/createReplayWorldOnly.ts
```

| File | SHA-256 |
|---|---|
| `index-DefNDxU1.js` | `53a931cc851d1c084290be16208360479eee57ab945f0525e16cf56ce2a9427f` |
| `moveDestinationSearch.ts` | `36f7995cac56e23a66745986b457f9e3ec974824742484f22ae79fad30d139f0` |
| `ReplayController.ts` | `ba191ae067d01431275a824763216ee0be6883dc0fbcf36466e6a19d58b06198` |
| `createReplayAdvance.ts` | `ad5330ccb27c63ce86baa07ef8990f01a9fae7de8c9fb78c787299f20f0ea5fb` |
| `createReplayWorldOnly.ts` | `6c1af7d32551a55384df26bd5b3598ddc4dea72d2b253325e1de8ceb49700a74` |

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F0 | [Blocked ferry landings](#reports) | Resolved in the accessible-shore probes. | Keep beach and inland tests. |
| F1 | [Lost construction access](#reports) | Addressed for ordinary dry cells. A gate exposed another case. | See F6. |
| F2 | [Unavailable buildings](#reports) | Resolved. Legal projects advance. | Retain civilization control. |
| F3 | [Automation pause ownership](#reports) | Addressed for independent pause owners. | See F7 for replay interaction. |
| F4 | [Read-only globals](#reports) | Resolved under accessor and partial-install probes. | Keep rollback tests. |
| F5 | [Disposed debug owners](#reports) | Resolved in repeated reloads. | Keep disposal tests. |
| F6 | [Closure of the only friendly gate](#reports) | Accepted. A gate can be a builder’s only route. | Include owned gates in connectivity. |
| F7 | [Live pause during replay](#reports) | Accepted. The debug report contradicted the following tick. | Fence live pause across replay. |
| F8 | [Legacy route divergence](#reports) | Accepted. Four of five genuine files diverged. | Keep the historical walk policy for pre-queue playback only. |

## Verification

The independent reviewers retested the original defects. The broader round3 patch preserves the later integration before the historical repair. The earlier inspections are identified in the reports.

## Round outcome

Three corrections needed a further review.
