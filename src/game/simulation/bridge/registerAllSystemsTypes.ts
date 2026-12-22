// Type-only file for registerAllSystems' big deps interface. Lives apart
// so the runtime module stays under the project's 500-line target.

import type { Position, EntityRef } from 'civ-engine';
import { VisibilityMap } from 'civ-engine';

import type {
  AgeType, GarrisonRelease,
  BuildableBuildingType,
  BuildingComponent,
  GathererComponent,
  MarketActionType,
  ResearchableTechnologyType,
  ResourceComponent,
  TrainableUnitType,
  UnitComponent,
  UnitTransformComponent,
  UnitType,
  VisionSourceComponent,
  EconomyResourceKind,
} from '../types';
import type { GameWorld } from './pureHelpers';
import type { AiState } from '../ai';
import type { UnitMovementPlan } from './movementTypes';
import type { MemoryEntry } from './memoryTypes';
import type { BridgeState } from './bridgeState';
import type { MonkTask } from './sharedTypes';
import type { DropOffWalkFields } from './dropOffWalkField';
import type { UnitRangeReach } from './unitRangeReach';
import type { TargetScanIndex } from './targetScanIndex';

type CivWorld = GameWorld;

interface PlayerScoreCountersLike {
  unitsProduced: number;
  buildingsProduced: number;
  resourcesGathered: number;
  unitsKilled: number;
  wonderCompleted: boolean;
}

export interface RegisterAllSystemsDeps {
  world: GameWorld;
  // Shift-queued entity orders (v0.3.141): fired when a gatherer idles in-pass.
  popQueuedEntityOrder: (unitId: number) => boolean;
  /** Work 131: a hunter gathers the animal it killed — the right-click gather order. */
  resumeAfterDelivery: (id: number, job: import('../types').InterruptedSite) => void;
  gatherKilledAnimal: (unitId: number, resourceId: number) => boolean;
  hasQueuedEntityOrders: import('./queuedEntityOrderOps').QueuedEntityOrderOps['hasQueuedEntityOrders'];
  systemMode?: 'live' | 'replay';
  legacyReplay?: boolean;
  legacyMatchRules?: boolean;
  humanPlayerId: number;
  visibility: VisibilityMap;
  state: BridgeState;
  // Phase 2D — accessor for migrated slots. Threaded into systems that
  // mutate Tier-1 slots flowing through `world.state.aoe2.*`.
  accessor: import('./bridgeStateAccessor').BridgeStateAccessor;
  // Phase 2E — visibility cell shared with the per-tick visibilitySystem,
  // which marks the cell dirty only when a vision source's fingerprint
  // changed (or one was added/removed). Stationary-source ticks no longer
  // re-publish visibility state at output phase.
  visibilityCell: import('./visibilityCell').VisibilityCell;
  // Phase 2E — fingerprint cache; same instance is used by the bootstrap
  // syncVisibilitySources call (in registerBridgeSystems) and by the per-
  // tick visibilitySystem so post-bootstrap tick-1 sees the prefilled
  // fingerprints and stays steady-state when nothing moved.
  visibilityFingerprints: Map<number, import('./visibility').VisibilitySourceFingerprint>;
  // AI helper closures.
  currentEntityId: (activeWorld: CivWorld, ref: EntityRef | null | undefined) => number | null;
  getPlayerAge: (owner: number) => AgeType;
  villagerRebalance: (owner: number, targets: AiState['villagerTargets']) => void;
  findOwnedBuilding: (owner: number, buildingType: BuildingComponent['buildingType']) => number | null;
  findOwnedUnitOnMap: (owner: number, unitType: UnitType) => number | null;
  ownerHasConquestUnitOnMap: (owner: number) => boolean;
  ownedMilitaryUnitIds: (owner: number) => Set<number>;
  ownedMilitaryUnitIdsOnMap: (owner: number) => Set<number>;
  findOwnedMilitaryUnits: (owner: number) => Array<{ id: number }>;
  hasOwnedWonder: (owner: number) => boolean;
  isConstructingBuilding: (owner: number, buildingType: BuildingComponent['buildingType']) => boolean;
  pickWatchTowerPlacement: (
    townCenterPosition: Position,
    enemyPosition: Position,
    builderIds?: readonly number[],
  ) => Position | null;
  findBuildPlacementNear: (
    nearby: Position,
    buildingType: BuildingComponent['buildingType'],
    builderIds?: readonly number[],
  ) => Position | null;
  countOwnedUnits: (owner: number, unitType: UnitType) => number;
  countQueuedUnits: (buildingId: number, unitType: TrainableUnitType) => number;
  canAdvanceToFeudalAge: (owner: number) => boolean;
  canAdvanceToCastleAge: (owner: number) => boolean;
  canAdvanceToImperialAge: (owner: number) => boolean;
  // Phase 1C: AI-decision intention pushers. Mirror existing
  // `pushUnitAttackIntention` / `pushUnitMoveIntention` semantics. The
  // synchronous pre-1C helpers (startConstruction / enqueueResearch /
  // enqueueTraining) are reachable to handlers via `wireBridgeOps` →
  // `registerCommandHandlers` deps; no system inside `registerAllSystems`
  // calls them anymore, so they aren't part of THIS interface.
  pushQueueResearchIntention: (
    buildingId: number,
    technologyType: ResearchableTechnologyType,
  ) => void;
  pushQueueTrainIntention: (buildingId: number, unitType: TrainableUnitType) => void;
  // v0.1.91: AI emits a market.action to cover an age-up shortfall (playerId
  // carried explicitly, like the human path); the validator gates ownership.
  pushMarketActionIntention: (playerId: number, actionType: MarketActionType) => void;
  pushUnitContextIntention: (
    unitId: number,
    target: { x: number; y: number },
    garrison: boolean,
  ) => void;
  pushTributeIntention: (
    playerId: number,
    toPlayerId: number,
    resource: import('../types').EconomyResourceKind,
    amount: number,
  ) => void;
  pushBuildingPlaceConfirmIntention: (
    builderId: number,
    buildingType: BuildableBuildingType,
    anchor: Position,
  ) => void;
  // Read-only handle to the dispatcher's pending intention queue. aiSystem
  // folds these counts into its gates so it doesn't re-push every decision
  // tick before handlers land.
  pendingCommands: Array<{ type: string; data: Record<string, unknown> }>;
  getTrainOptions: (owner: number, buildingType: BuildingComponent['buildingType']) => TrainableUnitType[];
  getResearchOptions: (
    owner: number,
    buildingType: BuildingComponent['buildingType'],
  ) => ResearchableTechnologyType[];
  pushUnitContextAtEntityIntention: (
    unitId: number,
    targetEntityId: number,
    garrison: boolean,
  ) => void;
  pushBuildingActionIntention: (buildingId: number, actionType: 'ungarrison', release?: GarrisonRelease) => void;
  pushAiMonkTaskIntentions: (
    owner: number,
    pushMonkContextAtEntityIntention: (
      monkId: number,
      targetEntityId: number,
      options: { expectedOwner: number; intendedTaskKind: MonkTask['kind'] },
    ) => void,
    canReachWithinMonkRange: (unitId: number, target: Position) => boolean,
    canReachMonastery: (unitId: number, buildingId: number) => boolean,
  ) => void;
  pushMonkContextAtEntityIntention: (
    monkId: number,
    targetEntityId: number,
    options: { expectedOwner: number; intendedTaskKind: MonkTask['kind'] },
  ) => void;
  findPreferredVisibleEnemyUnit: import('./targetFindingOps').TargetFindingOps['findPreferredVisibleEnemyUnit'];
  findPreferredVisibleEnemyBuilding: import('./targetFindingOps').TargetFindingOps['findPreferredVisibleEnemyBuilding'];
  findPreferredEnemyUnitInRadius: (owner: number, position: Position, radius: number, minimumRange?: number, scan?: TargetScanIndex) => number | null;
  findPreferredEnemyBuildingInRadius: (owner: number, position: Position, radius: number, minimumRange?: number, scan?: TargetScanIndex) => number | null;
  findPreferredVisibleEnemyUnitInRangeOfBuilding: (
    owner: number,
    position: Position,
    footprint: { width: number; height: number },
    range: number,
    // Cells the building cannot reach because they are too CLOSE: an
    // attacker pressed against a Tower or Castle is under its arrow slits.
    minimumRange?: number,
    scan?: TargetScanIndex,
  ) => number | null;
  findNearestHostileWildlifeTarget: (
    position: Position,
    aggroRange: number,
    activeWorld: CivWorld,
  ) => number | null;
  // Command-issuance closures.
  // Phase 1B unit.attack (DESIGN v17 §6.5): commandified facade for HUD use;
  // intention pusher for AI-decision systems (aiSystem + autoAggressionSystem).
  // `setUnitAttackCommandDirect` IS now threaded through: wildlife combat
  // retaliation is a deterministic-resolution call site, added when wolves
  // reached generated maps. (This comment previously said no such call site
  // existed — an absence claim that expired the moment one did.)
  setUnitAttackCommandDirect: (
    unitId: number,
    targetEntityId: number,
    targetEntityKind: 'unit' | 'building' | 'resource',
  ) => boolean;
  issueUnitAttackCommand: (
    attackerId: number,
    targetId: number,
    targetKind: 'unit' | 'building' | 'resource',
  ) => boolean;
  pushUnitAttackIntention: (
    attackerId: number,
    targetId: number,
    targetKind: 'unit' | 'building' | 'resource',
    /** v0.3.141: auto-aggression engagements — no shift-chain wipe. */
    auto?: boolean,
  ) => boolean;
  // Phase 1B unit.attack (post review-impl-3): guard helper for AI-decision
  // systems that need to coordinate ordering (e.g., autoAggression should
  // skip a unit aiSystem already commanded this tick).
  hasPendingUnitCommand: (unitId: number) => boolean;
  // Phase 1B unit.move (DESIGN v17 §6.4): commandified facade — used by
  // human-input dispatch only. NOT for systems running inside execute.
  issueUnitMoveCommand: (unitId: number, target: Position) => boolean;
  // Phase 1B unit.move (DESIGN v17 §6.4 B1): direct-mutation helper for
  // deterministic-resolution systems (productionQueueSystem rally,
  // monkTaskOps appliers). Mirrors the full facade body.
  setUnitMoveCommandDirect: (unitId: number, target: Position) => boolean;
  // Phase 1B unit.move (DESIGN v17 §6.5): intention pusher for AI-decision
  // systems. Pushes to `pendingCommands`; dispatcher submits before the
  // next step.
  pushUnitMoveIntention: (unitId: number, target: Position) => boolean;
  // Player-commands deps.
  clearUnitCommand: (id: number) => void;
  setUnitCommand: (id: number, command: import('./sharedTypes').UnitCommand) => void;
  /** M6 control: the patrol system's own walk re-issue (keeps the route). */
  resumePatrolLeg: (unitId: number, target: import('civ-engine').Position) => boolean;
  distanceToBuilding: (id: number, position: Position) => number;
  advanceTrebuchetTransition: (id: number) => boolean;
  isTrebuchetStationary: (id: number) => boolean;
  isTrebuchetSilent: (id: number) => boolean;
  beginTrebuchetUnpack: (id: number) => void;
  beginTrebuchetPack: (id: number) => void;
  findUnitRangePlan: import('./movementPlanOps').MovementPlanOps['findUnitRangePlan'];
  findBuildingApproachPlan: import('./movementPlanOps').MovementPlanOps['findBuildingApproachPlan'];
  moveUnitOneSubgridStep: import('./transformOps').TransformOps['moveUnitOneSubgridStep'];
  isUnitAtTarget: (
    unitId: number,
    target: Position,
    activeWorld: CivWorld,
  ) => boolean;
  // Spec §12.7 lazy redirect: returns null if the unit found a free slot at
  // its arrival cell; returns a redirected target Position if the unit landed
  // in overflow and a free slot exists in a neighbor cell.
  resolveArrivalRedirect: (unitId: number, arrivalCell: Position) => Position | null;
  resolveMovePlanFromCache: (
    unitId: number,
    target: Position,
    activeWorld: CivWorld,
  ) => UnitMovementPlan | null;
  markOutOfBandRenderChange: () => void;
  ensurePlayerScoreCounters: (owner: number) => PlayerScoreCountersLike;
  destroyUnitEntity: (id: number) => void;
  killWildlifeEntity: (id: number) => void;
  destroyBuildingEntity: import('./entityDestroyOps').EntityDestroyOps['destroyBuildingEntity'];
  // Update 46295: the check a builder makes before the first work on the
  // player's foundation (foundationStart.ts).
  foundationStart: import('./foundationStart').FoundationStart;
  destroyResourceEntity: (id: number) => void;
  getEntityRef: (id: number) => EntityRef | null;
  onBuildingConstructionComplete: (
    buildingId: number,
    owner: number,
    buildingType: BuildingComponent['buildingType'],
  ) => void;
  // Monk + Production deps.
  applyMonkHeal: (monkId: number, targetId: number, monkUnit: UnitComponent) => void;
  applyMonkConvert: (
    monkId: number,
    targetId: number,
    monkUnit: UnitComponent,
    activeWorld: CivWorld,
  ) => void;
  applyMonkPickup: (monkId: number, targetId: number) => void;
  applyMonkDeposit: (
    monkId: number,
    targetId: number,
    monkUnit: UnitComponent,
    activeWorld: CivWorld,
  ) => void;
  /** Announce a gate finishing so reachability caches invalidate (v0.3.161). */
  notePassabilityChange: () => void;
  setPositionAndSyncOccupancy: (
    entity: number,
    position: Position,
    activeWorld?: CivWorld,
  ) => void;
  syncUnitTransformToPosition: (
    entity: number,
    position: Position,
    activeWorld?: CivWorld,
  ) => void;
  getUnitTargetTransformForPosition: (
    entityId: number,
    position: Position,
  ) => UnitTransformComponent;
  findBuildingSpawnPosition: import('./bridgeHelpers').FindBuildingSpawnPosition;
  addUnitEntity: (
    owner: number,
    unitType: TrainableUnitType,
    spawnPosition: Position,
    visionSource: VisionSourceComponent,
    inside?: boolean,
  ) => number;
  applyTechnology: (owner: number, technologyType: ResearchableTechnologyType) => void;
  isTerrainPassableForUnitId: (id: number, x: number, y: number) => boolean;
  isCellPassableForUnit: (
    entityId: number,
    x: number,
    y: number,
    activeWorld: CivWorld,
  ) => boolean;
  isCellPassableForWildlife: (
    entityId: number,
    x: number,
    y: number,
    activeWorld?: CivWorld,
  ) => boolean;
  isHarvestableResource: (id: number, resource: ResourceComponent) => boolean;
  /** Whether a land unit can stand on this cell — the shore test for fish. */
  isLandCell: (x: number, y: number) => boolean;
  shouldMaintainGatheringOrder: (owner: number, gatherer: GathererComponent, isAiControlled: boolean) => boolean;
  findResourceApproachPlan: (
    villagerId: number,
    resourceId: number,
    activeWorld: CivWorld,
    probe?: 'automatic',
  ) => UnitMovementPlan | null;
  findNearestDropOffBuilding: (
    activeWorld: CivWorld,
    owner: number,
    resource: EconomyResourceKind,
    position: Position,
    excludeIds?: ReadonlySet<number>,
  ) => number | null;
  /** The walk from every node to the owner's nearest drop-off of a kind —
   *  what gather assignment ranks by (dropOffWalkField.ts). */
  findDropOffWalkField: DropOffWalkFields['fieldFor'];
  /** The range plan's answer, kept per unit cell and structural revision
   *  (unitRangeReach.ts): the AI's relic search asks it (work 128). */
  canUnitReachRange: UnitRangeReach;
  cartGround: import('./systems/aiTradePhase').CartGround;
  /** Which of a seat's villagers has the shortest walk to a building site
   *  (siteBuilderWalk.ts): the AI's builder for it (work 152 M1d). */
  nearestSiteBuilder: import('./siteBuilderWalk').NearestSiteBuilder;
  findWildlifeRangePlan: (
    entityId: number,
    target: Position,
    range: number,
    activeWorld: CivWorld,
  ) => UnitMovementPlan | null;
  getUnitTransform: (id: number, activeWorld: CivWorld) => UnitTransformComponent | null;
  findMovementPlan: (
    entityId: number,
    start: Position,
    candidates: Position[],
    preferCurrentCell: boolean,
    activeWorld?: CivWorld,
    isCellPassable?: (entityId: number, x: number, y: number, activeWorld: CivWorld) => boolean,
  ) => UnitMovementPlan | null;
  getNearestMoveCandidates: (target: Position) => Position[];
  isGarrisonedUnit: (id: number) => boolean;
  // Arrival half of the garrison command: the walk is the command, this is the
  // step that puts the unit inside once it gets there.
  garrisonUnit: import('./garrisonOps').GarrisonOps['garrisonUnit'];
  stepTransport: import('./transportOrders').TransportStep;
  retryShelter: (id: number, call: 'selected' | 'bell') => void;
  isMatchRunning: () => boolean;
  getOrCreateMemoryMap: (owner: number) => Map<number, MemoryEntry>;
  noteMemoryChanged: () => void;
  currentRelicHoldingOwner: () => number | null;
  finalizeMatchEnd: (
    outcome: 'victory' | 'defeat' | 'draw',
    winCondition: 'conquest' | 'wonder' | 'relic' | 'score',
    summary: string,
  ) => void;
  // Score-timer victory (spec §4.3): the per-owner score tally + the game
  // length (ticks) at which the highest-score player wins. `gameLength`
  // undefined = the score timer is disabled (conquest-only default).
  computePlayerScore: (owner: number) => number;
  gameLength: number | undefined;
  /** Coverage lab: the AI never launches an attack. */
  disableAiAttacks: boolean | undefined;
}
