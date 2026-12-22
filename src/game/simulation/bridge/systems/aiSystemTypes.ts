// Shared type contracts for the AI planner system (`prototypeAi`). The system
// entry point lives in `aiSystem.ts`; per-tick decision phases live in the
// `aiSystem*Phase.ts` siblings. `AiSystemDeps` is the injected dependency
// surface; the phases get it as `AiPhaseDeps`, without the purchase commands,
// which only `aiPurchases.ts` holds (work 141 M2a-2a). `AiOwnerContext` bundles
// the per-owner, per-tick state the phases read/mutate.

import { type EntityRef, type Position, type VisibilityMap } from 'civ-engine';
import type {
  AgeType, GarrisonRelease,
  BuildingType,
  PlayerResources,
  ResearchableTechnologyType,
  TrainableUnitType,
  UnitType,
} from '../../types';
import type { GameWorld } from '../pureHelpers';
import type { UnitRangeReach } from '../unitRangeReach';
import type { BuildSite, NearestSiteBuilder } from '../siteBuilderWalk';
import type { MonkTask, UnitCommand } from '../sharedTypes';
import type { AiState } from '../../ai';
import type { AiPurchaseCommands, AiPurchases } from './aiPurchases';

export type CivWorld = GameWorld;
type PushMonkContextAtEntityIntention = (
  monkId: number,
  targetEntityId: number,
  options: { expectedOwner: number; intendedTaskKind: MonkTask['kind'] },
) => void;

/** What the bridge hands the AI: its phases' dependencies, the purchase commands and the pending queue. */
export interface AiSystemDeps extends AiPhaseDeps, AiPurchaseCommands {
  // Phase 1C — read-only handle to the dispatcher's pending intention
  // queue. aiSystem inspects it each decision tick to compute "effective"
  // queue / in-flight counts: an intention pushed this tick won't appear in
  // `productionQueues` / `inFlightTechByOwner` until the handler runs at
  // the NEXT tick, so without this gate aiSystem would re-push every
  // decision tick and over-spend across the silent-no-op B2 surface. The
  // phases never hold it (work 141 M2a-2a): a queued command can be rewritten
  // in place, so only `aiSystem.ts` reads it.
  pendingCommands: ReadonlyArray<{ type: string; data: Record<string, unknown> }>;
}

/** The AI's dependencies as its phases see them: every purchase goes through `AiOwnerContext.purchases`. */
export interface AiPhaseDeps {
  world: GameWorld;
  legacyReplay?: boolean;
  legacyMatchRules?: boolean;
  humanPlayerId: number;
  /** Coverage lab: when true neither the attack phase nor the ferry phase
   *  (the amphibious attack) runs, so no AI seat launches an attack by land
   *  or sea and an all-AI match runs to its horizon. */
  attacksDisabled?: boolean;
  visibility: VisibilityMap;
  // Phase 2D: townCenterRefs/aiStates/population/playerResources/unitCommands/
  // wildlifeStates migrated to world.state.aoe2.* — per-tick reads via accessor.
  accessor: import('../bridgeStateAccessor').BridgeStateAccessor;
  monksByOwner: Map<number, Set<number>>;
  currentEntityId: (activeWorld: CivWorld, ref: EntityRef | null | undefined) => number | null;
  getPlayerAge: (owner: number) => import('../../types').AgeType;
  villagerRebalance: (owner: number, targets: AiState['villagerTargets']) => void;
  findOwnedBuilding: (owner: number, buildingType: BuildingType) => number | null;
  findOwnedUnitOnMap: (owner: number, unitType: UnitType) => number | null;
  ownerHasConquestUnitOnMap: (owner: number) => boolean;
  /** Whether a land unit can stand on this cell — the shore test for fish. */
  isLandCell: (x: number, y: number) => boolean;
  isTerrainPassableForUnitId: (id: number, x: number, y: number) => boolean;
  hasPendingUnitCommand: (unitId: number) => boolean;
  /** Same structural obstacles and gate rights as the unit's path search. */
  isCellPassableForUnit: (unitId: number, x: number, y: number, activeWorld: GameWorld) => boolean;
  ownedMilitaryUnitIds: (owner: number) => Set<number>;
  ownedMilitaryUnitIdsOnMap: (owner: number) => Set<number>;
  findOwnedMilitaryUnits: (owner: number) => Array<{ id: number }>;
  hasOwnedWonder: (owner: number) => boolean;
  isConstructingBuilding: (owner: number, buildingType: BuildingType) => boolean;
  /** Can this unit walk to a cell beside that building? The MOVER's own
   *  answer — the same call `playerCommandsSystem` makes, whose null clears a
   *  build command — so the crew phase and the command loop cannot disagree
   *  about whether a site can be worked. */
  findBuildingApproachPlan: import('../movementPlanOps').MovementPlanOps['findBuildingApproachPlan'];
  /** Can this unit walk to within `range` of that cell? The range plan's own
   *  answer, the one `monkBehaviorSystem` walks a Monk's pickup by, kept per
   *  unit cell and structural revision (unitRangeReach.ts), so the AI never
   *  sends a Monk for a relic it cannot reach (work 128). */
  canUnitReachRange: UnitRangeReach;
  isTrebuchetStationary: (id: number) => boolean;
  findBuildingSpawnPosition: import('../bridgeHelpers').FindBuildingSpawnPosition;
  cartGround: import('./aiTradePhase').CartGround;
  /** Of the villagers a seat could send to a site, the one with the shortest
   *  walk to it (siteBuilderWalk.ts, work 152 M1d). `aiSystem.ts` hands it to
   *  the per-owner helpers; the phases reach it through
   *  `findAvailableVillagerForBuild`. */
  nearestSiteBuilder: NearestSiteBuilder;
  pickWatchTowerPlacement: (
    townCenterPosition: Position,
    enemyPosition: Position,
    builderIds?: readonly number[],
  ) => Position | null;
  // Phase 1C — AI-decision intention push (DESIGN v17 §6.5/§6.6). The
  // dispatcher's `drainPendingCommands` between ticks submits each via
  // `world.submitWithResult`; the corresponding handler runs at the start
  // of the NEXT tick's `processCommands`. Pre-1B `startConstruction` lives
  // on as `startConstructionDirect` for the handler delegate path. The
  // commands that spend are `AiPurchaseCommands` (`aiPurchases.ts`).
  findBuildPlacementNear: (
    nearby: Position,
    buildingType: BuildingType,
    /** The builders the site would be built by. A site none of them can walk
     *  to is skipped, exactly as the placement validator would refuse it. */
    builderIds?: readonly number[],
  ) => Position | null;
  countOwnedUnits: (owner: number, unitType: UnitType) => number;
  countQueuedUnits: (buildingId: number, unitType: TrainableUnitType) => number;
  canAdvanceToFeudalAge: (owner: number) => boolean;
  canAdvanceToCastleAge: (owner: number) => boolean;
  canAdvanceToImperialAge: (owner: number) => boolean;
  pushUnitContextIntention: (
    unitId: number,
    target: { x: number; y: number },
    garrison: boolean,
  ) => void;
  getTrainOptions: (owner: number, buildingType: BuildingType) => TrainableUnitType[];
  getResearchOptions: (
    owner: number,
    buildingType: BuildingType,
  ) => ResearchableTechnologyType[];
  pushAiMonkTaskIntentions: (
    owner: number,
    pushMonkContextAtEntityIntention: PushMonkContextAtEntityIntention,
    canReachWithinMonkRange: (unitId: number, target: Position) => boolean,
    canReachMonastery: (unitId: number, buildingId: number) => boolean,
  ) => void;
  pushMonkContextAtEntityIntention: PushMonkContextAtEntityIntention;
  findPreferredVisibleEnemyUnit: import('../targetFindingOps').TargetFindingOps['findPreferredVisibleEnemyUnit'];
  findPreferredVisibleEnemyBuilding: import('../targetFindingOps').TargetFindingOps['findPreferredVisibleEnemyBuilding'];
  // Phase 1C: AI-decision systems push intentions; the dispatcher submits
  // between ticks. These are NOT synchronous facades — return value is
  // always true (queued; handler runs at next tick). Renamed from
  // `issueUnit*Command` per full-review iter-1 R2-M2/R2-D4 to match the
  // contract: pre-1B's facade returned false on stale targets and the
  // fallback chain depended on that; post-1C the chain semantics changed
  // and the misleading name caused R2-M2's silent dead-fallback bug.
  submitUnitAttackIntention: (
    attackerId: number,
    targetId: number,
    targetKind: 'unit' | 'building' | 'resource',
  ) => boolean;
  submitUnitMoveIntention: (unitId: number, target: Position) => boolean;
  pushUnitContextAtEntityIntention: (
    unitId: number,
    targetEntityId: number,
    garrison: boolean,
  ) => void;
  pushBuildingActionIntention: (buildingId: number, actionType: 'ungarrison', release?: GarrisonRelease) => void;
}

// Per-owner, per-decision-tick context threaded into each decision phase. Bundles
// the state formerly closed over inside the single `execute` closure so the
// phases can live in sibling modules while sharing identical references (the
// pending-intention maps and `claimedVillagers` are mutated across phases and
// owners within a tick, so they must be the same instances).
export interface AiOwnerContext {
  activeWorld: CivWorld;
  owner: number;
  state: AiState;
  interval: number;
  currentTick: number;
  ownerTownCenterId: number | null;
  ownerTownCenterPosition: Position | null | undefined;
  /** The enemy this AI is attacking: its nearest one. Null when it has no
   *  enemy left with a Town Center. */
  targetOwner: number | null;
  targetTownCenterId: number | null;
  targetTownCenterPosition: Position | null | undefined;
  /**
   * Where to march when NO enemy Town Center is left anywhere — the nearest
   * surviving enemy building that counts toward conquest.
   *
   * READ BY THE ATTACK PHASE AND NOTHING ELSE, deliberately. A conquest match
   * can continue on the strength of a single house, so an AI that can
   * only aim at Town Centers stands beside a base it cannot finish and the
   * match never ends. Folding this into `targetTownCenterPosition` instead
   * looked simpler and REGRESSED the age-up: that field is also read by
   * `aiFerryPhase`, which stands down the ordinary march AND discretionary
   * building to fund a Transport Ship, so handing it a position stalled the
   * economy (`aiPlayer.test.ts` :: "ages up through the ages within a generous
   * tick budget" went red, reaching Feudal and never Castle). Keeping it in its
   * own field is what makes this change reach only the thing it is about.
   */
  lastResortTargetId: number | null;
  lastResortTargetPosition: Position | null | undefined;
  /** Armed non-villagers in sight around our own town this decision. */
  baseAttackers: number;
  /** A lone rider still in view can guide a tower without setting off the bell. */
  passingScout: Position | null;
  currentAge: AgeType;
  stockpile: PlayerResources | undefined;
  populationBlocked: boolean;
  unitCommands: Map<number, UnitCommand>;
  claimedVillagers: Set<number>;
  /** Named a site: the available villager with the shortest walk to it. With
   *  none: the first available in entity order (aiSystemGating.ts). */
  findAvailableVillagerForBuild: (ownerId: number, site?: BuildSite) => number | null;
  findIdleProducerLocal: import('./aiSystemGating').OwnerProducerHelpers['findIdleProducerLocal'];
  pendingTrainsByBuilding: Map<number, number>;
  pendingResearchByBuilding: Map<number, number>;
  pendingResearchKeys: Set<string>;
  pendingBuildsByOwner: Map<number, number>;
  /**
   * What the owner's build order is stuck on this decision tick — the cost of
   * the highest-priority building it wants and cannot pay for — or null when it
   * can pay for everything it wants.
   *
   * WRITTEN by the building phase, READ by the production phase, which runs
   * after it on the same context in the same tick. It is a handover rather than
   * a recomputation because the two phases must agree on the answer: the
   * production phase would have to rebuild the building phase's `missing`
   * closure, its farm count and its per-owner discounted prices to ask the same
   * question, and any drift between the two copies would aim the Market at a
   * building the AI is not waiting for. Null on a tick the building phase did
   * not run (the ferry owns it).
   */
  blockedBuildCost: Partial<PlayerResources> | null;
  /** Price of ordinary placements already requested, deducted from a copy for surplus trades. */
  afterConstruction?: PlayerResources;
  /**
   * The one way this decision buys anything (`aiPurchases.ts`, work 141
   * M2a-2a). Once DE's escrow opens the decision's budget, it checks each
   * purchase against it and counts it, so no path can forget to.
   */
  purchases: Readonly<AiPurchases>;
}
