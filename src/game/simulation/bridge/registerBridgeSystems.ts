// Registers all 18 ECS systems and wires the post-system factories
// (humanInput / placement / saveGame / economyState). Extracted from
// wireBridgeOps so the orchestrator stays narrow; this module is just
// the final glue between fully-built ops and the system loop.

import type { EntityRef, Position, VisibilityMap } from 'civ-engine';

import { shouldMaintainGatheringOrder, type GameWorld } from './pureHelpers';
import type { BridgeState } from './bridgeState';
import type { CreateWorldResult } from './createWorldResult';
import type {
  BuildableBuildingType,
  MatchState,
  UnitTaskState,
} from '../types';
import { syncVisibilitySources } from './visibility';
import { createHumanInputOps } from './humanInputOps';
import { createIdleVillagerOps } from './idleVillagerOps';
import { createIdleMilitaryOps } from './idleMilitaryOps';
import { createPendingIdleJobs } from './pendingIdleJobs';
import { createPlacementOps } from './placementOps';
import { createSaveGameOps } from './saveGameOps';
import { createEconomyStateOps } from './economyStateOps';
import { registerAllSystems } from './registerAllSystems';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import type { PlayerQueries } from './playerQueries';
import type { AiDecisionOps } from './aiDecisionOps';
import type { TargetFindingOps } from './targetFindingOps';
import type { TrebuchetStateOps } from './trebuchetState';
import type { MovementPlanOps } from './movementPlanOps';
import type { DropOffWalkFields } from './dropOffWalkField';
import type { UnitRangeReach } from './unitRangeReach';
import type { EntityDestroyOps } from './entityDestroyOps';
import type { EntityCreateOps } from './entityCreateOps';
import type { MonkTaskOps } from './monkTaskOps';
import type { TransformOps } from './transformOps';
import type { MatchEndOps } from './matchEndOps';
import { HUMAN_PLAYER_ID } from '../prototypeScenario';

type RegisterAllSystemsArg = Parameters<typeof registerAllSystems>[0];

export interface RegisterBridgeSystemsDeps {
  world: GameWorld;
  systemMode?: RegisterAllSystemsArg['systemMode'];
  legacyReplay: boolean;
  legacyMatchRules: boolean;
  state: BridgeState;
  visibility: VisibilityMap;
  matchState: MatchState;
  placementMode: { current: BuildableBuildingType | null };
  // Phase 2E: visibility cell + fingerprint cache for the syncVisibility-
  // Sources bootstrap call AND the per-tick visibilitySystem. Both consume
  // the same instances so the per-tick optimization sees the bootstrap-
  // populated fingerprints and skips the redundant first-tick re-set.
  visibilityCell: import('./visibilityCell').VisibilityCell;
  visibilityFingerprints: Map<number, import('./visibility').VisibilitySourceFingerprint>;
  isMatchRunning: () => boolean;
  // Phase 2D — accessor threaded into createSaveGameOps for migrated slots.
  accessor: BridgeStateAccessor;
  // Helpers from bridgeHelpers
  currentEntityId: RegisterAllSystemsArg['currentEntityId'];
  getEntityRef: (id: number) => EntityRef | null;
  ensurePlayerScoreCounters: RegisterAllSystemsArg['ensurePlayerScoreCounters'];
  clearUnitCommand: (id: number) => void;
  setUnitCommand: (id: number, command: import('./sharedTypes').UnitCommand) => void;
  markOutOfBandRenderChange: () => void;
  enqueueRejection: (reason: string) => void;
  getSeed: () => string;
  getUnitTaskState: (id: number) => UnitTaskState;
  // Pre-built factory results spread into registerAllSystems
  playerQueries: PlayerQueries;
  aiDecisionOps: AiDecisionOps;
  targetFindingOps: TargetFindingOps;
  trebuchetStateOps: TrebuchetStateOps;
  // The drop-off walk field and the cached reach ask ride on the movement-plan
  // ops (wirePreSeedOps).
  movementPlanOps: MovementPlanOps & {
    findDropOffWalkField: DropOffWalkFields['fieldFor'];
    canUnitReachRange: UnitRangeReach;
    cartGround: RegisterAllSystemsArg['cartGround'];
    nearestSiteBuilder: import('./siteBuilderWalk').NearestSiteBuilder;
  };
  entityDestroyOps: EntityDestroyOps;
  entityCreateOps: EntityCreateOps;
  monkOps: MonkTaskOps;
  transformOps: TransformOps;
  matchEndOps: MatchEndOps;
  // Score-timer game length (ticks) from the scenario, or undefined to disable
  // the score timer (conquest-only default).
  gameLength: number | undefined;
  // Coverage lab: no AI seat launches an attack (CreateSimulationBridgeOptions).
  disableAiAttacks: boolean | undefined;
  // Direct values
  findBuildPlacementNear: RegisterAllSystemsArg['findBuildPlacementNear'];
  // Spec §12.7 group pre-reservation: pass through worldOccupancy's group
  // allocator so humanInputOps' issueMoveCommand can spiral-fill targets.
  allocateGroupMoveTargets: import('../worldOccupancy').WorldOccupancy['allocateGroupMoveTargets'];
  pushQueueResearchIntention: RegisterAllSystemsArg['pushQueueResearchIntention'];
  pushQueueTrainIntention: RegisterAllSystemsArg['pushQueueTrainIntention'];
  pushMarketActionIntention: RegisterAllSystemsArg['pushMarketActionIntention'];
  pushTributeIntention: RegisterAllSystemsArg['pushTributeIntention'];
  pushUnitContextIntention: RegisterAllSystemsArg['pushUnitContextIntention'];
  pushBuildingPlaceConfirmIntention: RegisterAllSystemsArg['pushBuildingPlaceConfirmIntention'];
  pushMonkContextAtEntityIntention: RegisterAllSystemsArg['pushMonkContextAtEntityIntention'];
  pushUnitContextAtEntityIntention: RegisterAllSystemsArg['pushUnitContextAtEntityIntention'];
  pushBuildingActionIntention: RegisterAllSystemsArg['pushBuildingActionIntention'];
  pendingCommands: RegisterAllSystemsArg['pendingCommands'];
  getTrainOptions: RegisterAllSystemsArg['getTrainOptions'];
  getResearchOptions: RegisterAllSystemsArg['getResearchOptions'];
  issueUnitAttackCommand: RegisterAllSystemsArg['issueUnitAttackCommand'];
  pushUnitAttackIntention: RegisterAllSystemsArg['pushUnitAttackIntention'];
  setUnitAttackCommandDirect: RegisterAllSystemsArg['setUnitAttackCommandDirect'];
  hasPendingUnitCommand: RegisterAllSystemsArg['hasPendingUnitCommand'];
  issueUnitMoveCommand: RegisterAllSystemsArg['issueUnitMoveCommand'];
  issueUnitAttackMoveCommand: (unitId: number, target: Position) => boolean;
  issueUnitPatrolCommand: (unitId: number, target: Position) => boolean;
  resumePatrolLeg: (unitId: number, target: Position) => boolean;
  setUnitMoveCommandDirect: RegisterAllSystemsArg['setUnitMoveCommandDirect'];
  pushUnitMoveIntention: RegisterAllSystemsArg['pushUnitMoveIntention'];
  distanceToBuilding: RegisterAllSystemsArg['distanceToBuilding'];
  findBuildingSpawnPosition: RegisterAllSystemsArg['findBuildingSpawnPosition'];
  applyTechnology: RegisterAllSystemsArg['applyTechnology'];
  isCellPassableForUnit: RegisterAllSystemsArg['isCellPassableForUnit'];
  isTerrainPassableForUnitId: RegisterAllSystemsArg['isTerrainPassableForUnitId'];
  isCellPassableForWildlife: RegisterAllSystemsArg['isCellPassableForWildlife'];
  isHarvestableResource: RegisterAllSystemsArg['isHarvestableResource'];
  isLandCell: RegisterAllSystemsArg['isLandCell'];
  isGarrisonedUnit: RegisterAllSystemsArg['isGarrisonedUnit'];
  isPlacementBlocked: (x: number, y: number, w: number, h: number) => boolean;
  foundationStart: RegisterAllSystemsArg['foundationStart'];
  getOrCreateMemoryMap: RegisterAllSystemsArg['getOrCreateMemoryMap'];
  noteMemoryChanged: RegisterAllSystemsArg['noteMemoryChanged'];
  // Post-register factory inputs
  getSelectedEntityId: () => number | null;
  selectUnitsByIds: (ids: number[]) => boolean;
  // Shift-queued entity orders (v0.3.141): villager in-pass pop hook.
  popQueuedEntityOrder: (unitId: number) => boolean;
  resumeAfterDelivery: (id: number, job: import('../types').InterruptedSite) => void;
  gatherKilledAnimal: (unitId: number, resourceId: number) => boolean;
  hasQueuedEntityOrders: import('./queuedEntityOrderOps').QueuedEntityOrderOps['hasQueuedEntityOrders'];
  getSelectedEntityIds: () => number[];
  getSelectedOwnedSheepIds: () => number[];
  getSelectedHumanUnitIds: () => number[];
  getSelectedHumanBuilderIds: () => number[];
  isEntityVisibleToHuman: (id: number) => boolean;
  issueUnitContextCommand: (unitId: number, target: Position) => boolean;
  issueUnitContextCommandAtEntity: (unitId: number, targetEntityId: number, garrison?: boolean, forceAttack?: boolean) => boolean;
  issueSheepMoveCommand: (sheepId: number, target: Position) => boolean;
  getBuildOptions: (
    owner: number,
    unitType: import('../types').UnitType,
  ) => readonly import('../types').BuildableBuildingType[];
  garrisonUnit: import('./garrisonOps').GarrisonOps['garrisonUnit'];
  stepTransport: import('./transportOrders').TransportStep;
  retryShelter: (id: number, call: 'selected' | 'bell') => void;
}

export interface RegisterBridgeSystemsResult {
  getUnitRecallIds: CreateWorldResult['getUnitRecallIds'];
  countIdleVillagers: () => number;
  countIdleMilitary: () => number;
  selectNextIdleMilitary: () => boolean;
  selectNextIdleVillager: () => boolean;
  saveGame: CreateWorldResult['saveGame'];
  getEconomyState: CreateWorldResult['getEconomyState'];
  getPlacementPreview: CreateWorldResult['getPlacementPreview'];
  beginBuildingPlacement: CreateWorldResult['beginBuildingPlacement'];
  confirmBuildingPlacement: CreateWorldResult['confirmBuildingPlacement'];
  issueMoveCommand: CreateWorldResult['issueMoveCommand'];
  issueContextCommand: CreateWorldResult['issueContextCommand'];
  issueContextCommandAtEntity: CreateWorldResult['issueContextCommandAtEntity'];
  queueTrainUnit: CreateWorldResult['queueTrainUnit'];
  queueResearch: CreateWorldResult['queueResearch'];
  issueAction: CreateWorldResult['issueAction'];
  setSelectionStance: CreateWorldResult['setSelectionStance'];
  issueDropOffResources: CreateWorldResult['issueDropOffResources'];
  issueDropRelic: CreateWorldResult['issueDropRelic'];
  issueStop: CreateWorldResult['issueStop'];
  issueSeekShelter: CreateWorldResult['issueSeekShelter'];
  setSelectionFormation: CreateWorldResult['setSelectionFormation'];
  issueAttackMoveCommand: CreateWorldResult['issueAttackMoveCommand'];
  issueAttackGroundCommand: CreateWorldResult['issueAttackGroundCommand'];
  issuePatrolCommand: CreateWorldResult['issuePatrolCommand'];
  issueMarketAction: CreateWorldResult['issueMarketAction'];
}

export function registerBridgeSystems(
  deps: RegisterBridgeSystemsDeps,
): RegisterBridgeSystemsResult {
  const {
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
    gameLength,
    disableAiAttacks,
    findBuildPlacementNear,
    allocateGroupMoveTargets,
    pushQueueResearchIntention,
    pushQueueTrainIntention,
    pushMarketActionIntention,
    pushTributeIntention,
    pushUnitContextIntention,
    pushBuildingPlaceConfirmIntention,
    pushMonkContextAtEntityIntention,
    pushUnitContextAtEntityIntention,
    pushBuildingActionIntention,
    pendingCommands,
    getTrainOptions,
    getResearchOptions,
    issueUnitAttackCommand,
    pushUnitAttackIntention,
    setUnitAttackCommandDirect,
    hasPendingUnitCommand,
    issueUnitMoveCommand,
    issueUnitAttackMoveCommand,
    issueUnitPatrolCommand,
    resumePatrolLeg,
    setUnitMoveCommandDirect,
    pushUnitMoveIntention,
    distanceToBuilding,
    findBuildingSpawnPosition,
    applyTechnology,
    isCellPassableForUnit,
    isCellPassableForWildlife,
    isHarvestableResource,
    isLandCell,
    isGarrisonedUnit,
    garrisonUnit,
    isPlacementBlocked,
    foundationStart,
    getOrCreateMemoryMap,
    noteMemoryChanged,
    getSelectedEntityId,
    selectUnitsByIds,
    getSelectedEntityIds,
    getSelectedOwnedSheepIds,
    getSelectedHumanUnitIds,
    getSelectedHumanBuilderIds,
    getBuildOptions,
    isEntityVisibleToHuman,
    issueUnitContextCommand,
    issueUnitContextCommandAtEntity,
    issueSheepMoveCommand,
  } = deps;

  // Order matters: when a key appears in both a spread object and an
  // explicit field, the LATER assignment wins. The spreads contain
  // the bulk of the fields; explicit fields below cover anything not
  // in a spread (constants, raw helpers).
  registerAllSystems({
    isLandCell,
    popQueuedEntityOrder: deps.popQueuedEntityOrder,
    resumeAfterDelivery: deps.resumeAfterDelivery,
    gatherKilledAnimal: deps.gatherKilledAnimal,
    hasQueuedEntityOrders: deps.hasQueuedEntityOrders,
    ...playerQueries,
    ...aiDecisionOps,
    ...targetFindingOps,
    ...trebuchetStateOps,
    ...movementPlanOps,
    ...entityDestroyOps,
    ...entityCreateOps,
    ...monkOps,
    ...transformOps,
    ...matchEndOps,
    world,
    systemMode,
    legacyReplay: deps.legacyReplay, legacyMatchRules: deps.legacyMatchRules,
    humanPlayerId: HUMAN_PLAYER_ID,
    gameLength,
    disableAiAttacks,
    visibility,
    accessor,
    visibilityCell,
    visibilityFingerprints,
    state,
    currentEntityId,
    findBuildPlacementNear,
    pushQueueResearchIntention,
    pushQueueTrainIntention,
    pushMarketActionIntention,
    pushTributeIntention,
    pushUnitContextIntention,
    pushBuildingPlaceConfirmIntention,
    pushMonkContextAtEntityIntention,
    pushUnitContextAtEntityIntention,
    pushBuildingActionIntention,
    pendingCommands,
    getTrainOptions,
    getResearchOptions,
    issueUnitAttackCommand,
    pushUnitAttackIntention,
    setUnitAttackCommandDirect,
    hasPendingUnitCommand,
    issueUnitMoveCommand,
    setUnitMoveCommandDirect,
    pushUnitMoveIntention,
    clearUnitCommand,
    setUnitCommand,
    resumePatrolLeg,
    distanceToBuilding,
    markOutOfBandRenderChange,
    ensurePlayerScoreCounters,
    getEntityRef,
    findBuildingSpawnPosition,
    applyTechnology,
    isCellPassableForUnit,
    isTerrainPassableForUnitId: deps.isTerrainPassableForUnitId,
    isCellPassableForWildlife,
    isHarvestableResource,
    shouldMaintainGatheringOrder,
    isGarrisonedUnit,
    garrisonUnit, retryShelter: deps.retryShelter, stepTransport: deps.stepTransport,
    isMatchRunning,
    getOrCreateMemoryMap,
    noteMemoryChanged,
    foundationStart,
  });

  syncVisibilitySources(
    world,
    visibility,
    accessor,
    visibilityFingerprints,
    visibilityCell,
  );

  // The cycles and select-all keys share eligibility. Reading all candidates
  // leaves each cycle's next unit unchanged.
  const idleDeps = {
    world, accessor, humanPlayerId: HUMAN_PLAYER_ID, isGarrisonedUnit,
    pendingJobs: createPendingIdleJobs(world),
    // A cycle also updates selection rings on a paused frame.
    selectUnitsByIds: (ids: number[]) => { const selected = selectUnitsByIds(ids); markOutOfBandRenderChange(); return selected; },
  };
  const { countIdleVillagers, selectNextIdleVillager, findIdleVillagerIds } = createIdleVillagerOps(idleDeps);
  const { countIdleMilitary, selectNextIdleMilitary, findMilitaryIds } = createIdleMilitaryOps(idleDeps);

  const {
    issueMoveCommand,
    issueContextCommand,
    issueContextCommandAtEntityInternal,
    queueTrainUnit,
    queueResearch,
    issueAction,
    setSelectionStance,
    setSelectionFormation, issueDropOffResources, issueDropRelic, issueSeekShelter, issueStop,
    issueAttackMoveCommand,
    issueAttackGroundCommand,
    issuePatrolCommand,
    issueMarketAction,
  } = createHumanInputOps({
    world,
    humanPlayerId: HUMAN_PLAYER_ID,
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
    accessor,
    placementMode,
    isMatchRunning,
    getSelectedEntityId,
    getSelectedEntityIds,
    getSelectedOwnedSheepIds,
    getSelectedHumanUnitIds,
    isEntityVisibleToHuman,
    enqueueRejection,
    describeWalkOrderReach: movementPlanOps.describeWalkOrderReach,
    issueUnitMoveCommand,
    issueUnitAttackMoveCommand,
    issueUnitPatrolCommand,
    issueUnitContextCommand,
    issueUnitContextCommandAtEntity,
    issueSheepMoveCommand,
    allocateGroupMoveTargets,
  });

  const {
    getPlacementPreview,
    beginBuildingPlacement,
    confirmBuildingPlacement,
  } = createPlacementOps({
    world,
    accessor,
    placementMode,
    isMatchRunning,
    getSelectedHumanBuilderIds,
    getBuildOptions,
    isPlacementBlocked,
    enqueueRejection,
    humanPlayerId: HUMAN_PLAYER_ID,
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
  });

  const { saveGame } = createSaveGameOps({
    world,
    legacyReplay: deps.legacyReplay,
    getSeed,
    matchState,
    state,
    accessor,
    visibilityCell,
  });

  const { getEconomyState } = createEconomyStateOps({ world, state, accessor, getUnitTaskState, legacyReplay: deps.legacyMatchRules });

  return {
    saveGame,
    getEconomyState,
    getPlacementPreview,
    beginBuildingPlacement,
    confirmBuildingPlacement,
    issueMoveCommand,
    issueContextCommand,
    issueContextCommandAtEntity: issueContextCommandAtEntityInternal,
    getUnitRecallIds: kind => kind === 'idle-villagers' ? findIdleVillagerIds() : findMilitaryIds(kind === 'idle-military'),
    countIdleVillagers,
    countIdleMilitary,
    selectNextIdleMilitary,
    selectNextIdleVillager,
    queueTrainUnit,
    queueResearch,
    issueAction,
    setSelectionStance,
    setSelectionFormation, issueDropOffResources, issueDropRelic, issueSeekShelter, issueStop,
    issueAttackMoveCommand,
    issueAttackGroundCommand,
    issuePatrolCommand,
    issueMarketAction,
  };
}
