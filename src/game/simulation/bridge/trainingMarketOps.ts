// Training / research / market / construction / garrison ops. Each path
// validates its preconditions, charges the cost, mutates the relevant side
// map, and triggers any follow-up bookkeeping (production-queue insert,
// inFlightTechByOwner update, occupancy sync). Mirrors the pre-extraction
// inline implementation byte-for-byte; the deps bag is the only structural
// change.

import { teamResearchTimeMultiplier, teamTrainTimeMultiplier } from './teamProductionBonuses';
import { ownerMarketBuyCost, ownerMarketSaleProceeds, ownerResearchCost, ownerTrainingCost } from './ownerCosts';
import type { EntityRef, Position } from 'civ-engine';
import type {
  BuildableBuildingType,
  BuildingComponent,
  BuildingType,
  MarketActionType,
  ResearchableTechnologyType,
  TrainableUnitType,
  UnitComponent,
  UnitType,
  VisionSourceComponent,
} from '../types';
import { createGarrisonOps, type GarrisonOps } from './garrisonOps';
import type { GameWorld } from './pureHelpers';
import { createEnemyDefenceLookup, isFootprintInsideDefenceReach } from './enemyDefenceRange';
import { haulersForBuilder } from './houseTraffic';
import { createAiSitePlacement, unfinishedSitesForBuilder } from './aiSitePlacement';
import { createFoundationClaimRules } from './foundationClaims';
import type { PlacementSearchStats } from './placementSearch';
import {
  canResearchAt,
  canTrainAt,
} from '../prototypeBuildingRules';
import {
  canAfford,
  isBuyMarketAction,
  marketCommodityForAction,
  researchTimeTicks,
  spendResources,
  trainingTimeTicks,
} from '../prototypeEconomyRules';

import type { BridgeState } from './bridgeState';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { createConstructionStart } from './constructionStartOps';
import {
  constructionStatesCodec,
  marketExchangeRatesCodec,
  playerCivilizationsCodec,
  playerResourcesCodec,
  productionQueuesCodec,
  researchedTechnologiesCodec,
} from './bridgeStateSerialize';
import { civTrainTimeMultiplier } from '../civBonusEffects';
import { shipwrightTrainTimeMultiplier } from '../dockTechEffects';
import {
  conscriptionTrainTimeMultiplier,
  uniqueTechTrainTimeMultiplier,
} from '../productionTechEffects';
import { EMPTY_TECH_SET } from '../economyTechEffects';

import { createTransportOrders, type TransportStep } from './transportOrders';

export interface TrainingMarketOpsDeps {
  structuralRevision?: () => number;
  freeLandingCell?: (x: number, y: number) => boolean;
  ensurePlayerScoreCounters: import('./garrisonOps').GarrisonOpsDeps['ensurePlayerScoreCounters'];
  world: GameWorld;
  legacyReplay?: boolean;
  humanPlayerId: number;
  mapWidth: number;
  mapHeight: number;
  marketTransactionAmount: number;
  marketRateStep: number;
  marketMinRate: number;
  state: BridgeState;
  // Phase 2D — `marketExchangeRates` migrated to
  // `world.state.aoe2.marketExchangeRates` via accessor + codec.
  accessor: BridgeStateAccessor;
  placementMode: { current: BuildableBuildingType | null };
  inFlightTechSetFor: (owner: number) => Set<ResearchableTechnologyType>;
  getSelectedEntityId: () => number | null;
  getTrainOptions: (owner: number, buildingType: BuildingType) => TrainableUnitType[];
  getResearchOptions: (
    owner: number,
    buildingType: BuildingType,
  ) => ResearchableTechnologyType[];
  getMarketOptions: (owner: number, buildingType: BuildingType) => MarketActionType[];
  getBuildOptions: (owner: number, unitType: UnitType) => BuildableBuildingType[];
  isPlacementBlocked: (
    x: number,
    y: number,
    width: number,
    height: number,
    buildingType?: BuildingType,
    builderIds?: readonly number[],
  ) => boolean;
  // The mover's own passability predicate, which the AI's seal guard walks
  // about a probe that is no unit (aiSitePlacement.ts).
  isCellPassableForUnit: (unitId: number, x: number, y: number) => boolean;
  isGarrisonedUnit: (id: number) => boolean;
  clearGathererOrder: (id: number) => void;
  clearUnitCommand: (id: number) => void;
  removeSelectedEntity: (id: number) => void;
  setUnitCommand: (
    unitId: number,
    command: import('./sharedTypes').UnitCommand,
  ) => void;
  addBuildingEntity: (
    owner: number,
    buildingType: BuildingType,
    position: Position,
    isComplete: boolean,
    vision?: VisionSourceComponent,
  ) => number;
  // Where a disembarking unit can stand: the nearest legal LAND cell to the
  // shore the transport was ordered to. Same helper the scenario loader uses
  // for a unit spawned onto a blocked cell.
  findScenarioSpawnPosition: (origin: Position) => Position | null;
  findBuildingSpawnPosition: import('./bridgeHelpers').FindBuildingSpawnPosition;
  placeFreshSpawnUnit: (entity: number, position: Position) => Position | null;
  clearPositionAndSyncOccupancy: (entity: number) => void;
  getEntityRef: (id: number) => EntityRef | null;
  markOutOfBandRenderChange: () => void;
}

export interface TrainingMarketOps {
  enqueueTraining(buildingId: number, unitType: TrainableUnitType): boolean;
  enqueueResearch(buildingId: number, technologyType: ResearchableTechnologyType): boolean;
  // Phase 1B (market.action): direct helper used by the handler. Pre-1B
  // `executeMarketAction` body modulo selection lookup.
  executeMarketActionDirect(playerId: number, actionType: MarketActionType): boolean;
  // Validator helper — re-checked at handler time too (B2 fix).
  playerOwnsCompletedMarket(playerId: number): boolean;
  garrisonUnit: GarrisonOps['garrisonUnit'];
  /** Load a land unit onto a Transport Ship. */
  boardTransport(unitId: number, transportId: number, onlyThis?: boolean): boolean;
  stepTransport: TransportStep;
  /** Put a Transport Ship's cargo ashore near `target`. */
  unloadTransport(transportId: number, target: Position): boolean;
  ungarrisonBuilding: GarrisonOps['ungarrisonBuilding'];
  // Multi-villager construction: spend resources once, create the building
  // once, then set a `build` command on each id in the list. Stale or
  // out-of-faction helper ids are silently skipped (AI tolerance pattern).
  // The list MUST be non-empty; the first id is treated as the primary
  // builder for affordability + build-options checks.
  startConstructionWithBuildersDirect(
    builderIds: readonly number[],
    buildingType: BuildableBuildingType,
    anchor: Position,
  ): boolean;
  findBuildPlacementNear(
    origin: Position,
    buildingType: BuildableBuildingType,
    builderIds?: readonly number[],
  ): Position | null;
  /** The AI site search's own counters (aiSitePlacement.ts). */
  readonly aiSitePlacementStats: PlacementSearchStats;
}

export function createTrainingMarketOps(deps: TrainingMarketOpsDeps): TrainingMarketOps {
  const {
    world,
    state,
    mapWidth,
    mapHeight,
    marketTransactionAmount,
    marketRateStep,
    marketMinRate,
    accessor,
    placementMode,
    inFlightTechSetFor,
    getTrainOptions,
    getResearchOptions,
    getMarketOptions,
    getBuildOptions,
    isPlacementBlocked,
    isCellPassableForUnit,
    isGarrisonedUnit,
    clearGathererOrder,
    clearUnitCommand,
    removeSelectedEntity,
    setUnitCommand,
    addBuildingEntity,
    findScenarioSpawnPosition,
    findBuildingSpawnPosition,
    placeFreshSpawnUnit,
    clearPositionAndSyncOccupancy,
    getEntityRef,
    markOutOfBandRenderChange,
  } = deps;

  // Transport loading/unloading lives in its own module; it shares this file's
  // garrison side maps and spawn helpers but nothing else.
  const garrisonOps = createGarrisonOps({
    ensurePlayerScoreCounters: deps.ensurePlayerScoreCounters,
    freeLandingCell: deps.freeLandingCell, passable: isCellPassableForUnit,
    legacyReplay: deps.legacyReplay,
    world,
    accessor,
    isGarrisonedUnit,
    clearGathererOrder,
    clearUnitCommand,
    clearPositionAndSyncOccupancy,
    placeFreshSpawnUnit,
    findScenarioSpawnPosition,
    findBuildingSpawnPosition,
    removeSelectedEntity,
    placementMode,
    markOutOfBandRenderChange,
  });

  function enqueueTraining(buildingId: number, unitType: TrainableUnitType): boolean {
    const building = world.getComponent<BuildingComponent>(buildingId, 'building');
    if (!building) return false;

    const construction = accessor.get(constructionStatesCodec).get(buildingId);
    if (construction && !construction.isComplete) return false;

    if (
      !canTrainAt(building.buildingType, unitType)
      || !getTrainOptions(building.owner, building.buildingType).includes(unitType)
    ) {
      return false;
    }

    const stockpile = accessor.get(playerResourcesCodec).get(building.owner);
    if (!stockpile) return false;

    // Cost + train time both read the owner's persisted civ (+ age/tech) state.
    // The price is the owner's (ownerCosts.ts: every civilization cost rule,
    // such as the Goth infantry -15/20/25/30% by age, and Shipwright's -20% ship
    // wood) — the one the validator gates on and the train button quotes. The
    // time takes the Aztec military rule (time / 1.15) and Conscription (x0.75
    // at military buildings).
    const ownerCiv = accessor.get(playerCivilizationsCodec).get(building.owner);
    const ownerTechs = accessor.get(researchedTechnologiesCodec).get(building.owner) ?? EMPTY_TECH_SET;
    const cost = ownerTrainingCost(accessor, building.owner, unitType);
    if (!canAfford(stockpile, cost)) return false;

    spendResources(stockpile, cost);
    accessor.markDirty(playerResourcesCodec);
    const totalTicks = Math.max(
      1,
      Math.round(
        trainingTimeTicks(unitType)
          * civTrainTimeMultiplier(ownerCiv, unitType)
          * shipwrightTrainTimeMultiplier(ownerTechs, unitType)
          * conscriptionTrainTimeMultiplier(ownerTechs, building.buildingType)
          * uniqueTechTrainTimeMultiplier(ownerTechs, building.buildingType)
          * teamTrainTimeMultiplier(accessor, building.owner, building.buildingType, unitType),
      ),
    );
    accessor.mutate(productionQueuesCodec, (m) => {
      const queue = m.get(buildingId) ?? [];
      queue.push({
        kind: 'unit',
        label: unitType,
        unitType,
        remainingTicks: totalTicks,
        totalTicks,
        isBlocked: false,
      });
      m.set(buildingId, queue);
    });
    return true;
  }

  function enqueueResearch(
    buildingId: number,
    technologyType: ResearchableTechnologyType,
  ): boolean {
    const building = world.getComponent<BuildingComponent>(buildingId, 'building');
    if (!building) return false;

    const construction = accessor.get(constructionStatesCodec).get(buildingId);
    if (construction && !construction.isComplete) return false;

    if (!canResearchAt(building.buildingType, technologyType)) return false;
    if (!getResearchOptions(building.owner, building.buildingType).includes(technologyType)) {
      return false;
    }

    if (inFlightTechSetFor(building.owner).has(technologyType)) {
      return false;
    }

    const stockpile = accessor.get(playerResourcesCodec).get(building.owner);
    if (!stockpile) return false;

    // The owner's price (ownerCosts.ts): the civilization research discounts
    // at the owner's age, or for Spies the live 200 gold per enemy villager,
    // halved by Atheism — the one the validator gates on and the button quotes.
    const cost = ownerResearchCost(world, accessor, building.owner, technologyType);
    if (!canAfford(stockpile, cost)) return false;

    spendResources(stockpile, cost);
    accessor.markDirty(playerResourcesCodec);
    const totalTicks = Math.max(1, Math.round(
      researchTimeTicks(technologyType)
        * teamResearchTimeMultiplier(accessor, building.owner, building.buildingType, technologyType),
    ));
    accessor.mutate(productionQueuesCodec, (m) => {
      const queue = m.get(buildingId) ?? [];
      queue.push({
        kind: 'technology',
        label: technologyType,
        technologyType,
        remainingTicks: totalTicks,
        totalTicks,
        isBlocked: false,
      });
      m.set(buildingId, queue);
    });
    inFlightTechSetFor(building.owner).add(technologyType);
    return true;
  }

  // Phase 1B (market.action) authoritative-resolution helper. Body
  // verbatim modulo: `playerId` replaces selection-lookup; checks the
  // player owns at least one COMPLETED market building. Used by the
  // market.action handler at start of next step's processCommands.
  function executeMarketActionDirect(playerId: number, actionType: MarketActionType): boolean {
    if (!playerOwnsCompletedMarket(playerId)) return false;
    if (!getMarketOptions(playerId, 'market').includes(actionType)) return false;

    const stockpile = accessor.get(playerResourcesCodec).get(playerId);
    if (!stockpile) return false;

    const commodity = marketCommodityForAction(actionType);
    const rate = accessor.get(marketExchangeRatesCodec)[commodity];
    if (isBuyMarketAction(actionType)) {
      const goldCost = ownerMarketBuyCost(accessor, playerId, commodity);
      if (stockpile.gold < goldCost) return false;
      stockpile.gold -= goldCost;
      accessor.markDirty(playerResourcesCodec);
      stockpile[commodity] += marketTransactionAmount;
      accessor.mutate(marketExchangeRatesCodec, (m) => {
        m[commodity] = rate + marketRateStep;
      });
      return true;
    }

    if (stockpile[commodity] < marketTransactionAmount) return false;
    stockpile[commodity] -= marketTransactionAmount;
    stockpile.gold += ownerMarketSaleProceeds(accessor, playerId, commodity);
    accessor.markDirty(playerResourcesCodec);
    accessor.mutate(marketExchangeRatesCodec, (m) => {
      m[commodity] = Math.max(marketMinRate, rate - marketRateStep);
    });
    return true;
  }

  // Returns true iff the player owns at least one completed market
  // building. The market.action validator and handler both use this to
  // gate the trade — pre-1B `executeMarketAction` enforced this implicitly
  // via the selected-entity lookup.
  function playerOwnsCompletedMarket(playerId: number): boolean {
    for (const id of world.query('building')) {
      const building = world.getComponent<BuildingComponent>(id, 'building');
      if (!building || building.owner !== playerId || building.buildingType !== 'market') {
        continue;
      }
      const construction = accessor.get(constructionStatesCodec).get(id);
      if (construction && !construction.isComplete) continue;
      return true;
    }
    return false;
  }


  const startConstructionWithBuildersDirect = createConstructionStart({
    legacyReplay: deps.legacyReplay,
    world, accessor, mapWidth, mapHeight,
    getBuildOptions, isPlacementBlocked, addBuildingEntity, getEntityRef,
    clearGathererOrder, setUnitCommand, markOutOfBandRenderChange,
  });

  // The AI's site search lives in its own module; it shares this file's
  // placement validator, and its seal guard counts every unstarted foundation
  // as the wall it will be (foundationClaims.ts, work 126).
  const siteThreats = deps.legacyReplay ? undefined : createEnemyDefenceLookup(accessor);
  const aiSitePlacement = createAiSitePlacement({
    state, mapWidth, mapHeight, isCellPassableForUnit,
    // This is a preference of the computer building a new site. Leave
    // manual placements and the shared construction validator alone.
    isPlacementBlocked(x, y, width, height, type, builders) {
      if (isPlacementBlocked(x, y, width, height, type, builders)) return true;
      const builder = builders?.[0];
      if (!siteThreats || builder === undefined) return false;
      const unit = world.getComponent<UnitComponent>(builder, 'unit');
      return unit !== undefined && isFootprintInsideDefenceReach(
        { x, y }, { width, height }, siteThreats(world, unit.owner),
      );
    },
    canBuild: (builderId, buildingType) => {
      const unit = world.getComponent<UnitComponent>(builderId, 'unit');
      return unit !== undefined && getBuildOptions(unit.owner, unit.unitType).includes(buildingType);
    },
    unfinishedSites: (builderId) => unfinishedSitesForBuilder(world, accessor, state, builderId),
    haulersForBuilder: deps.legacyReplay ? undefined : builderId => haulersForBuilder(world, builderId),
    unstartedFoundationCells: createFoundationClaimRules(world, accessor).unstartedFoundationCells,
  });

  return {
    enqueueTraining,
    enqueueResearch,
    executeMarketActionDirect,
    playerOwnsCompletedMarket,
    ...garrisonOps,
    ...createTransportOrders(deps, garrisonOps),
    startConstructionWithBuildersDirect,
    findBuildPlacementNear: aiSitePlacement.findBuildPlacementNear,
    aiSitePlacementStats: aiSitePlacement.stats,
  };
}
