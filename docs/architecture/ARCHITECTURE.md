# Architecture

Update this map and `drift-log.md` when modules, boundaries, build steps or data pipelines change. Keep current design choices in `docs/design/`.

## Section map

Read this map first, then only the sections the work needs.

- [Repository layout](#repository-layout): what each folder holds, one entry per module.
  - [`src/app/`](#srcapp): app startup, the sole browser world host and the hand-over between live and replay bridges.
  - [`src/game/`](#srcgame), the largest: content tables, `playtest/`, `replay/`, `recording/` and `simulation/` (the bridge, scenarios and command handlers). Find a sub-entry by searching for its opening words, such as ``- `simulation/` —``.
  - [`src/input/`](#srcinput): hit testing, unit classification, camera control and command dispatch.
  - [`src/rendering/`](#srcrendering): projection, interpolation, view contracts, lighting and model presentation.
  - [`src/ui/`](#srcui): the DOM HUD.
  - [Other folders](#other-folders): `tests/`, `scripts/`, `design/`, `generated/` and `docs/`.
- [Runtime layers](#runtime-layers): who owns what at run time, from `civ-engine` through the simulation bridge and the voxel view to the HUD, and how content flows.
- [Determinism contract](#determinism-contract): what may change state, seeds, render interpolation, unit domains and counter-based randomness.
- [Test boundaries](#test-boundaries): what Vitest, Playwright, `tsc` and the build each cover.
- [Where new work belongs](#where-new-work-belongs): where a new rule, render treatment, input control, HUD element or content goes.

## Repository layout

- `src/` — game code (TypeScript)

### `src/app/`

  - `app/bootstrap/` — app startup. `createApp.ts` owns the live/replay bridge
    cell, mounts the DOM HUD and replay timeline panel, binds replay hotkeys,
    and calls `replaceBridgeForLoad.ts` so save-load exits replay before
    swapping the live bridge. `installBrowserTestApi(...)` exposes the in-page
    `window.__AOE2_TEST__` test seam Playwright drives during browser tests;
    there is no separate dev HTTP server. `engineHaltSurface.ts` is the single
    place a stopped match reaches the player: it joins the view's frame-halt
    signal (pushed) to the bridge's `HudState.engineHalted` (polled) and drives
    one modal, `src/ui/hud/engineHaltNotice.ts`. `escapeLayers.ts` (NEW v0.3.223)
    owns the Escape key: the dismissable layers are an ORDERED list, topmost
    first — native `<dialog>`, reference panel, game menu, armed building
    placement, replay — and Escape dismisses the first one that is up, opening
    the game menu when none is. Adding an overlay is adding a row, and
    forgetting to is what this file makes visible; it replaces three cases
    arbitrated inline in `createApp.ts`, which could only see native dialogs and
    so closed the menu underneath an open technology tree.
    The keys that act without a card are DE's `definitive` defaults (work
    142): `dePlayHotkeys.ts` (F3, the speed and zoom keys, Space, Home),
    `selectionRecallHotkeys.ts` ('.', ',', Delete), `controlGroupHotkeys.ts`
    (DE's twenty control groups and U) and `goToBuildingHotkeys.ts` (H and the
    Ctrl and Ctrl+Shift building keys, one table of DE's entries), with
    `goToObject.ts` placing the camera on what a go-to key finds.
  - `app/cancelBuildingPlacement.ts` (NEW v0.3.223) — disarms a pending building
    placement through the selection API that already clears it, by re-selecting
    the CURRENT refs. The bridge exposes no cancel and this is deliberately a
    view-side round trip rather than a new bridge method; re-selecting the same
    refs is an identity for everything else, so the builders keep their palette.
  - `app/AoeVoxelGameView.ts` — sole browser world host. Owns the injected
    animation-frame loop, one interactive voxel canvas, bridge replacement,
    resize/fullscreen lifecycle, and composition of renderer-neutral camera,
    pointer, selection, and presentation controllers. It owns no gameplay state.
    The frame body is wrapped and the reschedule sits outside it, so a throw
    cannot end the loop; `frameHaltState.ts` holds the resulting decision —
    first failure stops the simulation and keeps drawing, second stops the loop
    — and `onFrameHalt` publishes it.
  - `app/replacePresentedBridge.ts` — synchronous bridge-presentation ownership transfer. The view retains outgoing coordinator/renderer state while presenting a candidate, restores it on ordinary preparation/admission failure, and resets input only after success. The app publishes its shared bridge reference afterward. The renderer retains the outgoing snapshot and adapter; its ground lease delays superseded resource disposal and restores modified texture bytes on rollback. This boundary does not recover a terminal failed/disposed rendering runtime or device.

### `src/game/`

  - `game/` — gameplay rules, scenarios, content
    - `content/` — shared content tables (e.g., building footprints)
    - `playtest/` — headless playtest infrastructure. `runPlaytest.ts`
      drives a bridge-driven recording loop (attaches `SessionRecorder`
      to `bridge.world` directly, distinct from the live-game
      `RecordingService`); `oracles.ts` hosts pure
      gameplay-correctness oracles (match-completes, no-tick-failures,
      no-perf-regression) consumed by `scripts/run-oracles.mjs` and
      delegates no-pinned-or-oscillating-units to `pinnedUnitsOracle.ts`
      (unit-lifetime intervals, drivenness gate, tight/wide confinement
      boxes, gathering-suffix exemption); `positionReplay.ts` reconstructs
      unit positions tick-by-tick from initial snapshot + diffs, including
      garrison position gaps; `walkDistanceProbe.ts` measures the haul a
      gatherer pays (true 4-connected walk from beside a node to beside the
      nearest drop-off) by rebuilding land passability from world components,
      with no reference to the simulation's own passability predicate
      (`isCellPassableForUnit`) or to its drop-off walk field
      (`dropOffWalkField.ts`) — it does share three simulation helpers
      (`buildingFootprint`, `terrainPassableForDomain`, `canDropOffAt`), and
      the probe's own header states the boundary exactly — for
      `scripts/aiGatherWalk.mjs` and the boot-map ranking gate;
      `visualPlaytestAdapter.ts` is the seam onto civ-engine's visual-playtest
      contracts: it turns the aoe2 LLM snapshot/tool surface into
      engine `VisualPlaytestObservation`/control/state vocabulary for
      prompts and embeds engine `visualPlaytest` finding payloads into
      existing aoe2 agent markers without replacing the custom command-tool
      runner; `selfImprovementLoop.ts` is the recursive-loop ledger seam:
      it recovers engine `ImprovementFinding` payloads from recorded runs,
      records replay self-check evidence, classifies proposal/fix/observe
      routing, and compares before/after metrics via
      `compareMetricsResults`; `selfImprovementFindingComparison.ts`
      compares standardized finding identities across reruns, including
      oracle/tick/message evidence for deterministic oracle findings whose
      generated ids carry order-dependent suffixes;
      `oracleImprovementFindings.ts` converts
      deterministic oracle violations into the same shared finding
      contract; `ledgerOracleViolation.ts` renders a ledger finding in the
      repo's `OracleViolation` shape for the canary drill; `corpusSchema.ts`
      validates `playtest-corpus.json` for `scripts/playtest-corpus.mjs`,
      which loops the runner + oracles per row and emits
      `output/corpus/<date>/SUMMARY.md`. CI runs the corpus on PR + main
      via `.github/workflows/playtest.yml`. The playtest runner is a third
      runtime mode alongside live and replay: it constructs a normal
      `SimulationBridge` via `createSimulationBridge`, then attaches its
      own `SessionRecorder` directly to `bridge.world` — bypassing
      `RecordingService` (which is for live-human sessions only per
      ADR 3 in `RecordingService.ts`). The loop calls `bridge.step(100)`
      each tick so the bridge's internal `drainPendingCommands` flow runs
      unchanged; the recorder hooks the same diff/execution/failure
      listeners as live mode. This is why `runAgentPlaytest` is unsuitable
      here — it would replace the bridge's command-submission path with a
      `decide()` callback, but aoe2's AI lives inside `world.step` and
      pushes intentions to a side queue the bridge drains externally.
      The harness ends at observations and the ledger; the automated fix arm
      was removed on 2026-08-01. Ordinary TDD, review and gates own fixes.
      The manually invoked canary drill retains checked-in seeded bugs to
      measure oracle sensitivity; it never generates or ships product fixes.
      See `docs/work/16_playtest-loop/historical/threads/done/playtest-loop/DESIGN.md`.
    - `replay/` — app-level replay orchestration. `ReplayController.ts`
      preserves and pauses the live bridge, swaps the mutable bridge cell to a
      replay bridge, coalesces drag scrubs, exposes the current replay bundle
      for UI consumers, steps cached replay worlds by submitting recorded
      commands before `world.step()`, bounds one animation-frame catch-up with
      the shared visible-simulation timing policy, and restores the live bridge on exit.
      Initial and resumed playback callbacks establish their timestamp with zero
      delta, so the checkpoint is displayed before later elapsed time advances it.
      Keep the replay world's state accessor across ticks. A seek replaces the
      world and derives its active research index from the restored queues.
      `TimelinePanel.ts` renders the replay-only bottom strip, marker pins,
      hotspot pins, and scrub controls against the controller boundary.
      `ReplayHotkeys.ts` binds replay navigation keys only while replay mode is
      active.
    - `recording/RecordingService.ts` — serializes start, stop and prior-session operations through one lifecycle queue. Each recording attempt owns a fresh sink; stop releases its database connection after queued reads/finalization, and prior-session access can lazily reopen it. Undefined snapshot interval uses the default; null disables periodic snapshots.
    - `recording/recordedRows.ts` shares unchanged rows in nine state slots within a session. `recording/recordedComponents.ts` stores repeated worker and position rows as ordered templates plus double-precision values. Live recordings, prior sessions and files separate the tick number from its writable sections. Timeline validation reads the original number. `inspectRecordedTick` gives each reader private copies of individual sections as needed. The playtest host discards each inspected tick after sending it. Direct file export reads the private data without expanding the history. A file or browser playtest export adds a detached end checkpoint between regular snapshots. Ordinary reads retain the configured interval.
    - `recording/IndexedDBMirrorReads.ts` reads the final key for an interrupted session in the list. Opening a session reads ticks in primary-key order, 32 at a time within one read transaction across all eight stores. Exports use the attachment bytes read in that transaction. `recording/bundleExport.ts` restores attachment bytes and writes the private history directly. Only public inspection creates independent tick views.
    - `recording/bundleJson.ts` reads and writes top-level arrays incrementally. The browser and the inspector use `recording/replayJsonReader.ts` to share unchanged rows within a single large recording as it loads. Other JSON consumers keep independent objects. Alt+L opens the session list for Export. Watch a Replay → From file reads it back into the timeline. The in-memory decoded bundle and a single record must still fit.
    - `simulation/` — simulation bridge, scenario setup, command handlers.
      Top-level siblings of `createSimulationBridge.ts` include
      `worldOccupancy.ts` (the `OccupancyBinding` adapter that keeps the
      authoritative blocker/crowding contract, and the `structuralRevision`
      counter reachability caches key on — bumped by every claim or release
      and by `notePassabilityChange()` when a gate finishing changes who may
      pass without changing what is claimed; `syncBuilding` takes a CLAIM KIND
      rather than assuming every structure is a wall),
      `passableStructures.ts` (v0.3.221 — the one decision of which
      structures a unit walks across: `structureClaimKind` returns `'farm'`
      for a farm, `'foundation'` for any other building nobody has started
      (work 126) and `'building'` for everything else, because the engine's
      sub-cell grid refuses a unit slot on any cell an entity occupies, so a
      farm or an unstarted foundation has to stop claiming rather than merely
      stop blocking; `transformOps.syncOccupancyForEntity` reads the
      construction state for it, and the builder's step re-claims the
      footprint the tick the first progress lands),
      `worldOccupancyCells.ts` (`blocksWholeCell` — the ONE list movement,
      wildlife, spawn and the group allocator read, and the one place movement
      and placement diverge: a `'farm'` or `'foundation'` claim is absent from
      it while `isPlacementBlocked` still counts it unless the asker's
      `standsAside` excuses it, so nothing may be built on a farm that every
      land unit walks over, and an animal crosses an unstarted foundation as
      a unit does), `spawnPassabilityMemo.ts` (the
      per-revision cache for the simulation's hottest predicate, and the
      argument for why the revision counter is a sufficient invalidation
      signal for it), `selectionActivity.ts`
      (structured activity payload for the HUD selection panel),
      `resourceWorkerCounts.ts` (the live/replay resource workforce projection,
      nullable persisted unit occupation for Villagers/Fishing Ships, and the world-local gate around
      `aoe2.resourceOccupationVersion=1`; old user saves infer active work,
      while older replay worlds preserve absent fields and slots; assignment/clear
      events publish cloned unit metadata, preserving existing gatherer task
      mutation and same-tick traffic intent without per-tick gatherer drafts), and
      `renderStore.ts` (the per-tick render-message store the projector
      writes into, with indexed reconciliation of transient attack overlays;
      it hands its list out as two halves, the terrain cells and everything
      else, keeping the cells' sorted block until one of them changes, and
      `projectedEntityLists.ts` remembers a list's two halves for whoever reads
      the list. So the render state's read neither sorts the cells nor reads
      one on a tick that changed none of them, and a frame between ticks reads
      no cell: it copies the cells' array once, when the smoother joins the
      list it hands on. A frame WITH a tick still walks them: the selection
      key, the ground's packing and the terrain detail are among its readers,
      and so are the coordinator's lists of building and health-bar states
      whenever the browser test API asks for them (work 150 M2b rank 1; the
      counts are held by
      `tests/simulation/renderStateCellsStaySorted.test.ts` and
      `tests/rendering/presentationSkipsCells.test.ts`);
      the prior-tick position frame it captured for display interpolation
      until v0.3.192 is gone — the displayed-root smoother keeps its own
      per-unit history under its own version of that rule, visible in the
      previously PRESENTED frame rather than the previous tick),
      `attackAnimationTypes.ts` (the projected successful-hit contract), and
      `renderMetricsCapture.ts` (the lightweight alive-count/world-metrics HUD
      capture that deliberately avoids full-world debug serialization).
      `src/game/visibleSimulationTiming.ts` is the shared live/replay elapsed-time bound,
      preventing either host from consuming an unbounded hidden interval in one
      visible callback. Phase
      1A added two more siblings: `commands.ts` (the
      `GameCommands` type alias for the 15-command surface that drives
      every gameplay-state mutation) and `dispatcher.ts` (the
      `drainPendingCommands(world, queue)` between-step helper that
      submits AI-decision intentions via `world.submitWithResult` immediately
      before the next tick, including persisted AI monk `monk.contextAtEntity`
      task intentions). `replay/` contains the replay-world helpers:
      `createReplayWorldOnly(snapshot)` builds a replay-mode bridge world for
      `SessionReplayer.openAt`, `makeReplayBridge(world)` wraps that world in
      the full `SimulationBridge` read surface without letting host/view frames
      advance replay time, and `replayWorldContext.ts` stores the accessor,
      visibility cell, match state, pending-command queue, and bridge API in a
      WeakMap keyed by replay `World`.
      - `bridge/` — helper modules factored out of `createSimulationBridge.ts`. After Phase 4 + Phase 5 of the createSimulationBridge shrink, the orchestrator is a ~500-LOC facade that delegates world construction, render projection, and command dispatch to the modules below. Side-map ownership lives in `bridgeState.ts:createBridgeState()`; `createWorld.ts` instantiates it once and threads the same references through every dep-bag factory so save/load and destroy-entity hooks see consistent state.

        Boot/orchestration tier:
        - `createWorld.ts` — entry point invoked by the facade. Builds (or deserializes) the civ-engine `World`, instantiates `BridgeState`, builds tile grids, then calls `wireBridgeOps` and `assembleBridgeApi`.
        - `wireBridgeOps.ts` — pre-seed wiring orchestrator: delegates pre-seed factory construction to `wirePreSeedOps.ts` (entity-create/destroy ops, target finding, technology, match-end, etc., including the `VisibilityCell` and the Phase 2E `visibilityFingerprints` Map shared between the bootstrap call and the per-tick visibilitySystem), makes the call into `seedFreshScenario` (skipped on save-load), and composes the AI intention-pusher closures from `aiIntentionPushers.ts` into the deps handed to `registerBridgeSystems`.
        - `wirePostSeedOps.ts` — post-seed factory wiring (visibility queries, selection input, training/market, monk tasks, AI decision, unit command).
        - `registerBridgeSystems.ts` — final glue: spreads the 10 ops factories through `registerAllSystems`; delegates Phase 2C bootstrap and output-tail setup to `initializeBridgeOutput`, which handles legacy and building visibility slots plus the recorder attack slot; keeps `tier3SyncSystem` + `bridgeSnapshotSystem` at the end of every output phase; and creates the post-register input ops (placement, save, economy state, human input).
        - `registerAllSystems.ts` — bundles all 20 ECS system registrations + the 4 Tier-1 codec accessors threaded through them. In replay mode it keeps deterministic systems real, runs replay-safe AI-decision systems with real intention emitters into the replay-only pending queue, and registers `aoe2ReplayPendingCommandDrain` before `prototypeAi` so hydrated pending snapshots do not leak while AI-decision boundary state can still be reproduced.
        - `bootstrapFlush.ts` — once-at-construction writer for `aoe2.bridgeMeta` / `aoe2.matchState` / `aoe2.visibility` / `aoe2.pendingCommands` and, for live or already-new-format replay worlds, `aoe2.replayUnitAttacks`, so fresh recording snapshots taken before tick 1 are complete without changing legacy replay snapshot key sets.
        - `assembleBridgeApi.ts` — composes the `SimulationBridge` public surface from the ops + state.
        - `scenarioSeedOps.ts`, `hydrateFromSavedGame.ts`, `hydrateFromWorldState.ts` — fresh-scenario seeding, schema-1 side-map hydration, and schema-2 and schema-3 world-state hydration. Schema-1 hydrate treats legacy `SaveBlob.sideMaps` as authoritative, while schema-2 hydrate reads pending commands and runtime cache rebuild inputs from `worldSnapshot.state.aoe2.*`. Both paths enforce the garrison cross-ref invariant and entity-id orphan pruning before the bridge resumes; schema-2 pruning only flushes slots that actually changed so replay construction does not add absent empty Tier-1 state keys.

        State + types tier:
        - `bridgeState.ts` — single `createBridgeState()` factory that owns bridge-only runtime caches and side maps that are intentionally not Tier-1 serialized state (`movePathCache`, `monksByOwner`, `monkConvertProcessedThisTick`, `pendingCommands`, `unitAttackFeed`, `playerHits`). Phase 2D moved the Tier-1 codec slots, including `monkTasks` and `unitCommands`, into `world.state.aoe2.<slot>` through `BridgeStateAccessor.mutate(codec, ...)`; Phase 2F persists `pendingCommands` through `aoe2.pendingCommands` at save time so AI intentions queued between ticks survive schema-2 save/load. The bounded attack feed is mirrored into `aoe2.replayUnitAttacks` only for recorder checkpoint fidelity and is stripped from ordinary user-save snapshots; hydration inspects only the final 1,024 candidates, validates and canonicalizes fresh in-bounds records, and retains only the latest record per attacker identity. `playerHits` (`playerHitFeed.ts`, v0.3.235) is the attack warning's source: every blow that lands on a player's unit or building, whatever dealt it, recorded where the damage is dealt (melee in `blastDamage.ts` and `attackDelivery.ts`, every landing shot in `projectileOps.ts`, every blast victim in `applyUnitBlast`, wildlife bites with no owner). The damage functions require the recorder, so a caller cannot omit it. It is transient with no codec: a load starts it empty, and a replay step holds the blows re-dealt since the snapshot it re-simulates from. The swing feed keeps the animation and still carries `participants`, which nothing reads since the warning moved: they stay because the swing feed is copied into replay snapshots, and dropping them would make bundles recorded before v0.3.235 diverge on re-simulation.
        - `bridgeStateSerialize.ts` — 35 Tier-1 `SlotCodec<TNative, TJson>` pairs (`flatMapCodec`, `mapOfSetCodec`, `mapOfMapCodec` factories) + `TIER_1_CODECS` registry + `SLOT_CODECS_BY_KEY` lookup + Tier-3/save-state slot-name constants. Phase 2A/2F.
        - `bridgeStateAccessor.ts` — per-tick cache layer with lazy-bound world reference. Public surface: `get<T>(codec)` (lazy deserialize from `world.state` + decoupled clone), `mutate(codec, fn)` (read-modify-write + automatic markDirty), `markDirty(codec)`, `flush()` (atomic — pre-pass throws on unknown slots OR uncached dirty marks before any write), `reset()` (post-load cache invalidation). Phase 2A + iter-1 R2 atomicity.
        - `visibilityCell.ts` — wraps `VisibilityMap` with a dirty bit so `tier3SyncSystem` skips the visibility re-publish when no source moved. `markDirty()` is called by `syncVisibilitySources` only when an actual fingerprint change happens (Phase 2E).
        - `tier3SyncSystem.ts` — output-phase system that writes `aoe2.visibility` (gated by cell dirty bit), `aoe2.matchState` (unconditional, small/flat), `aoe2.pendingCommands` (cloned queue snapshot), and the pruned `aoe2.replayUnitAttacks` checkpoint feed when that format is enabled. The attack slot is forced at bootstrap, then published only on add, change, or expiry; quiet output ticks do not dirty recorder state. Legacy replay worlds preserve the absent slot across construction and stepping. Exports focused flush helpers for construction, recording, and save-time use.
        - `bridgeSnapshotSystem.ts` — runs last in the output phase via `registerOutputTail`. Flushes dirty slots, calls the optional live presentation hook and then releases the recorder snapshot guard.
        - `registerOutputTail.ts` — registration site that bundles the two output-phase systems above with their ordering invariant pinned.
        - `initializeBridgeOutput.ts` — the shared bootstrap/output registration lifecycle. It derives whether replay attack and building-visibility slots may be written from the loaded recording, registers the output tail and flushes bootstrap state; older recordings keep exactly their recorded state keys.
        - `scripts/selfplayAuditMatch.mjs` (work 144) — one all-AI match measured per owner, as a plain record, shared by `selfplay-audit.mjs` (one seed a map, printed) and `selfplay-ab.mjs` (several seeds per map in two checkouts, a process each, summarized by `selfplayAbReport.mjs`); `loadGame(root)` imports the game from the checkout under test, so both arms are measured by one copy of the measurement.
        - `scripts/selfplayMeasurement.mjs` — the maintained A/B and profiler tools share successful-tick accounting. Both the bridge report and world counter must agree; refusals and empty samples fail instead of reporting a faster poisoned world, and profile labels use actual start/end ticks.
        - `targetScanIndex.ts` — candidate positions for one auto-aggression or tower-combat pass. It lazily lists only units/buildings, preserves the engine radius query's geometry and id order, and expires before any positioned entity can change. Owner, team, health and sight are still read by the search.
        - `bridge/renderInvalidation.ts` — queues live units, buildings and dynamic resources on external changes, plus both sides of a selection change. It reads current IDs at the end of output so only the render adapter subscribes to tick diffs for presentation. The adapter checks generations and handles component changes. Immediate reads between ticks and headless projection keep their separate paths.
        - `createSimulationBridgeOptions.renderProjection` — the game keeps the default per-tick render adapter. Headless self-play callers can request `on-read`, which projects a complete snapshot on render/HUD reads and otherwise remains disconnected, including after a reader sees a projection error. It adds no serialized state.
        - `pendingCommandQuery.ts` — pure exhaustive-switch `hasPendingUnitCommand(queue, unitId)` predicate. autoAggression uses it to skip units aiSystem already pushed an intention for. Adding a new GameCommands variant without a case is a TS compile error here (full-review iter-1 R2-M1).
        - `sharedTypes.ts` — `UnitCommand` / `MonkTask` / `ConstructionState` / `TrebuchetPackState` shared between the facade and the helper-ops modules.
        - `bridgeConstants.ts`, `countdownTypes.ts`, `memoryTypes.ts`, `movementTypes.ts`, `createWorldResult.ts`, `wireBridgeOpsTypes.ts`, `registerAllSystemsTypes.ts`, `combatStateFactory.ts` — shared constants and type contracts.
        - `countdownLengths.ts` with `../victoryCountdown.ts` (work 132) — how long a Wonder or Relic countdown that opens now runs. `victoryCountdown.ts` holds DE's year (5 seconds of game time, 50 ticks) and the one table of years by players seated (2-4 players 200, 5-6 300, 7-8 350); `countdownLengths.ts` adds the owner's fixture override and Atheism's 100 years, reading the seats from the world's population rows, so a load and a replay agree with the live match. Both places a countdown opens read it: `entityCreateOps` for a Wonder and `relicCountdownSystem` for the Relic. The HUD chip's view is `ui/hud/countdownChip.ts`, which states the years left from the same `TICKS_PER_YEAR`.
        - `bridgeHelpers.ts` — small helper closures (`ensurePlayerScoreCounters`, `ensureAiState`, `inFlightTechSetFor`, `clearUnitCommand`, `setUnitCommand`, command-rejection queue).
        - `pureHelpers.ts` — pure helpers (clamp, grid/coordinate transforms, footprint visibility, etc.) plus `GameEvents` / `GameCommands` / `GameWorld` type aliases.
        - `humanSight.ts` — a player's SIGHT: itself plus the owners whose vision it shares (allies from the first frame, everyone with Spies), and the cell, footprint and witness-list questions asked of that set. Every human-facing visibility question — the render filter, fog memory, click finders (the Monk's ground route included), animation filters, the replay bridge — goes through it; the per-owner records (the visibility map, witness lists) and the rules of play stay per-owner. `tests/architecture/humanSightQueries.test.ts` refuses the human's id passed straight to a visibility query; the behavioural gates it names hold the rest.
        - `unstartedFoundations.ts` — the one meaning of a STARTED foundation (some build progress stands) and the rule beside the sight above: a foundation nobody has started building is hidden from every player at war with its owner (spec §12.2). Every path that shows or targets a building for another player asks it: the render filter (live and replay, through the bridge API's `isFoundationHiddenFrom`), fog memory (which keeps no other player's unstarted foundation) and its read side, the click finders and the by-id visibility query, the attack order and the attack step, a Monk's order and conversion lane, both enemy-building finders, the AI's Town Center target and last resort, conquest, and the playtest agent and winner oracle (`entityCountsByOwner`).

        Systems tier (`bridge/systems/*` — 20 ECS factories):
        - `aiScoutPhase.ts` assigns idle computer Scouts after local defence and attack orders. `aiScoutRoute.ts` searches explored cells. `aiScoutDanger.ts` and `relicRouteSafety.ts` use `visibleDefences.ts` to estimate enemy range from shared sight. `rememberDefences.ts` retains observed firing positions in each computer seat’s fog memory for relic trips. `gatherRouteSafety.ts` turns the selected defences into a coverage map. `movementPlanOps.ts` and `unitRangeReach.ts` invalidate both route and reachability answers on a changed map. `aiCollectorWithdrawal.ts` uses the scout withdrawal search when a newly spotted tower covers a collector. `aiEscrowPhase.ts` uses prior construction costs when protecting a sale for the first ram. `aiPurchases.ts` still issues every purchase.
        - `aiSystem.ts`, `autoAggressionSystem.ts`, `playerCommandsSystem.ts`, `monkBehaviorSystem.ts`, `productionQueueSystem.ts`, `scoutMovementSystem.ts`, `villagerEconomySystem.ts` (with `dropOffStep.ts`; `gatherCredit.ts` (work 120 M4, v0.3.255), what a swing pays into the stockpile where the gatherer stands, a Khmer farmer's food and a Portuguese forager's wood as `../../civGatherBonuses.ts` reads them from the civilization table, scaled by the AI difficulty as a drop-off is, with the part of a unit not yet paid kept on the gatherer in the optional, persisted `GathererComponent.creditTenThousandths` that old saves read as absent; and `idleGatherAssignment.ts` — the latter owning what a gatherer with no workable target does next: the resource-kind fallback, safe-first since v0.3.191 and taken by EVERY automatic assignment site including the post-delivery one, and the reachability retry cadence — and, one tier down, `bridge/enemyDefenceRange.ts`, which answers where a COMPLETE enemy static defence's arrows reach and owns the range arithmetic `towerCombatSystem` fires with. `villagerGatherAssignment.ts` and `targetFindingOps.findNearestDropOffBuilding` read it through a per-tick, per-owner memo (`createEnemyDefenceLookup`, keyed on world and tick — there are THREE instances, one per consumer including the drop-off walk field's safe-drop-off narrowing in `wirePreSeedOps`, so a building completing mid-tick can be visible to one and not another for the rest of that tick); `aiSystemHuntPhase.ts` collects it directly and uncached, because it runs only on the AI decision interval and behind two early returns, plus `bridge/enemyDefenceRetarget.ts`, which moves a committed gatherer off a node that has come under enemy arrows on the reachability retry cadence), `wildlifeCombatSystem.ts`, `herdableMovementSystem.ts`, `herdableOwnershipSystem.ts`, `visibilitySystem.ts`, `fogMemorySystem.ts`, `towerCombatSystem.ts`, `relicGoldSystem.ts`, `garrisonHealSystem.ts`, `wonderCountdownSystem.ts`, `relicCountdownSystem.ts`, `winConditionResolverSystem.ts`, `conquestOutcomeSystem.ts`, `scoreTimerSystem.ts`. Each factory takes a typed deps interface and registers exactly one `world.registerSystem({...})`. Execution order is driven by explicit `before`/`after` deps, not registration sequence. `aiSystem.ts` stays the single registered AI factory but delegates its per-tick decision work to sibling phase modules (`aiSystemGating.ts`, `aiSystemBuildingPhase.ts`, `aiSystemProductionPhase.ts`, `aiSystemAttackPhase.ts`, with shared context types in `aiSystemTypes.ts`). The production phase runs `aiEscrowPhase.ts` first, DE's escrow over the flags in `../../aiEscrow.ts` (work 141 M2a), and hands the Town Center's age-up and villager queue to `aiTownCenterPhase.ts`. Before it trains a soldier it asks `aiFlushBufferPhase.ts`, DE's flush buffers over the pure rule in `../../aiFlushBuffers.ts` (work 147 M2), which reads the seat's farms and food villagers through `aiDarkAgeFarms.ts`'s `seatFarmWork` and the army's superiority from the decision's one ram census in `aiSiegePhase.ts` (`ramGoalInputs`). The villager count in the Dark and Feudal Ages, the Dark Age split and the Dark Age farms are DE's ranged flush's (work 144 M2): `../../aiDarkAgeBoom.ts` holds the pure rules, `aiVillagerDemand.ts` asks them for the Town Center and the soldier reserve, and `aiDarkAgeFarms.ts` reads a seat's food situation from components for the split `aiSystem.ts` sets and for the building phase. Every purchase a phase asks for, a unit, a technology, a building, a Market trade or a tribute, goes through its decision's `AiPurchases` (`aiPurchases.ts`, work 141 M2a-2a), which applies the escrow's decision budget once it binds and counts each purchase: `registerAiSystem` splits the five purchase commands and the pending queue out of its deps, so the phases get `AiPhaseDeps` without them, and `tests/architecture/aiPurchaseChokePoint.test.ts` refuses any other file under `src/` that names a purchase command, the bridge's wiring aside, and any AI file that queues or submits a command itself or names a purchase command's type outside a comparison.

        - `aiTradePhase.ts` checks exits through `cartGround`, a per-world cache of reachable ground by owner and starting cell that expires on structural changes. Existing carts use their own approach plans. `tradeCommandStep.ts` selects a reachable home when loading a cart or cog. The attack phase receives the current seat’s trade destinations for this decision. `aiRamObjectives.ts` ranks visible structures and identifies assaults that other troops can join. `aiEndgameSearch.ts` assigns reachable sectors when no opponent building remains. These helpers run inside the existing AI and player-command systems.

        Helper-ops tier (factories used by either systems or the input surface):
        - `playerQueries.ts`, `aiDecisionOps.ts`, `targetFindingOps.ts`, `selectionFinders.ts` — read-side queries. `dropOffBuildings.ts` is the one enumeration of an owner's complete drop-offs for a kind, read by `targetFindingOps.findNearestDropOffBuilding` and by `dropOffWalkField.ts` — the multi-source breadth-first field of true 4-connected walk distance from every cell to the nearest drop-off, cached per owner, kind and movement domain on `structuralRevision` PLUS the drop-off set (a camp completing bumps no revision). `villagerGatherAssignment.ts` ranks candidates and bounds the home range by that haul (the deposit leg in `systems/dropOffStep.ts` still resolves by Manhattan distance and A*; the field-driven version waits on branch `deposit-walk-field`). The field is built in `wirePreSeedOps` and rides on the movement-plan ops object because that object is what every system dep bag spreads.
        - `entityCreateOps.ts`, `entityDestroyOps.ts`, `transformOps.ts`, `movementPlanOps.ts`, `movementTrafficOps.ts`, `placementOps.ts`, `trainingMarketOps.ts`, `aiSitePlacement.ts` — write-side entity/state mutators. `aiSitePlacement.ts` (v0.3.221) is WHERE THE AI PUTS A BUILDING, split out of `trainingMarketOps.ts` for the 500-line budget and because the site search is its own subject: it applies the three rules that stop the AI stranding itself — do not build where no builder can GET (the placement validator's own `isPlacementBlocked` with `builderIds`, shared so the AI cannot propose a site the validator will refuse), do not SEAL ground (`placementSearch.ts`, rings 2..12 then 13..24, both guarded, and no unguarded pass), and do not forget what you asked for a moment ago (every pending `building.placeConfirm` footprint counts as blocked ground, for the footprint test and for the guard, whichever owner asked for it, because two AI seats decide on the same ticks). The seal guard walks the SAME `isCellPassableForUnit` the pathfinder and the walk-order flood use, asked about a probe that is no unit at all and memoised per structural revision, so it cannot hold a second definition of "walkable"; one consequence is that a farm reads as open ground to it. Its floods, guard refusals, empty searches and wall time are published on `getDebugSnapshot().aiSitePlacement`, so a claim about the search's cost or its refusals is a number. `moveDestinationSearch.ts` (v0.3.219) sits under `movementPlanOps.ts` and owns WHERE a walk order ends and whether the player can be told it cannot end where they asked: a 4-connected flood out of the unit's own cell over the same passability predicate `findGridPath` is handed, picking the reachable cell with the smallest `(manhattan-to-target, y, x)` — the same key the ring scan it replaces used, so an order the old scan could already carry out ends in the same cell. It also owns `describeWalkOrderReach`, which floods out of the ORDERED cell instead (reachability over a grid is symmetric, so one flood answers for a whole selection, and a selection costs at most one flood per unit DOMAIN) and names the barrier through `describeBlockedCell` — the placement validator's own `describePlacementBlockers`, threaded in from `wirePreSeedOps` so the walk-order toast and the placement toast cannot disagree about what a cell holds. `movementPlanOps.ts` keeps route planning, slot allocation and approach targets and delegates the destination question here; `humanInputOps.ts` calls the description once per order gesture. `constructionHealth.ts` (v0.3.220) is the other small owner in this tier: a building under construction has ONE quantity, build progress, and its hit points are a reading of it — `constructionStartHp` is the 10% foundation floor (read by `entityCreateOps.ts` when it stamps the foundation), `constructionEarnedHp` the value that floor rises to at a given progress, and `constructionHealthAfterWork` the per-builder-tick update `systems/builderWorkStep.ts` applies, with the earned value as a ceiling and the credited progress as the step. Health is never a second accumulator on its own clock, and the floor is defined once rather than repeated at each writer. Fine-grid movement in `transformOps.ts` publishes replacement `unitTransform` components through the ECS API on every fixed step and targets the occupancy grid's allocated slot; the component persists that numeric assignment or an explicit overflow marker so live-load and replay occupancy rebuilds preserve continuation. `movementPersistenceTypes.ts` isolates the additive movement-authority fields from the cap-pressured core component catalog. `movementTrafficOps.ts` — with the election itself, the starvation threshold and the one clock rule (`trafficProgressClock`) in `movementTrafficElection.ts` — sits between route planning and the step executor: permanent topology remains the global A* authority, while commanded/task movers in a straight or turning one-cell passage use a tick-local owner-scoped origin reservation, centered lane, and directed occupied-cell dependency closure. Four additive `UnitTransformComponent` provenance fields retain the last actual traffic leg, matching intent identity, and attempt tick so save/load can reproduce cycle decisions without serializing or consulting `movePathCache`; stale, multi-occupied, and noncalling branches fail closed. The dependency closure ELECTS one caller — the stable lowest id, unless a member's starvation clock (continuous contested waiting, restarted by a cell change or by a gap in attempting, and read from the same tick-start snapshot as every other input) has passed the threshold — and that decision is final — the per-cell cross-flow and same-flow rules are not consulted for an elected caller, because a narrower rule that vetoes the winner deadlocks the jam it was meant to arbitrate (see `docs/architecture/decisions.md`). Transient per-tick state (attempted directions, origin reservations) lives in the ops closure and never in a component: writing `unitTransform` during arbitration disturbs the per-tick snapshot the arbiter reads from it. Direct in-place mutation would bypass render dirty tracking. `occupancyRebuild.ts` (work 128) holds the load's occupancy rebuild, split out of `transformOps.ts` for the 500-line budget: terrain, then buildings, then resources, then units, each claim derived by `syncOccupancyForEntity`, so a rule about what claims a cell lives in one place for live play and a load alike. `unitRangeReach.ts` (work 128) keeps the range plan's answer to "can this unit walk to within this range of that cell" per unit cell and structural revision, for the computer's relic search; it rides on the movement-plan ops object, as the drop-off walk field does. `siteBuilderWalk.ts` (work 152 M1d) answers WHICH VILLAGER WALKS TO A BUILDING SITE: of the candidates the AI's availability test offers (`systems/aiSystemGating.ts`, which also passes over a resource's last gatherer while another can go), the one with the shortest walk to a cell beside the footprint, the lowest id on a tie, by a lazy breadth-first flood from the site's open approach cells over the same `isCellPassableForUnit` the path search is handed, one flood kept per site, side and structural revision; for a site still to be placed it names a candidate only if the placement rule's reach passes it. It rides on the movement-plan ops object too, and the building phase's five placement paths and the crew phase ask it once the site is known (spec §13.2, "Who builds it"). The bridge reads the same predicate out as `isCellPassableForUnit(unitId, x, y)`, a read-only accessor (`docs/debugging/instruments.md`), so a test can measure a walk with a search of its own over the path search's grid, never the game's flood.
        - `humanInputOps.ts`, `selectionInputOps.ts`, `selectionStateOps.ts`, `unitCommandOps.ts`, `unitSelectionOps.ts`, `sheepCommandOps.ts` — command and selection surface. `selectionStateOps.ts` assembles the selection state; the lines about one selected entity (faction, civilization, inventory) are `selectionEntityDetails.ts` and the stance and formation rows `selectionUnitOrders.ts`, split from it by role in work 142 M2b-2.
        - `monkTaskOps.ts`, `monkAiSearchHelpers.ts`, `monkTaskAppliers.ts`, `technologyOps.ts`, `matchEndOps.ts`, `trebuchetState.ts` — system-specific helpers. `monkTaskOps.ts` exposes the AI-decision intention producer (`pushAiMonkTaskIntentions`); `aiSystem` uses it so pickup/deposit/heal task creation goes through `monk.contextAtEntity` on the next tick (the legacy direct-assignment helper `assignAiMonkTasks` was removed in full-review L4, leaving the intention path as the only AI monk-task route and keeping the KAD-0008 direct-mutation-vs-intention race closed). The actual task state is accessor-backed through `aoe2.monkTasks`, preserving snapshot/replay visibility. `relicGround.ts` (work 128) holds the two relic rules every path asks: `relicHolder`, the one answer to which Monk holds a relic (a held relic claims no cell, and no other Monk can take it), and `findRelicLandingCells`, the one search for where a relic lands on the ground, shared by a dying carrier's drop and a destroyed Monastery's spill.
        - `cellPassability.ts`, `placementBlockReport.ts`, `visibilityQueries.ts`, `visibility.ts`, `fogMemoryOps.ts` — terrain/visibility queries, raw live-entity projection, and fog-memory production. `placementBlockReport.ts` (v0.3.221) holds WHAT BLOCKS A FOOTPRINT IN WORDS — split out of `cellPassability.ts` when that file reached the 500-line budget, and re-exported from it so consumers keep one import. Its cause strings are agent- and player-facing ('water', 'a town-center (building)', 'the map edge'), and a farm deliberately reads as 'a farm (building)' even though its claim kind is `'farm'`: the player asked why the ghost is red, and the answer is the farm rather than the bookkeeping. Raw projection retains stationary entities while hidden so a later LOS change can reveal them without an ECS mutation; `renderStateOps.ts` owns the final perspective boundary.
        - `placementFootprint.ts`, `placementKnowledge.ts`, `foundationStart.ts` (work 122) — WHO SEES WHAT A FOOTPRINT HOLDS. `placementFootprint.ts` is the footprint rule (land, shore and water placement) moved out of `cellPassability.ts` with a VIEW: no view is the true map, the old code; `isCellKnown` is a player's view, where an unexplored cell under the footprint blocks nothing except what the frame draws there (the live claims `isClaimShown` accepts: the player's own entities and anyone else's with a footprint cell in sight; and the remembered footprints `rememberedAt` names, from fog memory) and one beside it meets no requirement; what is drawn live is humanSight's `isLiveEntityDrawn`, the rule renderStateOps asks too, and what is drawn from memory is fogMemoryOps' own projection; `ignoredEntityId` leaves a foundation's own claims out. `placementKnowledge.ts` wraps the three placement answers that `withBuilderReachability` returns and picks the rule from the builders' owner: the human seat, unless an AI drives it, reads only explored ground (its own and its allies') and must reach the site over explored ground, asked of a labelling of that ground kept until the tick, the structural revision or the shared sight changes (its counters are `getDebugSnapshot().placementKnowledge`); every AI seat reads the true map. Every caller — preview, validator, handler re-check, suggestion, agent hints, the AI's site search — keeps its signature and gets the right rule. `foundationStart.ts` is the check a builder makes before the first work on ANY seat's foundation (DE updates 46295 and 185872, work 126), returning 'begin', 'wait' or 'cancelled': the true map with the foundation left out and with what stands aside excused (another seat's unstarted foundation, an ally's or an enemy's, every unit, every living animal, a relic a Monk carries); a hit goes through `destroyBuildingEntity`, its cost is refunded and the human is told what was found, named only where the owner's sight sees it now; an enemy's unit or an enemy's sheep on the footprint makes the builder wait, unless the unit stands beside a site of its own seat's, building it (review round 1: one passing through on its way elsewhere still holds the start); and the owner's and allies' units, such a builder, and the living animals that are Gaia's, the owner's or an ally's are put beside the footprint by `footprintClearing.ts` before the first progress (a relic a Monk carries follows its Monk), after which `noteStarted` re-claims the footprint as a wall. It reaches `builderWorkStep` through `registerBridgeSystems` → `registerAllSystems` → `playerCommandsSystem`. `foundationClaims.ts` (work 126) says whom an unstarted foundation stands aside for (an enemy of its owner, through the views' `standsAside`, which `withBuilderReachability` and `placementKnowledge.ts` derive from the builders' owner) and whom it will wall in: the route labellings in `builderReachability.ts` and `placementKnowledge.ts` take the placer's own and its allies' unstarted foundations as future walls (masks built from the buildings), a builder standing on one reaching a site only if it reaches it from every side (`reachesFromEvery`), and the AI's seal guard takes every owner's (wired in `trainingMarketOps.ts`).
        - `visibilitySourceSync.ts`, `completedBuildingVision.ts`, `layeredVisibilityMap.ts`, `visibilitySlots.ts`, and one tier up `../buildingVisionSources.ts` (2026-09-24/25) — where sight comes from. `layeredVisibilityMap.ts` is the map the bridge builds (fresh, from a save, and for a replay world): a `VisibilityMap` subclass whose own base state is never used. It holds two engine maps, the units' and, under `buildingSightKey(owner)`, each owner's buildings, recomputed only when a building's sight changes, and answers `isVisible`, `isExplored`, `getVisibleCells` and `getExploredCells` for an owner's id from both, and `clearPlayer` clears both, so no caller knows there are two (`getSources` and `removeSource` act on the layer the id names) (in one map a base with Town Watch and Town Patrol cost up to 9.2 ms a recompute, and every unit step recomputes its owner). `visibilitySlots.ts` writes it into the world as two state slots, `aoe2.visibility` (the units' map, whenever the visibility cell is dirty) and `aoe2.buildingVisibility` (what a load cannot rebuild of the building map, because the engine fingerprints every slot twice a tick: no sources, and only the explored cells no unit of the owner has explored, current at every tick and written only when that changes), and joins them back for a load or a replay world. A recorded snapshot therefore holds no building source: a reader of the snapshot alone sees building sight only by rebuilding it from each building's position and `visionSource`, which is what the first sync after a load does. A save from before the split has only the first slot. A replay world keeps its recording's state keys and components, because civ-engine's replayer refuses a world whose counts differ from its snapshot: it writes the building slot only if its snapshot has one, and the load-time repair below runs for a loaded save only. `visibilitySourceSync.ts` holds `syncVisibilitySources` (split out of `visibility.ts` at the 500-line budget and re-exported from it): the per-tick write of every `visionSource` into that map, with its fingerprint cache. A unit or a sheep is one source under its entity id in its owner's layer; a building's sources go to its owner's building layer, one for an odd size and FOUR for an even one (2x2, 4x4), on its central cells, keyed `id`, `id:1`, `id:2`, `id:3`, because the engine only takes circles around whole cells and an even footprint's centre is a cell corner. `buildingVisionSources.ts` is the pure geometry: the central cell(s) and one radius whose union is exactly the circle around the footprint's centre (exact to a sight of 22; research takes an even footprint to 19, and conversions can take it past 22). The fingerprint carries the layer, the footprint and the source count so an owner flip, a destruction or an id the engine recycles within a tick removes every source the entity held; with no fingerprint (the first sync after a load) the tracked owner the save carried names what to clear, in both of its layers. `completedBuildingVision.ts` is the one derivation of a completed building's radius (the `structures.csv` table, the Outpost's step per age, Town Watch and Town Patrol, the Ethiopian bonus), used by the scenario seed (`buildingSeedVision.ts`), construction completion (`finalizeBuildingConstruction.ts`) and, on every load, `restoreCompletedBuildingVision`, which gives a completed building from an older save the source it lacks. Every completed building has a source; a foundation has none.
        - `unitAttackAnimationFeed.ts`, `unitAttackVisibilitySuppression.ts`, `playerCommandVisibilityRevision.ts` — bounded, generation-aware successful-hit recording, per-perspective hide-once replay state, and a command-local visibility-current gate. The first successful impact each tick and every later impact after a player-command LOS fingerprint mutation synchronize visibility sources; unchanged same-tick impacts and fine-only movement reuse the proven-current snapshot, while source fingerprints prevent unnecessary `VisibilityMap` recomputation. Recursive building destruction compares the actual source fingerprints of the building plus its bounded garrison IDs, and construction invalidates only when completion actually adds a source. Every witness, including the attacker's owner, must see at least one cell of the attacker footprint and at least one cell of the target footprint at that impact; when no perspective qualifies, no event or coordinates are recorded. The feed captures the source and target roots, indexes one latest event per attacker for projection, records `cancelTick` on the first actual root movement, and persists `suppressedFor` when an attacker later leaves a witness's current view so a fresh recorder-checkpoint bridge cannot resurrect that cue. Tower targeting keeps the pass-start visibility snapshot immutable for every building, then one final visibility refresh runs after a successful pass if any unit died and before output suppression and checkpoint publication. The feed prunes quiet expired events and hydrates only a validated, canonical tail of the recorder checkpoint slot; it has no damage, command, movement, or user-save authority.
        - `attackDelivery.ts`, `blastDamage.ts`, `animalDamage.ts`, `projectileOps.ts` — where an attack lands (spec §10.4, §10.7). `attackDelivery.ts` is the one decision, per kind of target (a unit, a building, an animal), between a blow that lands at once and a shot (`projectileOps.ts`) that lands on its impact tick; a shot at a building aims at the centre of its footprint (`footprintDistance.footprintCentre`). `blastDamage.ts` owns the blast: centred where a shot lands, or for a detonation where the unit that goes off stands (`inPersonBlastCentre`); it reaches units and animals, and a blast delivered in person spares its own side, read with the teams (`projectileRules.blastSparesOwnSide`). `animalDamage.ts` (v0.3.238) is the one place a blow on an animal is dealt, because a wolf or a boar is a resource with a wildlife state and neither the unit path nor the blast's unit query reaches one.
        - `buildingLoss.ts` captures the last standing structure before combat removes it. It records witnesses at impact and projects only what each viewer could see. This render history stays outside the save and rebuilds on replay across the hit.
        - `buildingHitDamage.ts` (NEW work 140) — the bridge half of the one seam every hit on a building reads: the building's armor from its type and its owner's age and researched set, the attacker's attack from its type and its owner's technologies, civilization, age and side, and DE's per-class damage between them. The melee delivery calls it when a blow lands and the projectile pass when a shot lands, so neither keeps a damage rule; the panel's two armor rows read `currentBuildingArmor` from it. The pure halves are `simulation/buildingArmor.ts` (DE's building armor by age and technology, Masonry's reach) and `simulation/buildingAttack.ts` (DE's attacks in the building classes, Sappers, Siege Engineers, the civilization lines and the damage formula), held to `tests/content/fixtures/deBuildingCombat.json`.
        - `optionsRules.ts` — train/research/market/build option lookup.
        - `researchAvailability.ts` — shared "why is this research unavailable" reason engine (agent-affordances 2026-06-11); consumed by the queue.research validator's `cannot_research` message and by `buildingOptionsOps` so the two surfaces never disagree.
        - `buildingOptionsOps.ts` — `getAgentBuildingOptions(ownerId)`: per completed owned building type, research available/locked (with reasons) + trainable units + the villager build menu. Read-side payload for the LLM-agent snapshot, exposed on `SimulationBridge`.
        - `ownerCosts.ts`, `commandAvailability.ts` (work 125) — WHAT A PLAYER PAYS, and what the card says about it. `ownerCosts.ts` holds the one per-owner price for each kind of purchase: `ownerTrainingCost` (civilization unit rules and Shipwright), `ownerResearchCost` (civilization research discounts; Spies priced live from the world, 200 gold per living enemy villager, halved by Atheism), `ownerConstructionCost` (civilization and team discounts), `ownerMarketFeeRate` and `ownerMarketBuyCost` (Guilds). Every charge (`trainingMarketOps.ts`, `constructionStartOps.ts`), every validator that gates one, the rejection toasts (`humanInputOps.ts`) and the agent's research prices read it. `commandAvailability.ts` computes, beside the option lists, why each drawn command refuses (`SelectionState.unavailableCommands`) and what each drawn train, research and build command costs (`SelectionState.commandCosts`), both from those seams, so the HUD quotes the simulation's price and prices nothing itself (spec §14.2); `tests/architecture/hudPricesFromSimulation.test.ts` refuses a cost table, pricing function or price getter named under `src/ui`, and `tests/ui/shownPriceCensus.test.ts` pays every quoted price through the real panel.
        - `commandValidatorDeps.ts` — single construction site for the per-command semantic-validator dep bags (factored out of `wireBridgeOps` when the actionable-message collaborators pushed it past its line budget).
        - `renderStateOps.ts`, `debugSnapshotOps.ts`, `economyStateOps.ts`, `saveGameOps.ts` — read-side projections to the HUD/test surface. `renderStateOps.ts` applies the final current-player visibility predicate to the raw store, reconciles active attack overlays even when a stationary attacker has no ordinary ECS diff, and exposes only prior positions that were visible in the prior frame and remain current visible identities. Recorder checkpoints persist per-perspective cue suppression before snapshot publication, while `RenderStore` keeps a renderer-local tombstone as defense in depth; live and replay `visibleEntities` surfaces consume the filtered state, while `entityCount` deliberately remains an all-world alive debug/performance metric. `saveGameOps.ts` emits schema-2 blobs (`seed + worldSnapshot`) after flushing accessors, Tier-3 state, and pending commands into `world.state`, then removes recorder-only attack cues from the detached user-save snapshot.

        `createSimulationBridge.ts` imports from `bridge/` rather than re-declaring any of this. The four shared types in `sharedTypes.ts` are re-exported from the facade so external `SimulationBridge` consumers keep stable import paths.
      - `mapGeneration/` — deterministic procedural map generators and the
        spawn-list helper that enforces one-resource-per-cell. Hosts the
        default + Black Forest + Arena generators plus the shared terrain
        helpers (`paintDisc`, `createBaseTerrain`, etc.) and the starting
        offset tables (`STARTING_SHEEP`, `FOREST_PATCHES`, …).
      - `fixtures/` — per-category modules that export every vitest-driven
        fixture factory (conquest, economy basics, age progression, combat
        matchups, siege, monastery, castle defense, AI, wonder/relic,
        selection, sheep, scenario validation). The `fixtures/index.ts`
        barrel is the single place the `prototypeScenario.ts` dispatcher
        imports from.

### `src/input/`

  - `input/` — renderer-neutral hit testing, unit classification, standalone
    isometric camera control, DOM pointer normalization, drag/middle pan state,
    click selection, and context-command dispatch. Raised entity clicks consume
    AoE recipe-projected hit regions promoted only at matching presented
    epoch/revision; context loss or stale presentation fences interaction. Exact
    click history can reorder only the current target set. Input imports neither
    Three.js nor DOM/GPU renderer objects.

### `src/rendering/`

  - `foundry/` supplies game geometry inside the existing scene. `scripts/foundry/build.mjs` bakes a sibling Form Foundry catalog and pinned free GLBs into local packs, animation samples and art credits. `artwork.ts` lists the packs. `postcards.mjs` renders setup art and a shared selection sheet in Chromium. The offline tools stay outside the runtime import graph. Normal builds consume the committed outputs.
  - `foundry/constructionStage.ts` maps progress and earned health to shared mesh variants. `buildingMesh.ts` dresses the model, raises the site or cuts the structure and computes simplified shadows from the surviving triangles. `buildingScale.ts` keeps the same transform across placement, drawing, fire and picking. `buildingWear.ts` and `flameMaterial.ts` own surface wear and moving light.
  - `foundry/fallingBuildings.ts` draws witnessed losses in the scenery batch without registering hit surfaces. `collapseParts.ts` keeps connected faces together. `collapseMotion.ts` poses the sections and dust on the displayed simulation clock. Both ground packing paths keep the same temporary dirt mask.
  - `renderViewTypes.ts` defines `ProjectedEntityView` and `ProjectedWork`. The visibility projector supplies local hauls and visible harvest stages. `scripts/foundry/carve.mjs` packs the project’s load and woodlot recipes alongside the other baked artwork. The renderer poses loads on the worker, varies cut timber by species and uses `quarry.ts` when decoding a worked ore face. `hearth.ts` turns local flue positions into smoke in the existing effects batch. `aoeVoxelTerrainDecor.ts` adds wildflowers to the grass batch.
  - The game adapter supplies one prepared model frame alongside the voxel snapshot. `modelSelection.ts` chooses each body. `displayedRam.ts` uses the visible wall or its witnessed loss to place the axle line. The model, shadow, interaction surface and markers share the displayed position. `ramStroke.ts` applies the beam and suspension transforms in the moving carriage frame. Each part enters the same rigid and cover batches as the running gear. The displayed layers share one camera, renderer, simulation clock and fog projection. `WorldModels` submits batches of posed actors, scenery, effects, previews, obscured silhouettes and memory. `rolling.ts` derives wheel travel and axle transforms from the same dimensions used to fit each chassis. The renderer, sun map, picking and occlusion cues share the wheel meshes. The trader combines a rigged horse and a rigid wagon in one selection. `placeBuilding.ts` submits building parts, sails, reflections and roof effects. `poseAtlas.ts` shares the sampled animation matrices between color, depth and selection. `SunShadows.ts` opts into the existing directional light on textured hardware ground. The built-in renderer expands the projected profiles for other tiers into one ordered triangle stream in `ProjectedShadows.ts`. It submits the remaining batches to Voxel. Standalone and injected runtimes still receive every batch. Previous procedural recipes below still cover construction, effects and fallback geometry.
  - `shipSection.ts` fits the hull to five samples from the same wave field as the ground. Use this transform for rigging, oars, picking and cover. `ShipWakes.ts` draws contact, speed-dependent wash, spray at the posed blades and small disturbances around fish. Clip all of them to the current frame's visible water.
  - On the sun map tier, `WaterReflections.ts` draws visible hulls, oars, standards, piers and nearby trees into one half-resolution target capped at 1,280 pixels on its longer axis. The ground invokes this pass with the current camera. The detached batch never enters the world scene or picking. The wave normal bends its image where the receiving tile is both visible and water. The target and batch belong to `WorldModels` and are released with it.
  - `ModelSurfaces.ts` projects only eligible faces from current instance slots on demand. The renderer fences all interaction by the accepted and presented revisions and epoch. Procedural features keep their own shapes. No renderer data flows back into world state or recordings.
  - `GroundContacts.ts` shares one alpha map and one instance list across visible land figures on the hardware sun path. A changed device invalidates the paused geometry once. A terrain neighbour mask keeps glints and tufts within the explored edge. See [world presentation and frame ownership](../design/world-presentation.md) for lighting, device recovery, time, cache invalidation, compact controls and replay constraints.

  - `rendering/` owns isometric projection, interpolation, view contracts and
    visual roles. `AoeVoxelWorldRenderer` shares a single Three.js scene with
    the runtime. Natural uses ACES filmic tone mapping at exposure 1.5 and
    an encoded explored-terrain brightness of 0.6. There is no switch or stored preference.
    `aoeDeGround.ts` draws the ground on one textured plane. Surface textures
    come from `aoeDeGroundDetail.ts`. `aoeDeGroundData.ts` packs per-cell kind,
    dirt and fog, with reuse between ticks in `aoeDeGroundPacking.ts`.
    `aoeDeGroundShader.ts` supplies the shader to Three's Lambert material.
    Unexplored ground stays black. Never blend in the terrain type of a cell
    the viewer has yet to discover. `aoeDeGroundTier.ts` detects the device
    at initialisation and restoration. Software rasterisers sample one layer
    per pixel. Other devices blend layers. The test override is
    `aoe2:de-ground-tier` in local storage.
    `rendering/voxel/` owns the sole world adapter,
    procedural art, feedback parts, and Three runtime integration.
    `aoeVoxelSnapshotDelta.ts` submits public runtime deltas for unchanged-object omission and sparse stable-order instance updates. `aoeVoxelTranslucentBounds.ts` forces a full batch when sparse conservative bounds would change transparent sorting; epoch, descriptor, layout or resynchronization changes use a full snapshot, retained for rollback.
    The adapter (`aoeVoxelAdapter.ts`) poses on each frame only what can have
    changed (work 130): `aoeVoxelEntityPrep.ts` keeps a still entity's parts
    (a building, a resource that is not wildlife, anything remembered) while its
    projected view is equal field by field, and poses units, wildlife and
    anything striking every frame. `aoeVoxelTerrainFrame.ts` keeps visible
    detail between frames. The adapter submits no terrain chunks.
    `aoeVoxelLaneBatches.ts` splits the opaque surfaces into terrain, still and
    moving lanes that keep their revision while unchanged, so the runtime keeps
    those batches, while the translucent shadow and memory lanes stay one batch
    each, because their in-batch order is what makes a pixel blend once.
    `aoeVoxelDaylight.ts` is the one source for the daylight rig the renderer
    hands to the runtime AND for the sun projection every entity's ground
    shadow is drawn from. The shadow splits in two: `aoeVoxelShadowShape.ts`
    owns the SHAPE — it reads a caster's solid parts as a vertical profile of
    at most four height bands and tiles the union of their swept footprints
    with non-overlapping triangles, so nothing in the shadow path names a
    recipe or an entity type and a shape change moves its own shadow —
    and `aoeVoxelCastShadows.ts` owns WHERE the pieces sit in depth: a
    per-cell level, plus `resolveShadowLevels`, the whole-lane pass that
    lifts casters the cell rule cannot separate (two in one cell), which
    the shadow lane runs while batching (`aoeVoxelLaneBatches.ts`), so two overlapping shadows
    never rasterise at one height. The lane draws on its own flat triangle
    geometry (`aoeVoxelShadowWedge.ts`) rather than the shared cube, because a
    silhouette is a polygon and a box instance can only be a parallelogram;
    a caster standing on a flat pad wider than itself also draws the part of
    its shadow that lands on that pad, at the pad's height, clipped to it.
    `AoeVoxelPresentationCoordinator.ts` converts displayed bridge and
    interaction state into snapshots, draws unit roots through the
    displayed-position smoother (`rendering/displayedPositionSmoother.ts`: the
    sim's sampled trajectory replayed one step cadence behind, so a walk is
    continuous motion rather than a move-and-stop pulse — at any frame pace, a
    coalesced frame included), and drives AoE-owned
    smooth root/facing presentation; `aoeVoxelBuildingDetails.ts` owns the exhaustive concrete-type
    facade/prop layer appended to completed role recipes, keeping construction
    generic and using the same prepared parts for drawing and silhouette hits;
    `aoeVoxelUnitRecipeContext.ts` centralizes scaled procedural part authorship;
    `aoeVoxelUnitVisualProfiles.ts` exhaustively selects armor, headgear, shield,
    mount, weapon, tier, and signature identity for all 34 concrete unit types;
    and the humanoid, mounted, siege, and monk recipe modules build those profiles
    through bounded shared family grammars. Exhaustive per-`UnitType` descriptors
    in `aoeVoxelUnitAttackRigs.ts` own controlled parts, pivots, pose style, and
    bounded melee reach; `aoeVoxelUnitAttackPoseStyles.ts` transforms each visible
    weapon compound, while `aoeVoxelUnitAttackGeometry.ts` owns the shared rigid
    math. `aoeVoxelUnitAttackSampling.ts` maps an authoritative hit to the authored
    impact keyframe and smooth recovery, and `aoeVoxelUnitAmbientAnimation.ts`
    suppresses competing transforms on attack-controlled parts. Prepared unit
    recipes remain the single source for both presented matrices and silhouette
    hits; `aoeVoxelOverlayParts.ts` emits selection,
    drag marquee, placement, authored-height health, hit, and death feedback into
    normal rigid-instance lanes;
    `AoeVoxelWorldRenderer.ts` owns direct capture, metrics, context lifecycle,
    disposal and snapshot ownership. The built-in runtime reads retained geometry,
    materials and unchanged batches. Standalone snapshots and custom runtimes
    get detached arrays. The monotonic animation clock is supplied to Voxel harmonic
    presentation and AoE hit geometry. It advances only on positive simulation
    display deltas, freezes on pause, and rebases without decrement on a bridge
    swap or replay rewind. Water uses displayed time directly. Its four phase
    angles and wrapping texture offsets are part of the ground update and
    roll back with it if a bridge swap fails.

### `src/ui/`

  The HUD caches terrain and fog layers per minimap canvas. A detached comparison guards against a same-tick load, camera resize or a changed player. Markers, alerts and the viewport stay live. Portrait boxes have a stable size before their shared image arrives. The lobby loads only the current map illustration until play begins.

  - `ui/` — DOM HUD controller. `ui/hud/` hosts `createHudController.ts` (top-bar + side panels), `hudTemplate.ts` (extracted HTML template), `saveLoadPanel.ts`, `selectionPanel/` (render helpers, command buttons, `commandGroup.ts` for a card group's section, and — v0.3.187 — `buildPages.ts`/`buildPalette.ts` for DE's two-page command card, and — work 146 M2 — `groupPanel.ts`, DE's group panel of one icon per selected unit with its hit-point bar, its click rules and the bars written in place every frame, and `pressHold.ts`, which holds the panel's redraw from a press inside it to the release so the click lands, and — work 148 M1 — `productionQueue.ts`, DE's production queue as icons, a consecutive run stacked into one with its count, with one bar for the item in production and the housing message), `tooltips.ts` (the shared tooltip's controller; since work 148 M1 a control the panel redraws keeps its tooltip by its key while the pointer is still on it) and `tooltipCopy.ts` (the tooltips' copy, split from `tooltips.ts` in work 148 M1), `commandCardKeys.ts` and `buildingCardKeys.ts` (work 142: DE's default command-card keys, each cited to the install's `hotkeys.json`, which `app/bootstrap/commandCardHotkeys.ts` registers; a building's card is also drawn in DE's slot order), `minimap.ts`, `minimapInput.ts` (NEW v0.3.223 — both minimap mouse buttons, split out of `createHudController.ts` at 498 of the 500-line ceiling: left pans, right issues the selection's context order at that cell, both through the SAME diamond inversion so neither can act on a cell the other would reject, plus the `contextmenu` suppression the canvas's own `preventDefault` does not reach), etc. `ui/annotation/` hosts the annotation form + marker-list panel (Spec 2 v0.1.5 + replay-mode flips from v0.1.8). `ui/replay/` (NEW v0.1.12) hosts `replayLoadDialog.ts`, the unified `ReplayLoadDialog` modal that consolidates the three replay-load sources (live session, prior session, file import) under a single HUD entry point.

### Other folders

- `tests/` — Vitest unit/integration tests and Playwright browser tests
- `scripts/` — content and build scripts
- `design/` — game design spec, stat CSVs, implementation plan
- `generated/` — build-time content output (`generated/content/content.json`)
- `docs/` — architecture, design decisions, work records, engine feedback, learning, debugging

## Runtime layers

The runtime is layered and the boundaries are intentional.

```
civ-engine World ──► Simulation bridge ──► projected render frame ──► AoE voxel adapter ──► voxel/three ──► one world canvas
        ▲                       │                                             ▲
        │                       └──► DOM HUD/minimap                         │
        └────────────────────── commands ◄── AoeVoxelGameView input/camera ─┘

design/stats ──build──► generated/content.json ──load──► Simulation bridge
```

- `civ-engine` owns authoritative simulation state and deterministic ticking. All
  gameplay rules, combat, economy, progression, and AI policy live behind this
  boundary through ECS systems, queries, and commands.
- The simulation bridge (`src/game/simulation/`) owns repo-specific systems and
  scenario setup. It runs on top of `civ-engine` primitives and exposes a stable
  surface to the standalone voxel view and HUD. Successful unit hits also enter
  a bounded, fog-witnessed presentation feed whose event tick is the visible
  impact keyframe; the first actual root change records a one-tick cancellation
  handoff. Recording snapshots preserve that disposable feed across replay
  checkpoint starts, while ordinary saves remove it. The raw render store is
  filtered at this bridge boundary so hidden entities, prior positions, attack
  cues, and visible-entity HUD surfaces do not escape the selected fog perspective. Routine render metrics deliberately count all alive entities and read existing ECS metrics. The AoE-specific
  `getDebugSnapshot()` remains an explicit on-demand diagnostic; full
  `WorldDebugger.capture()` serialization is not constructed by this bridge or
  the per-tick render path.
- `AoeVoxelGameView` is the sole renderer host. It advances the live bridge,
  updates renderer-neutral camera/input controllers, presents the AoE-owned
  voxel snapshot, and frames one Three canvas. Fog, selection, drag marquee,
  placement, health, hit, attack-pose, and death feedback are snapshot data, not a second
  paint layer.
  The view owns no gameplay state.
- The sibling `voxel` package owns only reusable render contracts, validation,
  chunk meshing, bounded injected-time rigid-instance playback, Three resource
  presentation, capture, metrics, and disposal.
  AoE concepts and authoritative state never cross that package boundary.
- One textured plane handles land, shore and water. Rigid instances provide low ground detail. The water surface in `seaSurfaceShader.ts` uses the directional waves in `seaState.ts` and one wind texture baked by `windRipples.ts`. A filtered distance field uses known land only. Water adds no instance lanes and has no picking geometry. Ship and fish picks use the models.
- The DOM HUD is a pure consumer of render frames and selection state, prices
  included (`SelectionState.commandCosts`). It emits
  commands through the same seam as right-click orders from the voxel view.
- Content flows one-way: design CSVs under `design/stats/*.csv` are normalized at
  build time into `generated/content/content.json`, which the simulation loads.
  The generated file is not committed.

## Determinism contract

- `bridge/humanCommandBoundary.ts` and `humanCommandCodec.ts` stage detached human gestures separately from autonomous intentions. `commandTransfer.ts` fences reentrant transfers. Live steps submit the human queue before AI. Schema 3 stores this queue in `aoe2.pendingHumanCommands`. Schema 1 and 2 hydrate without a queue. Only replay worlds with the historical layout keep the key absent and use the old walk tie order.
- `bridge/humanQueueOutput.ts` publishes this queue before the final two output systems. Executed moves also publish the Monk task map. The normal output tail still owns dirty task changes. `replayScoreTimer.ts` selects the publication behavior from the recorded system list at every seek. Older recordings without that system keep sparse output.
- `moveDestinationSearch.ts` derives a stable remaining walk on a cold route cache. The goal, movement permissions and occupancy revision bound reuse. `worldOccupancyAllocators.ts` precomputes the fixed search order and iterates it only as needed. Transient route and graphics caches never become inputs to a replay.
- `scripts/replay-inspect-lib.mjs` checks coverage, submission outcomes, executions, events and ordered state through the installed civ-engine replayer. Its `--trace` mode also compares published changes for each tick. `app/frameTimings.ts` reports recent scheduled frame intervals. `browserTestGlobals.ts` owns the active instance of the diagnostic browser hooks through teardown and hot reload.

- Seeds are reproducible from `?seed=<name>` URL parameters for fixtures.
- Commands and fixed-step ticks are the only sources of state change.
- Render interpolation is a display concern; it does not feed back into simulation
  state. Each live unit's drawn root replays that unit's own recent sim samples a
  step cadence behind (`rendering/displayedPositionSmoother.ts`, delay from
  `rendering/unitStepCadence.ts`) and never extrapolates past the latest sample.
  A discontinuity is a jump in SPACE, not in time: a move longer than the gap
  it crossed could have carried THAT ENTITY (its own per-tick ceiling from
  `unitStepCadence.maxTilesPerTickFor` — 1.5 tiles for a whole-cell mover, 0.75
  for a unit, which provably cannot exceed two fine steps in a tick — capped at
  the five ticks a frame can coalesce), a rewind, a bridge swap, a generation change and a fresh
  sighting all snap, while a forward tick GAP glides — a frame that coalesced
  two or three ticks, which is every frame on a machine below 10 fps, brackets
  the gap with two observed sim positions and is ordinary walking seen at its
  endpoints. Snapping it instead stood the picture still on exactly those
  machines (v0.3.192; the gap was a reset until then). Click hit-testing prefers
  the displayed entity so the player's perceived target matches the authoritative
  target.
- Units belong to a **domain** (`src/game/simulation/unitDomain.ts`): land or water, and the two are complementary — no cell admits both, and water admits only ships. Terrain passability, pathing, trained-unit spawn placement, and scenario spawn validation all read the domain rather than testing for specific unit types. A new water unit needs no naval branch anywhere; it needs an entry in `WATER_UNITS`.
- Randomness is **counter-based, never a stored stream.** The only chance in the simulation is the projectile to-hit roll (spec §10.4), and it is a pure hash of the shot's identity — launch tick, attacker id, target id, projectile id. There is no seeded RNG object and no RNG state in saves. Any future chance mechanic must follow the same rule: derive it from already-serialized facts, because a stateful stream desynchronises replays the moment the number or order of draws changes.
- Fine-grid transforms remain authoritative simulation components. Systems must publish replacements through `World.setComponent`; modifying a retrieved component object in place is outside the diff/render/replay contract and is prohibited.

## Test boundaries

- Vitest (`npx vitest run`) covers simulation, content normalization, and scenario
  behavior. These tests drive simulation directly; they do not start a browser renderer.
- Playwright (`npm run test:browser`) drives the built preview app and asserts
  render-state and command flow end-to-end. Fixture seeds keep runs deterministic.
- `npx tsc --noEmit` and `npx vite build` gate type and build health.

## Where new work belongs

- A new gameplay rule, unit behavior, or AI change → simulation bridge or
  `civ-engine` (flag an engine gap in `docs/engine-feedback/current.md` if the
  engine lacks the primitive).
- A new AoE render treatment → `src/rendering/voxel/` as snapshot data/recipes;
  a new world input control → `src/input/` plus `AoeVoxelGameView`. Add a
  renderer-neutral diagnostic and visible browser evidence where needed.
- A new HUD element → `src/ui/` consuming render frames and selection state.
- New content → `design/stats/*.csv` plus any normalizer work in `scripts/`.
