import { shipGroupTargets } from './shipBerths';
import { visibleSelection } from './selectionEntityDetails';
import { currentEntityId } from './pureHelpers';
import { defaultStanceFor } from '../unitStance';
import { DEFAULT_FORMATION } from '../unitFormation';
import { unitFormationsCodec, unitStancesCodec } from './bridgeStateSerialize';
import type { UnitTaskState } from '../types';
import { bootScenarioOrLoad } from './bootScenarioOrLoad';
import { createControlGroupOps } from './controlGroupOps';
import { createSelectionModifierOps } from './selectionModifierOps';
import { createQueuedEntityOrderOps } from './queuedEntityOrderOps';
import { returnToWork } from './shelterWork';
import { createTownBellOps } from './townBellOps';
import { registerBridgeSystems } from './registerBridgeSystems';
import { registerCommandHandlers } from './registerCommandHandlers';
import { buildCommandValidatorDeps } from './commandValidatorDeps';
import { initializeBridgeOutput } from './initializeBridgeOutput';
import { wirePreSeedOps } from './wirePreSeedOps';
import { wirePostSeedOps } from './wirePostSeedOps';
import { createAiIntentionPushers } from './aiIntentionPushers';
import { setReplayWorldContext } from '../replay/replayWorldContext';
import { HUMAN_PLAYER_ID } from '../prototypeScenario';
import { createHumanCommandBoundary } from './humanCommandBoundary';
import { createTributeOps } from './tributeOps';
import { MARKET_TRANSACTION_AMOUNT } from './bridgeConstants';

export type { WireBridgeOpsDeps, WireBridgeOpsResult } from './wireBridgeOpsTypes';
import type { WireBridgeOpsDeps, WireBridgeOpsResult } from './wireBridgeOpsTypes';

export function wireBridgeOps(deps: WireBridgeOpsDeps): WireBridgeOpsResult {
  const {
    world,
    systemMode = 'live',
    state,
    accessor,
    visibility,
    matchState,
    savedGame,
    scenario,
    worldOccupancy,
    tiles,
    selection,
    placementMode,
    isBootstrappingScenarioRef,
    ensurePlayerScoreCounters,
    ensureAiState,
    inFlightTechSetFor,
    clearUnitCommand,
    setUnitCommand,
    getCurrentEntityId,
    getEntityRef,
    getUnitTaskStateInternal,
    enqueueRejection,
    markOutOfBandRenderChange,
    getSeed,
  } = deps;
  // createReplayWorldOnly maps recordings without the human input slot to schema 2.
  const legacyReplay = systemMode === 'replay' && savedGame?.schema === 2;
  const legacyMatchRules = legacyReplay || (systemMode === 'replay' && !!deps.legacyMatchRules);
  const {
    visibilityCell,
    visibilityFingerprints,
    trebuchetStateOps,
    getOrCreateMemoryMap,
    noteMemoryChanged,
    getFogMemoryEntities,
    getHumanFogMemorySize,
    getDebugSnapshot, setAiSitePlacementStats,
    matchEndOps,
    transformOps,
    placeFreshSpawnUnit,
    clearPositionAndSyncOccupancy,
    rebuildWorldOccupancyFromWorld,
    playerQueries,
    getPlayerAge,
    getTrainOptions,
    getResearchOptions,
    getVisibleResearchOptions,
    getMarketOptions,
    getBuildOptions,
    researchUnavailableReason, researchUnavailableSummary,
    createCombatState,
    entityCreateOps,
    addUnitEntity,
    addBuildingEntity,
    addResourceEntity,
    buildingOccupiesCell,
    isTerrainPassableForUnit,
    isTerrainPassableForUnitId,
    isCellBlockedByBuilding,
    isCellPassableForUnit,
    isCellPassableForWildlife,
    isHarvestableResource,
    isPlacementBlocked,
    describePlacementBlockers,
    findOpenPlacementAnchors,
    foundationStart,
    isGarrisonedUnit,
    getActionOptions,
    movementPlanOps,
    getApproachCellsForFootprint,
    findScenarioSpawnPosition,
    findBuildingSpawnPosition,
    clearGathererOrder,
  } = wirePreSeedOps({
    world, state, accessor,
    legacyReplay, legacyMatchRules, visibility, matchState,
    worldOccupancy,
    tiles,
    isBootstrappingScenarioRef,
    ensurePlayerScoreCounters,
    getEntityRef,
    enqueueRejection,
  });

  bootScenarioOrLoad({
    world, scenario, savedGame, matchState, state, accessor, tiles,
    difficulty: deps.difficulty,
    victory: deps.victory,
    resourcePreset: deps.resourcePreset,
    populationCap: deps.populationCap,
    ensureAiState,
    inFlightTechSetFor,
    addBuildingEntity,
    addUnitEntity,
    addResourceEntity,
    findScenarioSpawnPosition,
    buildingOccupiesCell,
    isTerrainPassableForUnitId,
    isCellBlockedByBuilding,
    // A replay world keeps its recording's components (see below).
    upgradeLiveSave: systemMode !== 'replay',
  });

  isBootstrappingScenarioRef.current = false;
  rebuildWorldOccupancyFromWorld();
  if (savedGame && systemMode === 'live') matchEndOps.validateLoadedCountdowns();

  const getUnitTaskState = (id: number): UnitTaskState =>
    getUnitTaskStateInternal(id, isGarrisonedUnit);

  function isMatchRunning(): boolean {
    return matchState.outcome === 'running';
  }

  const postSeed = wirePostSeedOps({
    world, tiles, legacyReplay, legacyMatchRules, ensurePlayerScoreCounters,
    worldOccupancy,
    state,
    accessor,
    visibility,
    selection,
    placementMode,
    inFlightTechSetFor,
    clearUnitCommand,
    setUnitCommand,
    getEntityRef,
    getCurrentEntityId,
    markOutOfBandRenderChange,
    isMatchRunning,
    createCombatState,
    buildingOccupiesCell,
    isTerrainPassableForUnit,
    isPlacementBlocked,
    isGarrisonedUnit,
    isHarvestableResource,
    getActionOptions,
    getApproachCellsForFootprint,
    placeFreshSpawnUnit,
    clearPositionAndSyncOccupancy,
    syncOccupancyForEntity: (entity) => transformOps.syncOccupancyForEntity(entity),
    addBuildingEntity,
    addResourceEntity,
    findScenarioSpawnPosition,
    findBuildingSpawnPosition,
    clearGathererOrder,
    getTrainOptions,
    getResearchOptions,
    getMarketOptions,
    getBuildOptions,
    getVisibleResearchOptions,
    researchUnavailableReason, researchUnavailableSummary,
    findOpenPlacementAnchors, isCellPassableForUnit, setAiSitePlacementStats,
    // A save or a replay snapshot already holds the Vietnamese reveal.
    revealEnemyTownCenters: !savedGame,
  });
  const {
    agentOptionsOps,
    visibilityQueries,
    selectionInputOps,
    entityDestroyOps,
    trainingMarketOps,
    selectionStateOps,
    targetFindingOps,
    technologyOps,
    aiDecisionOps,
    monkOps,
    unitCommandOps,
  } = postSeed;
  const { isEntityVisibleToHuman } = visibilityQueries;
  const {
    filterSelectableUnitIds,
    selectUnitsByIds,
    selectByRefs,
    selectUnitsInBox,
    selectOwnedUnitsByTypeInRect,
    getSelectedEntityIds,
    getSelectedEntityRefs,
    getSelectedEntityId,
    distanceToBuilding,
  } = selectionInputOps;
  const {
    enqueueTraining,
    enqueueResearch,
    executeMarketActionDirect,
    playerOwnsCompletedMarket,
    garrisonUnit,
    ungarrisonBuilding,
    startConstructionWithBuildersDirect,
    findBuildPlacementNear,
  } = trainingMarketOps;
  const { getEntityHealth, getWildlifeAlive, getUnitWork, getBuildingContact, getSelectionState } = selectionStateOps;
  // Tribute (spec §6.8): needs the Market query from trainingMarketOps and the
  // match gate, so it wires here rather than in registerBridgeSystems.
  const tributeOps = createTributeOps({
    world,
    accessor,
    humanPlayerId: HUMAN_PLAYER_ID,
    isMatchRunning,
    playerOwnsCompletedMarket,
    enqueueRejection,
  });
  const { applyTechnology } = technologyOps;
  const {
    issueUnitMoveCommand,
    setUnitMoveCommandDirect,
    setUnitAttackMoveCommandDirect,
    setUnitAttackGroundCommandDirect,
    setUnitPatrolCommandDirect,
    issueUnitAttackMoveCommand,
    issueUnitPatrolCommand,
    resumePatrolLeg,
    issueSheepMoveCommand,
    getSelectedOwnedSheepIds,
    issueUnitAttackCommand,
    setUnitAttackCommandDirect,
    setUnitGatherCommandDirect,
    routeUnitContextCommandDirect,
    routeUnitContextAtEntityCommandDirect,
    routeMonkContextAtEntityCommandDirect,
    setSheepMoveCommandDirect,
    getSelectedHumanUnitIds,
    getSelectedHumanBuilderIds,
    issueUnitContextCommand,
    issueUnitContextCommandAtEntity,
    selectEntityAtCell,
    selectEntityById,
    clearSelection,
  } = unitCommandOps;

  const selectionModifiers = createSelectionModifierOps(selectionInputOps); // Shift adds, Ctrl drops (work 146)
  const { assignControlGroup, appendControlGroupToSelection, ungroupSelection, recallControlGroup } = createControlGroupOps({
    world, humanPlayerId: HUMAN_PLAYER_ID, accessor,
    getSelectedEntityRefs,
    selectByRefs,
  });

  // Shift-queued entity orders (v0.3.141); registers its own watcher system.
  const queuedOrders = createQueuedEntityOrderOps({
    world, accessor, legacyReplay, getEntityRef, routeUnitContextAtEntityCommandDirect, setUnitMoveCommandDirect,
  });

  const townBellOps = createTownBellOps({
    world, accessor, commands: unitCommandOps, legacyReplay,
    clearUnitCommand, ungarrisonBuilding, isHarvestableResource,
    findBuildingApproachPlan: movementPlanOps.findBuildingApproachPlan,
    isLandCell: (x, y) => isTerrainPassableForUnit(x, y),
    issueUnitMoveCommand: setUnitMoveCommandDirect,
  });
  const finalize = registerBridgeSystems({
    selectUnitsByIds, legacyReplay, legacyMatchRules,
    popQueuedEntityOrder: queuedOrders.popQueuedEntityOrder,
    gatherKilledAnimal: setUnitGatherCommandDirect,
    resumeAfterDelivery: (id, job) => returnToWork(world, accessor, unitCommandOps, id, job),
    hasQueuedEntityOrders: queuedOrders.hasQueuedEntityOrders,
    world,
    systemMode,
    state,
    visibility,
    matchState,
    placementMode,
    isMatchRunning,
    accessor,
    visibilityCell,
    visibilityFingerprints,
    currentEntityId,
    getEntityRef,
    getBuildOptions,
    garrisonUnit, retryShelter: townBellOps.retryShelter, stepTransport: trainingMarketOps.stepTransport,
    ensurePlayerScoreCounters,
    clearUnitCommand,
    setUnitCommand,
    markOutOfBandRenderChange,
    enqueueRejection,
    getSeed,
    getUnitTaskState,
    playerQueries,
    aiDecisionOps,
    targetFindingOps,
    trebuchetStateOps,
    movementPlanOps,
    entityDestroyOps,
    entityCreateOps,
    monkOps,
    transformOps,
    matchEndOps,
    gameLength: deps.gameLength, disableAiAttacks: deps.disableAiAttacks, // harness knobs
    findBuildPlacementNear,
    allocateGroupMoveTargets: (ids, target, preferred) =>
      (!legacyReplay ? shipGroupTargets(world, worldOccupancy, isCellPassableForUnit, ids, target, preferred) : null)
      ?? worldOccupancy.allocateGroupMoveTargets(ids, target, preferred),
    getTrainOptions,
    getResearchOptions,
    // Phase 1B/1C — AI intention pushers + the pending-command queue by
    // reference. Spread in from aiIntentionPushers (order-independent —
    // registerBridgeSystems destructures its deps by name).
    ...createAiIntentionPushers({ state }),
    issueUnitAttackCommand,
    issueUnitMoveCommand,
    issueUnitAttackMoveCommand,
    issueUnitPatrolCommand,
    resumePatrolLeg,
    setUnitMoveCommandDirect,
    setUnitAttackCommandDirect,
    distanceToBuilding,
    findBuildingSpawnPosition,
    applyTechnology,
    isCellPassableForUnit, isTerrainPassableForUnitId,
    isCellPassableForWildlife,
    isHarvestableResource,
    // The shore test for fish: a cell a land unit can stand on.
    isLandCell: (x: number, y: number) => isTerrainPassableForUnit(x, y),
    isGarrisonedUnit,
    isPlacementBlocked,
    foundationStart,
    getOrCreateMemoryMap,
    noteMemoryChanged,
    getSelectedEntityId,
    getSelectedEntityIds,
    getSelectedOwnedSheepIds,
    getSelectedHumanUnitIds,
    getSelectedHumanBuilderIds,
    isEntityVisibleToHuman,
    issueUnitContextCommand,
    issueUnitContextCommandAtEntity,
    issueSheepMoveCommand,
  });

  // Phase 1A scaffold + Phase 1B per-command registrations (DESIGN v17 §6.4).
  // Each Phase 1B commit threads its direct-mutation helper into deps so the
  // handler delegates to the same code path deterministic systems use.
  const { validatorDeps } = buildCommandValidatorDeps({
    accessor, legacyMatchRules,
    researchUnavailableReason,
    getTrainOptions,
    getResearchOptions,
    getMarketOptions,
    getBuildOptions,
    inFlightTechSetFor,
    playerOwnsCompletedMarket,
    isPlacementBlocked,
    describePlacementBlockers,
    findOpenPlacementAnchors,
    isCellVisibleToOwner: (owner, x, y) => visibility.isVisible(owner, x, y),
    marketTransactionAmount: MARKET_TRANSACTION_AMOUNT,
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
  });
  registerCommandHandlers(world, {
    accessor, clearUnitCommand, clearGathererOrder, clearMonkTask: monkOps.clearMonkTask, legacyReplay, markOutOfBandRenderChange,
    ...(systemMode === 'live' ? { reportRefusal: enqueueRejection } : {}),
    landing: entityDestroyOps.landing, syncOccupancyForEntity: id => transformOps.syncOccupancyForEntity(id),
    humanPlayerId: HUMAN_PLAYER_ID,
    destroyUnitEntity: entityDestroyOps.destroyUnitEntity,
    destroyBuildingEntity: entityDestroyOps.destroyBuildingEntity,
    ringTownBellDirect: townBellOps.ringTownBell, seekShelter: townBellOps.seekShelter,
    backToWorkDirect: townBellOps.backToWork,
    // M6 control: a unit's stance is stored only when it DIFFERS from its
    // type's default, so an untouched match writes nothing to the slot.
    setUnitStance: (unitId, stance) => {
      const unit = world.getComponent<import('../types').UnitComponent>(unitId, 'unit');
      const isDefault = unit ? stance === defaultStanceFor(unit.unitType) : false;
      accessor.mutate(unitStancesCodec, (stances) => {
        if (isDefault) stances.delete(unitId);
        else stances.set(unitId, stance);
      });
    },
    // Same only-if-non-default storage: an untouched match writes nothing.
    setUnitFormation: (unitId, formation) => {
      accessor.mutate(unitFormationsCodec, (formations) => {
        if (formation === DEFAULT_FORMATION) formations.delete(unitId);
        else formations.set(unitId, formation);
      });
    },
    setUnitMoveCommandDirect,
    appendMoveWaypointDirect: unitCommandOps.appendMoveWaypointDirect,
    setUnitAttackMoveCommandDirect,
    setUnitAttackGroundCommandDirect,
    setUnitPatrolCommandDirect,
    setUnitAttackCommandDirect,
    setUnitGatherCommandDirect,
    routeUnitContextCommandDirect,
    routeUnitContextAtEntityCommandDirect,
    queuedOrders,
    routeMonkContextAtEntityCommandDirect,
    setSheepMoveCommandDirect,
    enqueueTrainingDirect: enqueueTraining,
    enqueueResearchDirect: enqueueResearch,
    executeMarketActionDirect,
    executeTributeDirect: tributeOps.executeTributeDirect,
    startConstructionWithBuildersDirect,
    ungarrisonBuildingDirect: townBellOps.ungarrison,
    beginTrebuchetPackDirect: trebuchetStateOps.beginTrebuchetPack,
    beginTrebuchetUnpackDirect: trebuchetStateOps.beginTrebuchetUnpack,
    ...validatorDeps,
  });

  // Phase 2C/2D — bridge-state migration. Accessor and visibility cell
  // were constructed at the TOP of wireBridgeOps (so ops modules consuming
  // migrated slots like `villagerOrdinals` could receive them as deps).
  // Now register the output tail + run bootstrapFlush to populate the
  // Tier-3 slots before tick 1.
  initializeBridgeOutput({
    prepareRender: deps.prepareRender,
    systemMode, legacyHumanQueue: deps.legacyHumanQueue,
    world,
    accessor,
    visibilityCell,
    matchState,
    pendingCommands: state.pendingCommands,
    unitAttackFeed: state.unitAttackFeed,
  });

  if (systemMode === 'replay') {
    setReplayWorldContext(world, { accessor, visibility, visibilityCell, matchState, pendingCommands: state.pendingCommands, seed: getSeed() });
  }

  const selectionMutation = <Result>(mutate: () => Result): Result => {
    const result = mutate();
    // Selection lives outside ECS component storage, but projected entities
    // carry `selected`. Invalidate even on an empty/clearing selection so a
    // paused renderer cannot retain a stale ring or selected health cue.
    markOutOfBandRenderChange();
    return result;
  };

  return {
    ...finalize, isMatchRunning,
    humanCommands: createHumanCommandBoundary({
      world, systemMode, accessor, ai: state.pendingCommands, enqueueRejection,
      clearMonkTask: monkOps.clearMonkTask, schema: savedGame?.schema,
    }),
    assignControlGroup, ungroupSelection,
    // These select, so the paused renderer's rings must hear of it (work 142).
    appendControlGroupToSelection: (group) => selectionMutation(() => appendControlGroupToSelection(group)),
    recallControlGroup: (group) => selectionMutation(() => recallControlGroup(group)),
    ...agentOptionsOps,
    sendTribute: tributeOps.sendTribute,
    listTributeTargets: tributeOps.listTributeTargets,
    humanTributeFeeRate: tributeOps.humanTributeFeeRate,
    getPlayerAge,
    getSelectionState: systemMode === 'replay' ? getSelectionState :
      () => visibleSelection(getSelectionState(), isEntityVisibleToHuman, HUMAN_PLAYER_ID),
    getEntityHealth,
    getWildlifeAlive,
    getUnitWork, getBuildingContact,
    selectEntityAtCell: (x, y) => selectionMutation(() => selectEntityAtCell(x, y)),
    selectEntityById: (id) => selectionMutation(() => selectEntityById(id)),
    selectOwnedUnitsByTypeInRect: (unitType, minX, minY, maxX, maxY) => selectionMutation(
      () => selectOwnedUnitsByTypeInRect(unitType, minX, minY, maxX, maxY),
    ),
    filterSelectableUnitIds,
    selectUnitsByIds: (ids) => selectionMutation(() => selectUnitsByIds(ids)),
    addUnitsToSelection: (ids) => selectionMutation(() => selectionModifiers.addUnitsToSelection(ids)),
    removeFromSelection: (ids) => selectionMutation(() => selectionModifiers.removeFromSelection(ids)),
    selectByRefs: (refs) => selectionMutation(() => selectByRefs(refs)),
    selectUnitsInBox: (minX, minY, maxX, maxY) => selectionMutation(
      () => selectUnitsInBox(minX, minY, maxX, maxY),
    ),
    clearSelection: () => selectionMutation(clearSelection),
    getDebugSnapshot,
    isCellPassableForUnit: (unitId, x, y) => isCellPassableForUnit(unitId, x, y), // the path search's predicate, as a debug read
    getFogMemoryEntities,
    getHumanFogMemorySize,
    getMatchProjection: matchEndOps.getMatchProjection,
    getSelectedEntityIds,
    getSelectedEntityRefs,
  };
}
