# Review 2: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/round3.patch` has SHA-256 `81bd2de740a2c86aa3d181f82200234be1ca8cd7b5f7069f553729e3f8003f2b`.

Local review input `tmp/foundry-review/legacy.patch` has SHA-256 `3cb9977f4cc3d761c8f9600e5675c2112c51e6db3fa0d27e06aaaef701a4cebd`.

Some initial diffs were superseded before a patch was retained. The fingerprints and reconstructed reports below identify those inspections but cannot recover the earlier inputs. The final integration requires a separate review on preserved inputs.

## Reviewers and coverage

Codex review_ai, review_runtime and review_route revisited the three outstanding cases in isolation. The route reviewer exercised earlier genuine exports and a synthetic negative control.

## Reports

The following reports are the reviewers’ own accounts.

### review_ai — owned-gate recheck

Original closing report with paths shortened to repository-relative references. The scope and fingerprint recipe follow.

**Owned-gate P2 resolved.** No material findings in `placementSearch.ts` lines 119–145 or the three regression cases in `aiSealGuardFoundations.test.ts` lines 124–161. Direct probes confirmed that one gate forces the fallback at `(0,4)`, preserving the five-step route. Two gates allow `(4,4)` with a ten-step route.

Base `73bb02632cd257be3f8cf084bdfb46e630952472`. Same ordered 18-file SHA-256 `b13c73cd61dc5bfbbf685734f615f4afa2e42c4d4eca7691ba5fed140e8f317e`. Verified only the two stated files changed. No edits or full suites.

The recheck covered the owned-gate repair and regression cases. I reran both layouts against the working tree using the placement search and `walkToSite`. The single-gate near placement yielded no route, while the fallback retained the five-step route. Substituting the previous two file digests into the new manifest reproduced the previous round's hash. I did not retain a patch of this uncommitted target.

The ordered 18-file manifest covers the following paths in the aoe2 working tree. From the repository root, use Bash or Zsh with brace expansion. The second SHA-256 hashes the lines printed by the first command, including filenames and newlines.

```sh
shasum -a 256 src/game/simulation/bridge/{aiSitePlacement,placementSearch,trainingMarketOps,systems/aiFerryPhase,systems/aiSystem,systems/aiSystemAttackPhase,systems/aiSystemBuildingPhase}.ts tests/simulation/{aiFerry,aiSealGuardFoundations,aiSiteSearch}.test.ts src/rendering/voxel/{aoeVoxelLaneBatches,aoeVoxelResources,aoeVoxelSnapshotDelta,aoeVoxelTerrain,aoeVoxelTerrainFrame}.ts tests/rendering/{aoeVoxelFogCache,aoeVoxelOpaqueDelta}.test.ts src/game/simulation/bridge/aiWalkableGround.ts | shasum -a 256
```

### Codex (review_runtime)

I reconstructed this report from my original response in the review conversation and added the exact ordered scope. I reviewed the uncommitted F3 and pause ownership follow-up in aoe2 on primary `main`. I retained no patch.

**No remaining pause findings or release blockers.** Base `73bb02632cd257be3f8cf084bdfb46e630952472`. Three-file SHA-256 in assignment order was `32fa28bc7a3ff150e19e7dbeb7c2b1d72b8e46bc46eb18017e6ab5f509fd2c06`, unchanged before and after the check.

An independent probe ran the actual `createApp` pause wiring with a real bridge, recorder, replay controller and browser hooks. All four player/test pause combinations survived replay controls and exit. Scheduled steps, explicit steps and the text indicator agreed. I used a stand-in view and did not run browser tests or gates.

The ordered scope and fingerprint command from the repository root follow.

```zsh
shasum -a 256 src/app/bootstrap/createApp.ts tests/app/browserPauseOwnership.test.ts tests/browser/debug-performance.spec.ts | shasum -a 256
```

### Codex independent reviewer (review_route) — historical walk repair

**Approve the scoped repair.** The earlier P2 divergence in the five original v0.3.283 HUD exports is resolved. I found no additional material issue in the repair.

The target was the uncommitted aoe2 change on `main` base `73bb02632cd257be3f8cf084bdfb46e630952472`. The following command over the reviewed files returned SHA-256 `82f2ec155c986175922f8470a80883ac2c695ee5bea42cfe5971eedda5344f6f` both before and after the probes.

```sh
cat src/game/simulation/bridge/moveDestinationSearch.ts src/game/simulation/bridge/movementPlanOps.ts src/game/simulation/bridge/wireBridgeOps.ts src/game/simulation/bridge/wirePreSeedOps.ts tests/replay/legacyWalkRoute.test.ts | shasum -a 256
```

- `createReplayWorldOnly.ts:22–29` maps recordings without the human order slot to schema 2. `wireBridgeOps.ts:107` requires both replay mode and schema 2. `wirePreSeedOps.ts:281` passes the flag into the movement planner, and `moveDestinationSearch.ts:235` uses the engine's default tie order only in that case. A live load uses live mode at `createSimulationBridge.ts:156`.
- I reran the prior export probes against the new source. All six intervals of the five genuine recordings passed `SessionReplayer.selfCheck()` with complete coverage, no skips and no state, event or execution divergences. Normal playback matched the recorded mover's position and transform on every tick. Scrubbing to each end tick produced the same serialized world as normal playback. All five schema-2 saves retained their active orders and resumed consistently after a schema-3 save and reload. New recordings from those loads passed all 30 segments.
- I compared the fixture reconstruction at `tests/replay/legacyWalkRoute.test.ts:39–54` against the actual exported scout walk using `snapshotAtTick`. All 11 states from tick 0 through 10 matched after the specified removal of the human order slot and the two direction corrections at tick 10. A current recording with checkpoints at 9 and 18 passed both segments and took the modern route. Separate corruptions to recorded state, events and executions each failed exactly the corresponding strict check.

The legacy limitation remains visible. Adding a checkpoint at tick 9 to a copy of the old scout export still reports the inherited 9–18 divergence on position, as the shorter case at `tests/replay/legacyWalkRoute.test.ts:89–95` intends. The repair restores historical tie order and does not guarantee all historical recordings. I used focused Node probes, with no browser, build, repository edits or full gates.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F6 | [Friendly gate](#reports) | Resolved. The builder retained access. | Three regression cases. |
| F7 | [Live pause during replay](#reports) | Resolved. The two owners keep their correct state. | F3 and replay exit checks. |
| F8 | [Legacy route divergence](#reports) | Resolved for the five genuine recordings. A synthetic checkpoint already diverged in the previous build. | Keep strict verification and disclose compatibility limits. |

## Verification

All five supplied recordings verified across 1,193 transitions. Thirteen browser checks passed with the pause correction. The AI connectivity checks passed independently.

## Round outcome

No outstanding finding in the reviewed repairs. This does not establish compatibility for arbitrary recordings.
