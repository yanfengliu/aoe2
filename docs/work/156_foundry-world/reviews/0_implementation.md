# Review 0: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Some initial diffs were superseded before a patch was retained. The fingerprints and reconstructed reports below identify those inspections but cannot recover the earlier inputs. The final integration requires a separate review on preserved inputs.

## Reviewers and coverage

Codex review_ai checked computer openings, water and sparse update risks. Codex review_runtime checked frame ingestion and debug controls. Codex review_route checked route continuation and restoration. Each worked independently in the shared checkout.

## Reports

The following reports are the reviewers’ own accounts.

### review_ai — AI and sparse terrain implementation review

Reconstructed by the reviewer from the surviving assignment, follow-up and regression cases. The owner supplied the original 17-file digest. I no longer have the original message text, initial per-finding severity labels or exact probe logs. Reproduction details below use the corresponding regression cases.

I reviewed the working tree on `main` at base `73bb02632cd257be3f8cf084bdfb46e630952472`. The ordered SHA-256 was `9180996e92436ac94021c5bc5b29391ec4cbae2a769deb1c26aea306c9bb9e95`. My scope included Islands ferry routing, reachable construction approaches, builder reservation, build-order starvation, sparse terrain and fog updates, invalidation, cross-frame buffer ownership and recovery after a failed render build.

- **Ferry access through forest.** In `systems/aiFerryPhase.ts`, sharing an island and having a dry landing tile do not establish that an army can reach the beach or walk inland from it. On `ai-ferry-fixture`, surround the nearest destination beach on three sides with forest at x=19 and y=13 and 18, extending to x=21. Troops can disembark inside the pocket and still never reach the objective. The same problem at pickup can leave the transport waiting for stranded soldiers while another group can reach the sea. Filter candidate beaches by walkable access at each end and keep searching when the first group cannot board. Check that troops reach x<19 after unloading and that a reachable later group can cross.
- **Unfinished foundations can lose their only usable approach.** In `aiSitePlacement.ts` and `placementSearch.ts`, an isolated dry cell can count as working space after a proposed House takes the last approaches that builders can reach. Put a 2×2 foundation at (8,4), a House at (6,4) and an isolated spare cell at (9,3). The House covers both west approaches. A connected border around the House alone does not protect the foundation. Check for a surviving reachable working cell after placement even with one free neighbor. Keep searching for the fallback and test the case where a genuinely accessible third approach remains.
- **A civilization restriction can starve the build order.** In `systems/aiSystemBuildingPhase.ts`, a permanently unavailable Stable can repeatedly outrank an available Market. Rejecting it at placement leaves the AI selecting it again. Use the Castle Age military fixture without the Stable, Market, Siege Workshop or Monastery. Exclude permanently denied buildings when choosing both the next purchase and the savings target. Check the first admitted Stable or Market for a restricted civilization and a control that can build a Stable.

I reported no additional material issue in the builder-reservation or sparse terrain scope. The coverage was a bounded implementation review. I did not retain a patch of this uncommitted target.

The ordered 17-file manifest covers the following paths in the aoe2 working tree. From the repository root, use Bash or Zsh with brace expansion. The second SHA-256 hashes the lines printed by the first command, including filenames and newlines.

```sh
shasum -a 256 src/game/simulation/bridge/{aiSitePlacement,placementSearch,trainingMarketOps,systems/aiFerryPhase,systems/aiSystem,systems/aiSystemAttackPhase,systems/aiSystemBuildingPhase}.ts tests/simulation/{aiFerry,aiSealGuardFoundations,aiSiteSearch}.test.ts src/rendering/voxel/{aoeVoxelLaneBatches,aoeVoxelResources,aoeVoxelSnapshotDelta,aoeVoxelTerrain,aoeVoxelTerrainFrame}.ts tests/rendering/{aoeVoxelFogCache,aoeVoxelOpaqueDelta}.test.ts | shasum -a 256
```

### Codex (review_runtime)

I reconstructed this report from my original response in the review conversation and added the exact ordered scope. I reviewed the uncommitted changes in aoe2 on primary `main`. I retained no patch.

**R10 review — changes requested.** Base `73bb02632cd257be3f8cf084bdfb46e630952472` on primary `main`. The 20 paths in assignment order yielded `08848b6268ca56ce38ff31065e8d8d4628a5a8814ba3a821180fe5b0ceae610b` using `shasum -a 256 <ordered paths> | shasum -a 256`, unchanged across the review.

1. **Medium — a test-paused world can run while the text hook reports `paused: true`.** `src/app/bootstrap/browserTestTicks.ts:32–47,81–87`, `browserTestApi.ts:456–457`, `createApp.ts:150–160,374–375`. The test pause lives in a private WeakSet. Closing the menu, toggling F3 twice, or exiting replay can clear the bridge pause without clearing that set. I reproduced both player pause/resume and replay entry/exit with the real bridge, PauseControl, SessionRecorder and ReplayController. In both cases `isTestPaused()` remained true and the next `bridge.step(100)` advanced one tick. An explicit `advanceTime` then unexpectedly paused the world again. Compose independent pause reasons at the bridge or shared app boundary so player resume and replay restore preserve a test pause. Add a regression that waits for scheduled frames after menu close and replay exit, then verifies only an explicit test step advances the tick.
2. **Medium — a preexisting read-only client hook can abort startup and strand globals.** `src/app/bootstrap/browserTestApi.ts:276–293,455–463`, `createApp.ts:460–481`. A read-only `advanceTime` caused `installBrowserTestApi` to throw after publishing both `__AOE2_TEST__` and `render_game_to_text`. The disposer never reached the app’s cleanup list. Preserve globals the client has reserved, roll back partial installation on unexpected failure, and make each cleanup independent. Test non-writable properties and getter-only hooks.
3. **Low — overlapping hot replacements retain disposed worlds.** `src/app/bootstrap/browserTestApi.ts:266–293`. Each installed value holds a strong `previous` reference. A disposer that no longer owns the global returns without unlinking its entry. In ten install-new-then-dispose-old cycles, all three globals retained nine disposed predecessors apiece. The original API already had this pattern and the new hooks extend it. Unlink disposed entries while retaining the nearest live predecessor and test repeated overlapping replacements.

**Rendering checks passed in a small independent probe.** Across 82 deterministic frames varying fog, visible-list reuse, fresh terrain objects, terrain kinds and surf settings, the full recipe and accepted `RenderWorld` matrices, colors, animation channels and keys agreed through 92 sparse operations and 22 full puts. I found no material terrain, wave, delta or timing-ring issue. Read-only review and single-process probes only. I did not run browser, GPU, full gates or timing benchmarks.

The ordered scope and fingerprint command from the repository root follow.

```zsh
shasum -a 256 src/app/{AoeVoxelGameView.ts,frameTimings.ts,bootstrap/{browserGameText.ts,browserTestApi.ts,browserTestTicks.ts,createApp.ts}} src/ui/hud/{createHudController.ts,debugOverlay.ts} tests/app/{browserDiagnosticFrames.test.ts,browserGameHooks.test.ts,frameTimings.test.ts} tests/ui/debugOverlayPerformance.test.ts tests/browser/debug-performance.spec.ts src/rendering/voxel/{aoeVoxelLaneBatches,aoeVoxelResources,aoeVoxelSnapshotDelta,aoeVoxelTerrain,aoeVoxelTerrainFrame}.ts tests/rendering/{aoeVoxelFogCache,aoeVoxelOpaqueDelta}.test.ts | shasum -a 256
```

### Codex independent reviewer (review_route) — walk continuation

Reconstructed by the reviewer from the substantive report delivered in this session on 2026-12-12 UTC. The original was a message, and no separate report file or patch was retained by this reviewer. This review covers the uncommitted code identified below.

**Approve. No material findings** on `main` base `73bb02632cd257be3f8cf084bdfb46e630952472`. Reviewed `src/game/simulation/bridge/moveDestinationSearch.ts`, `src/game/simulation/bridge/movementPlanOps.ts`, and `tests/simulation/walkRouteDeterminism.test.ts` in that order. Concatenated SHA-256 was `27c3f71689ccf395a16d20e9f60b132077342fe3a4a30a4d307224980ab37bba`.

The fingerprint is reproducible from the reviewed aoe2 files with this command.

```sh
cat src/game/simulation/bridge/moveDestinationSearch.ts src/game/simulation/bridge/movementPlanOps.ts tests/simulation/walkRouteDeterminism.test.ts | shasum -a 256
```

- The fractional tie order at `moveDestinationSearch.ts:208–239` preserves integer shortest-path priority. Exhaustive independent BFS on every 4×3 topology and every start/target pair matched all 589,824 routes and 1,335,940 suffix and cached-step checks. This included 294,912 blocked starts and 360,028 fallback destinations.
- Cache validation at `moveDestinationSearch.ts:274–307` receives the production revision at `wirePreSeedOps.ts:283–286`. Another 20,000 warm/cold comparisons matched through topology changes, world swaps, owner/type changes, target mutations and displacement.
- On sealed Islands, reloading JSON every 13 ticks from 13140 gave 36 restores, 27,926 matching unit samples and equal full world snapshots through 13600. The transport matched at `(34,6)` at tick 13142. An independent `SessionReplayer.selfCheck()` through 13230 covered all five intervals including 13140–13170. Five grass-map recorder runs covering the short reproduction in `docs/learning/defect-register.md:245` checked 85 more segments without skips or divergences.
- Supplied CPU profiles show inclusive movement search share falling from 5.3% to 0.3% in that Islands window. The divided-map probe reports 393,553 versus 5,529 passability reads. Any structural revision still invalidates outstanding paths globally, so these figures apply to the measured workloads.

The original legacy long-walk instrument was unavailable. Same-build replay checks do not establish historical recording parity. I made no file changes and ran no gates or browser tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F0 | [Blocked ferry landings](#reports) | Accepted. Passable land can be disconnected. | Check both shores and access inland. |
| F1 | [Lost construction access](#reports) | Accepted. A spare dry tile is insufficient. | Retain a reachable builder. |
| F2 | [Unavailable buildings](#reports) | Accepted. Permanently unavailable choices stalled other construction. | Filter unavailable choices. |
| F3 | [Automation pause ownership](#reports) | Accepted. One controller could resume the other. | Track pause owners separately. |
| F4 | [Read-only globals](#reports) | Accepted. A host may already publish these names. | Guard property replacement and rollback. |
| F5 | [Disposed debug owners](#reports) | Accepted. Hot replacement could retain old sessions. | Keep ownership and teardown coupled. |

## Verification

See each probe below its reviewer heading. Walk suffixes passed exhaustive small-map enumeration. AI and runtime controls needed corrections.

## Round outcome

Movement continuation passed. Recheck the six findings and independently exercise historical files.
