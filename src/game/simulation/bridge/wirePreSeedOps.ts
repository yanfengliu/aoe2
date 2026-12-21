import { isPlayerTaskedVillager, playerFishing } from './gatherCarryOn';
import type { BuildingComponent } from '../types';
// Pre-seed factory wireup. Runs before the scenario has been seeded /
// hydrated; constructs the read/query/geometry ops (trebuchet state, fog
// memory, debug snapshot, match-end, transform, player queries, options
// rules, research availability, combat state, entity create, cell
// passability, movement plan, spawn finders, gatherer order). Keeps
// wireBridgeOps thin by isolating the first-half wiring.

import { bonusAttackRange } from '../teamCombatBonuses';
import { aiStatesCodec, matchSettingsCodec, playerCivilizationsCodec, playerTeamsCodec, priorPrerequisitesCodec } from './bridgeStateSerialize';
import { buildingFootprint } from './pureHelpers';
import { createTrebuchetStateOps } from './trebuchetState';
import { createFogMemoryOps } from './fogMemoryOps';
import { createMatchEndOps } from './matchEndOps';
import { createCombatStateFactory } from './combatStateFactory';
import { createEntityCreateOps } from './entityCreateOps';
import { createCellPassability } from './cellPassability';
import {
  createBuilderReachability,
  withBuilderReachability,
  type BuilderReachabilityStats,
} from './builderReachability';
import { withPlayerKnowledge, type PlacementKnowledgeStats } from './placementKnowledge';
import { createFoundationStart } from './foundationStart';
import { createFoundationClaimRules } from './foundationClaims';
import { createFootprintClearing } from './footprintClearing';
import { isCellSeen, readSightOwners } from './humanSight';
import { createDebugSnapshotOps } from './debugSnapshotOps';
import type { PlacementSearchStats } from './placementSearch';
import { createTransformOps } from './transformOps';
import { createMovementPlanOps } from './movementPlanOps';
import { createUnitRangeReach } from './unitRangeReach';
import { createCartGround } from './systems/aiTradePhase';
import { createSiteBuilderWalk } from './siteBuilderWalk';
import { createDropOffWalkFields, type DropOffWalkFieldStats } from './dropOffWalkField';
import { collectDropOffBuildings, preferSafeDropOffs } from './dropOffBuildings';
import { createRelicDangerLookup } from './relicRouteSafety';
import { createGatherDangerLookup } from './gatherRouteSafety';
import { createWorkExits } from './aiTownExit';
import { createEnemyDefenceLookup } from './enemyDefenceRange';
import { createOptionsRules } from './optionsRules';
import { createPlayerQueries } from './playerQueries';
import { createSpawnFinders, createGathererOrderOps } from './bridgeHelpers';
import { createResearchAvailability } from './researchAvailability';
import { civDenies } from '../civTechTree';
import { VisibilityCell } from './visibilityCell';
import { HUMAN_PLAYER_ID } from '../prototypeScenario';
import type { WireBridgeOpsDeps } from './wireBridgeOpsTypes';

export type WirePreSeedOpsDeps = Pick<
  WireBridgeOpsDeps,
  | 'world'
  | 'state'
  | 'accessor'
  | 'visibility'
  | 'matchState'
  | 'worldOccupancy'
  | 'tiles'
  | 'isBootstrappingScenarioRef'
  | 'ensurePlayerScoreCounters'
  | 'getEntityRef'
  | 'enqueueRejection'
> & { legacyReplay: boolean };

export function wirePreSeedOps(deps: WirePreSeedOpsDeps) {
  const {
    world,
    state,
    accessor,
    visibility,
    matchState,
    worldOccupancy,
    tiles,
    isBootstrappingScenarioRef,
    ensurePlayerScoreCounters,
    getEntityRef,
    enqueueRejection,
  } = deps;
  const { movePathCache } = state;

  // visibility cell still constructed here since it's bridge-internal.
  const visibilityCell = new VisibilityCell(visibility);
  // Phase 2E: closure-scoped fingerprint cache shared between the
  // bootstrap syncVisibilitySources call (in registerBridgeSystems) and
  // the per-tick visibilitySystem. The per-tick system uses these to
  // detect "no source moved this tick" and skip the visibility cell's
  // markDirty path; without sharing the bootstrap-populated cache, tick 1
  // would redundantly re-setSource every entity. Save/load doesn't
  // round-trip these — every bridge construction (fresh world or post-
  // load) starts with an empty Map and the bootstrap call (which runs
  // after world hydration, before tick 1) repopulates it from world.query.
  const visibilityFingerprints = new Map<
    number,
    import('./visibility').VisibilitySourceFingerprint
  >();

  const trebuchetStateOps = createTrebuchetStateOps(accessor);

  const {
    getOrCreateMemoryMap,
    noteMemoryChanged,
    getFogMemoryEntities,
    getHumanFogMemorySize,
  } = createFogMemoryOps({
    world,
    accessor,
    humanPlayerId: HUMAN_PLAYER_ID,
    visibility,
  });

  // The walk field is wired below, after cell passability exists; the
  // snapshot reads its statistics through this cell.
  let walkFieldStats: DropOffWalkFieldStats | null = null;
  let builderReachStats: BuilderReachabilityStats | null = null;
  let placementKnowledgeStats: PlacementKnowledgeStats | null = null;
  // The AI site search is wired after the scenario is seeded (wirePostSeedOps),
  // so it hands its counters back through this setter.
  let aiSitePlacementStats: PlacementSearchStats | null = null;
  const setAiSitePlacementStats = (stats: PlacementSearchStats): void => {
    aiSitePlacementStats = stats;
  };
  const matchEndOps = createMatchEndOps({
    world,
    matchState,
    humanPlayerId: HUMAN_PLAYER_ID,
    state,
    accessor,
  });
  const { getHumanWonderCountdownTicks, getHumanRelicCountdownTicks } = matchEndOps;

  const placementOccupancy = createCellPassability({
    world,
    humanPlayerId: HUMAN_PLAYER_ID,
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
    worldOccupancy,
    tiles,
    accessor,
  });
  const {
    buildingOccupiesCell,
    isTerrainPassableForUnit,
    isTerrainPassableForUnitId,
    isCellBlockedByBuilding,
    isCellBlockedByResource,
    isCellPassableForSpawn,
    isCellPassableForSpawnInDomain,
    isCellPassableForUnit,
    isCellPassableForWildlife,
    isHarvestableResource,
    isGarrisonedUnit,
    getActionOptions,
  } = placementOccupancy;

  const transformOps = createTransformOps({
    world,
    water: deps.legacyReplay ? undefined : (x, y) => isCellPassableForSpawnInDomain(x, y, 'water'),
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
    worldOccupancy,
    tiles,
    accessor,
    unitAttackFeed: state.unitAttackFeed,
    isBootstrappingScenario: () => isBootstrappingScenarioRef.current,
  });
  const {
    placeFreshSpawnUnit,
    clearPositionAndSyncOccupancy,
    syncSpawnedEntityOccupancy,
    rebuildWorldOccupancyFromWorld,
  } = transformOps;

  const playerQueries = createPlayerQueries({ world, state, accessor, legacyReplay: deps.legacyReplay });
  const {
    hasTechnology,
    hasCompletedBuilding,
    getPlayerAge,
    getPlayerCivilization,
    isAtLeastAge,
    countCompletedAgePrerequisites,
    canAdvanceToFeudalAge,
    canAdvanceToCastleAge,
    canAdvanceToImperialAge,
    latestResearchedInChain,
    hasOwnedWonder,
  } = playerQueries;

  const {
    getTrainOptions,
    getResearchOptions,
    getVisibleResearchOptions,
    getMarketOptions,
    getBuildOptions,
  } = createOptionsRules({
    latestResearchedInChain,
    hasTechnology,
    getPlayerAge,
    isAtLeastAge,
    getPlayerCivilization,
    rawCivilizationOf: (owner) => accessor.get(playerCivilizationsCodec).get(owner),
    canAdvanceToFeudalAge,
    canAdvanceToCastleAge,
    canAdvanceToImperialAge,
    legacyReplay: deps.legacyReplay,
    hasCompletedBuilding: (owner, type) =>
      (!deps.legacyReplay && !!accessor.get(priorPrerequisitesCodec).get(owner)?.has(type))
      || hasCompletedBuilding(owner, type),
    hasOwnedWonder,
    // Nomad (§5.4): the owner may place their FIRST Town Center in any age —
    // only while they own none at all, standing or under construction.
    nomadFirstTownCenter: (owner: number) => {
      if (!accessor.get(matchSettingsCodec).nomadStart) return false;
      for (const id of world.query('building')) {
        const building = world.getComponent<BuildingComponent>(id, 'building');
        if (building && building.owner === owner && building.buildingType === 'town-center') {
          return false;
        }
      }
      return true;
    },
  });

  // agent-affordances A1: shared reason engine (validator messages +
  // buildingOptionsOps). The `Summary` half is the same answer sized for a
  // command tooltip — see commandAvailability.ts.
  const { researchUnavailableReason, researchUnavailableSummary } = createResearchAvailability({
    getPlayerAge,
    hasTechnology,
    countCompletedAgePrerequisites,
    getResearchOptions,
    civilizationDenying: (owner, tech) => {
      const civ = accessor.get(playerCivilizationsCodec).get(owner);
      return civ !== undefined && civDenies(civ, tech) ? civ : undefined;
    },
  });

  const createCombatState = createCombatStateFactory({
    hasTechnology,
    getCivilization: getPlayerCivilization,
    getAge: getPlayerAge,
    teamAttackRangeBonus: (owner, unitType) => bonusAttackRange(
      accessor.get(playerTeamsCodec),
      accessor.get(playerCivilizationsCodec),
      owner,
      unitType,
    ),
  });

  const entityCreateOps = createEntityCreateOps({
    world,
    state,
    accessor,
    ensurePlayerScoreCounters,
    createCombatState,
    syncSpawnedEntityOccupancy,
    getEntityRef,
  });
  const { addUnitEntity, addBuildingEntity, addResourceEntity } = entityCreateOps;

  const { getDebugSnapshot } = createDebugSnapshotOps({
    world,
    worldOccupancy,
    isCellPassableForUnit,
    pendingSystemCommands: () => state.pendingCommands.length,
    accessor,
    walkFieldStats: () => walkFieldStats,
    builderReachStats: () => builderReachStats,
    placementKnowledgeStats: () => placementKnowledgeStats,
    aiSitePlacementStats: () => aiSitePlacementStats,
  });

  // The gather comparator's walk metric (dropOffWalkField.ts; register entry
  // 2026-09-01) rides on the movement-plan ops object, which every system dep
  // bag already spreads. Its drop-offs are exactly the ones the nearest-
  // drop-off lookup would return: complete, and the safe ones first.
  const enemyStaticDefences = createEnemyDefenceLookup(accessor);
  const gatherDangerFor = deps.legacyReplay ? undefined : createGatherDangerLookup(accessor, enemyStaticDefences, visibility);
  const relicDangerFor = deps.legacyReplay ? undefined : createRelicDangerLookup(accessor, visibility);
  const dropOffWalkFields = createDropOffWalkFields({
    gatherDangerFor,
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
    isCellPassableForUnit,
    structuralRevision: () => worldOccupancy.structuralRevision(),
    listDropOffBuildings: (activeWorld, owner, kind, route) => preferSafeDropOffs(
      collectDropOffBuildings(activeWorld, accessor, owner, kind, route),
      enemyStaticDefences(activeWorld, owner),
    ),
  });
  const { fieldFor: findDropOffWalkField } = dropOffWalkFields;
  walkFieldStats = dropOffWalkFields.stats;
  const planOps = createMovementPlanOps({
      playerGatherer: unit => {
        const ai = accessor.get(aiStatesCodec).has(unit.owner);
        return isPlayerTaskedVillager(unit.owner, unit.unitType, ai) || playerFishing(unit.owner, unit.unitType, ai);
      },
      gatherDangerFor, relicDangerFor,
      world,
      legacyReplay: deps.legacyReplay,
      mapWidth: world.grid.width,
      mapHeight: world.grid.height,
      movePathCache,
      isCellPassableForUnit,
      isCellPassableForWildlife,
      structuralRevision: () => worldOccupancy.structuralRevision(),
      // What is in the way, in the placement validator's own words, so the
      // "cannot reach that cell" toast names it (moveDestinationSearch.ts).
      describeBlockedCell: (x, y) => placementOccupancy.describePlacementBlockers(x, y, 1, 1)?.cause ?? null,
  });
  const movementPlanOps = {
    ...planOps,
    findDropOffWalkField,
    // The computer's Monks ask it of every relic they know of (work 128).
    canUnitReachRange: createUnitRangeReach(planOps.findUnitRangePlan, () => worldOccupancy.structuralRevision(), relicDangerFor),
    cartGround: createCartGround(world.grid, placementOccupancy.isCellPassableForLandOwner, () => worldOccupancy.structuralRevision()),
  };
  const {
    uniquePositions,
    getApproachCellsForFootprint,
    getNearestMoveCandidates,
  } = movementPlanOps;

  // Whom an unstarted foundation stands aside for, and whom it will wall in
  // (foundationClaims.ts, work 126): the placement answers and their routes.
  const foundationClaims = createFoundationClaimRules(world, accessor);
  const { futureWallsOf } = foundationClaims;
  // Reachability (builderReachability.ts; register entry 2026-09-06): a
  // placement the game accepts has to be one a builder can walk to, and so does
  // every anchor it suggests. Folded into the three placement answers here so
  // the preview, the validator, the authoritative re-check and the suggestion
  // cannot disagree — the pairing `isPlacementBlocked` already keeps for shore
  // placement. The ring comes from the movement ops, so "beside the footprint"
  // has one definition.
  const builderReachability = createBuilderReachability({
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
    isCellPassableForUnit,
    structuralRevision: () => worldOccupancy.structuralRevision(),
    getApproachCellsForFootprint,
    futureWallsOf,
  });
  // Which villager walks to a building site (siteBuilderWalk.ts, work 152 M1d):
  // the flood walks the planner's predicate from the planner's ring, and a site
  // still to be placed asks the placement rule's reach of the villager it
  // would name, because the validator will. It rides to the systems on the
  // movement-plan ops, as the two reach asks above do.
  const nearestSiteBuilder = createSiteBuilderWalk({
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
    isCellPassableForUnit,
    getApproachCellsForFootprint,
    canBuilderReachFootprint: (builderId, site, activeWorld) => builderReachability
      .canAnyBuilderReachFootprint([builderId], site.x, site.y, site.width, site.height, activeWorld),
    structuralRevision: () => worldOccupancy.structuralRevision(),
  });
  // The player places by what it has explored (placementKnowledge.ts; work
  // 122): the same three answers, read through the fog for the human seat and
  // from the true map for every AI seat.
  const truthWithRoutes = withBuilderReachability(
    placementOccupancy, builderReachability, world, foundationClaims.standsAsideFor,
  );
  const playerKnowledge = withPlayerKnowledge(truthWithRoutes, {
    world,
    accessor,
    visibility,
    humanPlayerId: HUMAN_PLAYER_ID,
    mapWidth: world.grid.width,
    mapHeight: world.grid.height,
    occupancy: placementOccupancy,
    isCellPassableForUnit,
    getApproachCellsForFootprint,
    structuralRevision: () => worldOccupancy.structuralRevision(),
    fogMemoryViews: () => getFogMemoryEntities(new Set()),
    standsAsideFor: foundationClaims.standsAsideFor,
    futureWallsOf,
  });
  const { isPlacementBlocked, describePlacementBlockers, findOpenPlacementAnchors } = playerKnowledge;
  builderReachStats = builderReachability.stats;
  placementKnowledgeStats = playerKnowledge.stats;
  // Updates 46295 and 185872 (works 122 and 126): what stands on a foundation's
  // ground is found when its first builder comes to start it, for every seat
  // (foundationStart.ts).
  const foundationStart = createFoundationStart({
    world,
    accessor,
    humanPlayerId: HUMAN_PLAYER_ID,
    isPlacementBlocked: placementOccupancy.isPlacementBlocked,
    describePlacementBlockers: placementOccupancy.describePlacementBlockers,
    getCellStatus: (x, y) => worldOccupancy.getCellStatus(x, y),
    // Who stands on the ground when the first builder starts it (work 126).
    clearing: createFootprintClearing({
      world,
      accessor,
      mapWidth: world.grid.width,
      mapHeight: world.grid.height,
      getCellStatus: (x, y) => worldOccupancy.getCellStatus(x, y),
      isCellPassableForUnit: (unitId, x, y) => isCellPassableForUnit(unitId, x, y),
      isCellPassableForWildlife,
      relocate: (entityId, cell) => {
        transformOps.setPositionAndSyncOccupancy(entityId, cell);
        transformOps.syncUnitTransformToPosition(entityId, cell);
      },
    }),
    syncBuildingClaim: (buildingId) => transformOps.syncOccupancyForEntity(buildingId),
    isCellSeen: (owner, x, y) => isCellSeen(visibility, readSightOwners(accessor, owner), x, y),
    isEntityDrawn: (viewer, entityId) => playerKnowledge.isEntityDrawnFor(viewer, entityId),
    enqueueRejection,
  });

  const { findScenarioSpawnPosition, findBuildingSpawnPosition } = createSpawnFinders({
    legacyReplay: deps.legacyReplay,
    shipAt: deps.legacyReplay ? undefined : (x, y) => worldOccupancy.getCellStatus(x, y).crowdedBy.length > 0,
    workExits: gatherDangerFor && createWorkExits({
      world, accessor, isHarvestableResource, isCellPassableForUnit, enemyStaticDefences, gatherDangerFor,
      isVisible: (owner, id) => playerKnowledge.isEntityDrawnFor(owner, id),
    }),
    uniquePositions,
    getApproachCellsForFootprint,
    getNearestMoveCandidates,
    isCellPassableForSpawn,
    isCellPassableForSpawnInDomain,
    buildingFootprint,
  });
  const { clearGathererOrder } = createGathererOrderOps({ world, state, accessor });

  return {
    visibilityCell,
    visibilityFingerprints,
    trebuchetStateOps,
    getOrCreateMemoryMap,
    noteMemoryChanged,
    getFogMemoryEntities,
    getHumanFogMemorySize,
    getDebugSnapshot,
    setAiSitePlacementStats,
    matchEndOps,
    getHumanWonderCountdownTicks,
    getHumanRelicCountdownTicks,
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
    isCellBlockedByResource,
    isCellPassableForUnit,
    isCellPassableForWildlife,
    isHarvestableResource,
    isPlacementBlocked,
    describePlacementBlockers,
    findOpenPlacementAnchors,
    foundationStart,
    isGarrisonedUnit,
    getActionOptions,
    movementPlanOps: { ...movementPlanOps, nearestSiteBuilder },
    getApproachCellsForFootprint,
    findScenarioSpawnPosition,
    findBuildingSpawnPosition,
    clearGathererOrder,
  };
}
