import { RenderAdapter, type EntityRef } from 'civ-engine';

import { clamp, toEngineWorld } from './bridge/pureHelpers';
import { createProjector } from './bridge/visibility';
import { createWorld } from './bridge/createWorld';
import { countResourceWorkers } from './resourceWorkerCounts';
import { visibilityStateFromSave } from './saveBlobReaders';
import { LayeredVisibilityMap } from './bridge/layeredVisibilityMap';
import { createRenderStateOps } from './bridge/renderStateOps';
import { createRenderInvalidation } from './bridge/renderInvalidation';
import { createTickHaltState, tryTick } from './bridge/tickHaltGuard';
import {
  STEP_REFUSED_HALTED,
  STEP_REFUSED_MATCH_OVER,
  STEP_REFUSED_PAUSED,
  stepAdvanced,
  stepAdvancedThenRefused,
} from './bridge/stepReport';
import { admitHumanCommand } from './bridge/humanCommandBoundary';
import { guardLiveStep } from './commandTransfer';
import { DEFAULT_SEED, HUMAN_PLAYER_ID, TPS, createPrototypeScenario } from './prototypeScenario';
import { RenderStore } from './renderStore';
import { createRenderMetricsCapture } from './renderMetricsCapture';
import { SAVE_SCHEMA_VERSION, isSupportedSaveSchema } from './saveSchema';

// MemoryEntry has moved to `bridge/memoryTypes` — re-export so external
// consumers of this module's types still resolve.
import type { CreateSimulationBridgeOptions } from './createSimulationBridgeOptions';
// The SimulationBridge contract lives in `simulationBridgeTypes.ts`; the
// re-export keeps every existing `from './createSimulationBridge'` import.
export type { SimulationBridge, StepRefusal, StepReport } from './simulationBridgeTypes';
import type { SimulationBridge, StepReport } from './simulationBridgeTypes';
import type { ActionType, GarrisonRelease } from './types';
export type { MemoryEntry } from './bridge/memoryTypes';

// agent-affordances B: payload types for getAgentBuildingOptions,
// re-exported so SimulationBridge consumers import from the facade.
export type {
  AgentBuildingOptions,
  AgentBuildingTypeOptions,
  AgentBuildOption,
  AgentLockedResearch,
  AgentResearchOption,
} from './bridge/buildingOptionsOps';


// Bridge constants live in `bridge/bridgeConstants.ts`.

// V4-19: shared bridge-side types live in `bridge/sharedTypes.ts`. The
// orchestrator re-exports them so external `SimulationBridge` consumers
// keep their existing import paths.
export type {
  UnitCommand,
  MonkTask,
  ConstructionState,
  TrebuchetPackState,
} from './bridge/sharedTypes';

// CombatState / BuildingCombatState / BuildingHealthState / WildlifeState
// shapes live in `bridge/systems/systemTypes` (shared with the per-system
// factories). CachedMovePath shape lives in `bridge/bridgeState`.

export type { CreateSimulationBridgeOptions };

export function createSimulationBridge(
  seed = DEFAULT_SEED,
  options: CreateSimulationBridgeOptions = {},
): SimulationBridge {
  const savedGame = options.savedGame;
  if (savedGame && !isSupportedSaveSchema(savedGame.schema)) {
    throw new Error(
      `Save schema mismatch: expected 1, 2 or ${SAVE_SCHEMA_VERSION}, got ${savedGame.schema}.`,
    );
  }
  // When loading, the seed comes from the blob so the new World's
  // deterministic rng matches the original simulation byte-for-byte.
  const effectiveSeed = savedGame ? savedGame.seed : seed;
  // Built here, not inside createWorld, because the fog map has to be the same
  // size as the world — and both take it from THIS scenario, since generating
  // the seed twice would be two maps that merely look alike.
  const freshScenario = savedGame
    ? null
    : createPrototypeScenario(effectiveSeed, options.playerCount);
  const visibility = savedGame
    ? LayeredVisibilityMap.fromState(visibilityStateFromSave(savedGame))
    : new LayeredVisibilityMap(freshScenario!.width, freshScenario!.height);
  let prepareRender: (() => void) | undefined;
  const {
    world,
    humanCommands: { gesture, drain },
    isMatchRunning,
    saveGame,
    getEconomyState,
    getPopulationState,
    getUnitRecallIds,
    countIdleVillagers, countIdleMilitary,
    selectNextIdleMilitary, selectNextIdleVillager,
    assignControlGroup,
    appendControlGroupToSelection,
    ungroupSelection,
    recallControlGroup,
    getPlayerAge,
    getPlayerResources, getBuildingLosses,
    getSharedVisionOwners,
    isFoundationHiddenFrom, getCarriedRelics,
    getPlayerCivilization,
    getResearchedTechnologies,
    getConstructionCost,
    getMatchState,
    getInFlightProjectiles,
    setSelectionStance,
    setSelectionFormation, issueDropOffResources, issueDropRelic, issueSeekShelter, issueStop,
    issueAttackMoveCommand,
    issueAttackGroundCommand,
    issuePatrolCommand,
    getSelectionState,
    getPlacementPreview, getAgentBuildingOptions, findOpenPlacementAnchorsNear,
    getEntityHealth, getWildlifeAlive, getUnitWork, getBuildingContact, getRecentUnitDeaths, getRecentUnitAttacks, getRecentPlayerHits,
    selectEntityAtCell,
    selectEntityById,
    selectOwnedUnitsByTypeInRect,
    filterSelectableUnitIds,
    selectUnitsByIds,
    addUnitsToSelection, removeFromSelection,
    selectByRefs,
    selectUnitsInBox,
    clearSelection,
    issueContextCommand,
    issueContextCommandAtEntity: issueContextCommandAtEntityInternal,
    issueMoveCommand,
    issueAction,
    queueTrainUnit,
    queueResearch,
    issueMarketAction,
    sendTribute,
    listTributeTargets,
    humanTributeFeeRate,
    beginBuildingPlacement,
    confirmBuildingPlacement,
    isSelected,
    consumeOutOfBandRenderChange,
    consumeCommandRejection,
    getDebugSnapshot,
    isCellPassableForUnit,
    getFogMemoryEntities,
    getHumanFogMemorySize,
    getSelectedEntityRefs,
    pendingCommands,
  } =
    createWorld(effectiveSeed, visibility, savedGame, 'live', {
      prepareRender: () => prepareRender?.(),
      disableAiForOwners: options.disableAiForOwners,
      forceAiForOwners: options.forceAiForOwners,
      disableAiAttacks: options.disableAiAttacks,
      playerCount: options.playerCount,
      gameLength: options.gameLength,
      civilizationsByOwner: options.civilizationsByOwner,
      teamsByOwner: options.teamsByOwner,
      difficulty: options.difficulty,
      victory: options.victory,
      resourcePreset: options.resourcePreset,
      populationCap: options.populationCap,
      scenario: freshScenario ?? undefined,
    });
  const renderStore = new RenderStore();
  const renderAdapter = new RenderAdapter({
    world: toEngineWorld(world),
    projector: createProjector(
      visibility, HUMAN_PLAYER_ID, effectiveSeed, isSelected, getEntityHealth,
      getRecentUnitDeaths, getRecentUnitAttacks, getWildlifeAlive, getUnitWork,
      getInFlightProjectiles,
      // Allies' vision (DE: from the first frame) and, with Spies, everyone's.
      // Read per frame so researching Spies mid-match takes effect at once.
      () => getSharedVisionOwners(HUMAN_PLAYER_ID),
      // v0.3.105: buildings carry their owner's building set.
      (owner) => getPlayerCivilization(owner),
      getBuildingContact, getBuildingLosses,
    ),
    debug: createRenderMetricsCapture(world),
    send(message) {
      renderStore.apply(message);
    },
  });

  // 'on-read' (createSimulationBridgeOptions.ts): no projection while the
  // world steps; each read projects the whole world once.
  const projectOnRead = options.renderProjection === 'on-read';
  if (!projectOnRead) {
    prepareRender = createRenderInvalidation(world, renderAdapter, consumeOutOfBandRenderChange, getSelectedEntityRefs);
    renderAdapter.connect();
  }

  function refreshRenderProjection(): void {
    renderAdapter.disconnect();
    renderAdapter.connect();
  }

  // Iter-3 V3-19 / iter-1 H-4: per-tick memo for getRenderState. Bumped
  // every time the projector re-runs (out-of-band change consumed)
  // OR every world-tick (handled at the start of step()). The cache
  // key in getRenderState includes this counter so any change to the
  // projected entities invalidates the cache automatically.
  let renderStoreVersion = 0;

  function flushOutOfBandRenderChange(): void {
    if (consumeOutOfBandRenderChange() && !projectOnRead) {
      refreshRenderProjection();
      renderStoreVersion += 1;
    }
  }

  /** What every read of the render store does first. */
  function projectForRead(): void {
    if (!projectOnRead) {
      flushOutOfBandRenderChange();
      return;
    }
    consumeOutOfBandRenderChange();
    try {
      renderAdapter.connect();
    } finally {
      renderAdapter.disconnect();
    }
    renderStoreVersion += 1;
  }

  // Render-state assembly + per-tick memo lives in `bridge/renderStateOps`.
  // v0.3.116: live-facade tally of successful bell rings — audio-only, not
  // sim state, not persisted; replays return 0 and stay silent.
  let townBellRings = 0;
  // v0.3.118: one ack per successful user ORDER GESTURE (not per unit) —
  // the audio's soft click. Live-facade only, like the bell tally.
  let orderAcks = 0;
  const ack = (didIssue: boolean): boolean => {
    if (didIssue) orderAcks += 1;
    return didIssue;
  };
  const { getRenderState: getRenderStateInternal } = createRenderStateOps({
    visibility,
    humanPlayerId: HUMAN_PLAYER_ID,
    getSightOwners: () => [HUMAN_PLAYER_ID, ...getSharedVisionOwners(HUMAN_PLAYER_ID)],
    renderStore,
    getHumanFogMemorySize,
    getFogMemoryEntities,
    getRecentUnitAttacks,
    getRenderStoreVersion: () => renderStoreVersion,
    getCarriedRelics,
    isFoundationHidden: (id) => isFoundationHiddenFrom(id, HUMAN_PLAYER_ID),
  });

  let accumulatorMs = 0;
  // Stops the tick loop when the engine throws WorldTickFailureError. The
  // engine's fail-fast contract (since v0.4.0) marks the world as poisoned
  // on any tick failure; calling step() again would either throw repeatedly
  // or run on inconsistent state. We surface the halt via getHudState() so
  // the failure is visible instead of silently degrading.
  const haltState = createTickHaltState();

  // Spec 2 (annotation-ui v0.1.5) AO-2: a separate manual-pause state bag,
  // distinct from haltState (which carries EngineHaltDetails for actual
  // engine failures). pausedManually is toggled by setPaused(boolean) and
  // gated in step() AFTER flushOutOfBandRenderChange (so render projections
  // continue to flow while paused) and BEFORE the haltState/match-outcome
  // checks. Reusing haltState here would surface manual pause as a tick
  // failure via getHudState().engineHalted.
  const pauseState: { pausedManually: boolean } = { pausedManually: false };
  // LLM-agent harness observer slot (Phase 1 impl-1 H1).
  let agentDispatchObserver: import('./dispatcher').AgentDispatchObserver | null = null;

  const issueContextCommandAtEntity = (entityId: number, options?: { garrison?: boolean; forceAttack?: boolean; queue?: boolean }): boolean => {
    const didIssue = ack(issueContextCommandAtEntityInternal(
      entityId, options?.garrison ?? false, options?.forceAttack ?? false, options?.queue ?? false,
    ));
    if (!didIssue) {
      return false;
    }
    flushOutOfBandRenderChange();
    return true;
  };

  return {
    getMapSize: () => ({ width: world.grid.width, height: world.grid.height }),
    getUnitRecallIds,
    countIdleVillagers, countIdleMilitary,
    selectNextIdleMilitary, selectNextIdleVillager,
    assignControlGroup,
    appendControlGroupToSelection,
    ungroupSelection,
    recallControlGroup,
    getSharedVisionOwners,
    getPlayerCivilization,
    getResearchedTechnologies,
    getConstructionCost,
    step: guardLiveStep(world, (deltaMs: number): StepReport => {
      flushOutOfBandRenderChange();
      // Each of these three used to `return` with nothing said, so a caller
      // could only infer "it declined" from an unchanged tick counter — and
      // could not tell WHICH of the three declined. Two sessions reasoned
      // from a wrong model of this because of it (defect register
      // 2026-09-06). They now name themselves; the constants are shared and
      // frozen so saying so costs nothing on a path taken every frame.
      //
      // Spec 2 AO-2: the manual pause gate is placed AFTER
      // flushOutOfBandRenderChange so render projections continue to flow
      // while paused, and BEFORE the haltState / match-outcome checks so the
      // HUD's engineHalted (which reads haltState.halted) doesn't reflect
      // manual pause. The refusal ORDER is the reporting order: a paused,
      // halted, finished match reports `paused` first.
      if (pauseState.pausedManually) {
        return STEP_REFUSED_PAUSED;
      }
      if (haltState.halted) {
        return STEP_REFUSED_HALTED;
      }
      if (!isMatchRunning()) {
        return STEP_REFUSED_MATCH_OVER;
      }

      // Invalid timing samples must never rewind or poison a partial tick.
      if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > Number.MAX_SAFE_INTEGER) return stepAdvanced(0);
      accumulatorMs += deltaMs;
      const tickMs = 1000 / TPS;
      let ticksRun = 0;

      while (accumulatorMs >= tickMs) {
        // A slow frame can span the end of a match. Never consume another
        // command or tick beyond the point where a one-tick caller stops.
        if (ticksRun > 0 && (pauseState.pausedManually || !isMatchRunning())) {
          accumulatorMs = 0;
          return stepAdvancedThenRefused(ticksRun, pauseState.pausedManually ? 'paused' : 'match-over');
        }
        drain(agentDispatchObserver ?? undefined);
        if (!tryTick(() => world.step(), haltState)) {
          accumulatorMs = 0;
          // The tick that just failed set haltState. Report BOTH halves: the
          // ticks that did run before it, and the halt that ended the call.
          return stepAdvancedThenRefused(ticksRun, 'halted');
        }
        accumulatorMs -= tickMs;
        ticksRun += 1;
      }

      return stepAdvanced(ticksRun);
    }),
    // Spec 2 AO-2: world getter — exposes the engine World instance for
    // RecordingService / AnnotationController / MarkerListPanel.
    get world() {
      return world;
    },
    setPaused(paused: boolean) {
      pauseState.pausedManually = paused;
    },
    isCellVisibleForOwner(ownerId: number, x: number, y: number): boolean {
      return visibility.isVisible(ownerId, x, y);
    },
    getSelectedEntityRefs,
    // Spec 2 AO-2 (impl-1 review fix): return void per DESIGN §7 contract.
    // Callers pre-filter through world.isCurrent so a "did anything
    // select?" boolean isn't part of the contract; selectByRefs's internal
    // boolean is opaque to public consumers.
    select(refs: readonly EntityRef[]) {
      selectByRefs(refs);
    },
    getRenderState() {
      projectForRead();
      return getRenderStateInternal();
    },
    getRenderInterpolationAlpha() {
      const tickMs = 1000 / TPS;
      if (tickMs <= 0) {
        return 1;
      }

      return clamp(accumulatorMs / tickMs, 0, 1);
    },
    getHudState() {
      if (projectOnRead) projectForRead();
      const debugState = renderStore.getDebug();
      const frame = renderStore.getFrame();
      const metrics = debugState?.metrics;
      const tickDurationMs = metrics?.durationMs.total ?? 0;

      return {
        tick: renderStore.getTick(),
        entityCount: debugState?.entityCount ?? 0,
        visibleEntities: getRenderStateInternal().entities.length,
        visibleCells: frame?.visibleCells.length ?? 0,
        exploredCells: frame?.exploredCells.length ?? 0,
        tickDurationMs,
        fpsTarget: TPS,
        worldSize: `${String(world.grid.width)}x${String(world.grid.height)}`,
        seed: effectiveSeed,
        currentAge: getPlayerAge(HUMAN_PLAYER_ID),
        playerResources: getPlayerResources(HUMAN_PLAYER_ID),
        resourceWorkers: countResourceWorkers(world, HUMAN_PLAYER_ID),
        population: getPopulationState(HUMAN_PLAYER_ID),
        matchState: getMatchState(),
        engineHalted: haltState.halted,
      };
    },
    getEconomyState,
    getPopulationState,
    getSelectionState,
    getMatchState,
    getInFlightProjectiles,
    getRecentUnitAttacks,
    getRecentPlayerHits,
    // Delete key (v0.3.114): one entity per press — the PRIMARY selection —
    // and only your own; the validator re-enforces ownership at the door.
    deleteSelectedEntity: gesture(() => {
      if (!isMatchRunning()) return false;
      const id = getSelectionState().selectedEntityId;
      if (id === null) return false;
      const result = admitHumanCommand(world, 'entity.delete', {
        entityId: id,
        requestedBy: HUMAN_PLAYER_ID,
      });
      return result.accepted;
    }),
    // Shift+Delete (work 142): one `entity.delete` per selected entity, whose
    // validator refuses any the player does not own (a unit converted while
    // selected stays in the selection).
    deleteSelectedEntities: gesture(() => {
      if (!isMatchRunning()) return 0;
      return getSelectedEntityRefs().filter((ref) => admitHumanCommand(world, 'entity.delete', {
        entityId: ref.id,
        requestedBy: HUMAN_PLAYER_ID,
      }).accepted).length;
    }),
    setSelectionStance: gesture(setSelectionStance),
    setSelectionFormation: gesture(setSelectionFormation),
    issueDropOffResources: gesture(() => ack(issueDropOffResources())),
    issueDropRelic: gesture(() => ack(issueDropRelic())),
    issueStop: gesture(() => ack(issueStop())),
    issueSeekShelter: gesture(() => ack(issueSeekShelter())),
    issueAttackMoveCommand: gesture((x: number, y: number) => ack(issueAttackMoveCommand(x, y))),
    issueAttackGroundCommand: gesture((x: number, y: number) => ack(issueAttackGroundCommand(x, y))),
    issuePatrolCommand: gesture((x: number, y: number) => ack(issuePatrolCommand(x, y))),
    getPlacementPreview,
    getAgentBuildingOptions,
    findOpenPlacementAnchorsNear,
    // FU4: re-export `getEntityHealth` so vitest cases can probe AI-
    // owned unit health without going through the human-fog selection
    // path. Useful for AI-driven heal / convert / damage assertions
    // against entities the HUMAN_PLAYER_ID can't see.
    getEntityHealth,
    getRecentUnitDeaths,
    selectEntityAtCell,
    selectEntityById,
    selectOwnedUnitsByTypeInRect,
    filterSelectableUnitIds,
    selectUnitsByIds,
    addUnitsToSelection, removeFromSelection,
    selectUnitsInBox,
    clearSelection,
    issueContextCommand: gesture((x: number, y: number, garrison?: boolean, queue?: boolean) => {
      const didIssue = ack(issueContextCommand(x, y, garrison, queue));
      flushOutOfBandRenderChange();
      return didIssue;
    }),
    issueContextCommandAtEntity: gesture(issueContextCommandAtEntity),
    issueMoveCommand: gesture((x: number, y: number, options?: { queue?: boolean }) => ack(issueMoveCommand(x, y, options))),
    issueAction: gesture((actionType: ActionType, release?: GarrisonRelease) => {
      const didIssue = issueAction(actionType, release);
      if (didIssue && actionType === 'ring-town-bell') townBellRings += 1;
      flushOutOfBandRenderChange();
      return didIssue;
    }),
    getTownBellRings: () => townBellRings,
    getOrderAcks: () => orderAcks,
    queueTrainUnit: gesture(queueTrainUnit),
    queueResearch: gesture(queueResearch),
    issueMarketAction: gesture(issueMarketAction),
    sendTribute: gesture(sendTribute),
    listTributeTargets,
    humanTributeFeeRate,
    beginBuildingPlacement,
    confirmBuildingPlacement: gesture((x: number, y: number, options?: { queue?: boolean }) => {
      const didConfirm = confirmBuildingPlacement(x, y, options);
      flushOutOfBandRenderChange();
      return didConfirm;
    }),
    consumeCommandRejection,
    getDebugSnapshot,
    isCellPassableForUnit,
    saveGame,
    pendingCommands,
    setAgentDispatchObserver(observer) {
      // A diagnostic callback must not interrupt a partially submitted FIFO.
      agentDispatchObserver = observer && ((event) => {
        try { observer(event); } catch (error) {
          console.error('Agent dispatch observer failed.', error);
        }
      });
    },
  };
}
