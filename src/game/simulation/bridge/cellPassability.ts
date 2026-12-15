// Cell passability + occupancy queries. Wraps `worldOccupancy` and the
// terrain tile grid so the rest of the bridge doesn't need to know which
// subsystem owns the answer. Pure read-only.

import type { OccupancyCellClaim, OccupancyCellStatus, Position } from 'civ-engine';
import { gateAdmits, isGateBuilding } from '../gates';
import type {
  ActionType,
  BuildingComponent,
  BuildingType,
  ResourceComponent,
  TerrainComponent,
  UnitComponent,
} from '../types';
import {
  buildingFootprint,
  type GameWorld,
} from './pureHelpers';
import {
  terrainPassableForDomain,
  unitDomain,
  type UnitDomain,
} from '../unitDomain';
import { buildingGarrisonCapacity } from '../prototypeBuildingRules';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  constructionStatesCodec,
  garrisonedByBuildingCodec,
  garrisonedUnitToBuildingCodec,
  wildlifeStatesCodec,
  playerCivilizationsCodec,
  playerTeamsCodec,
} from './bridgeStateSerialize';
import { createPlacementBlockReporter, type PlacementBlockReport } from './placementBlockReport';
import { createPlacementFootprint, type PlacementCellView } from './placementFootprint';
type CivWorld = GameWorld;

// agent-affordances A3: structured "why is this placement blocked" report.
// Lives in placementBlockReport.ts; re-exported so consumers keep one import.
export type { PlacementBlockReport } from './placementBlockReport';
export type { PlacementCellView } from './placementFootprint';

interface WorldOccupancyLike {
  structuralRevision?(): number;
  isCellBlockedByBuilding(x: number, y: number): boolean;
  isCellBlockedByResource(x: number, y: number, ignoredResourceId?: number | null): boolean;
  isCellPassableForSpawn(x: number, y: number): boolean;
  isCellPassableForWildlife(resourceId: number, x: number, y: number): boolean;
  isPlacementBlocked(
    x: number,
    y: number,
    width: number,
    height: number,
    standsAside?: (claim: OccupancyCellClaim) => boolean,
  ): boolean;
  getCellStatus(x: number, y: number, ignoredEntityId?: number | null): OccupancyCellStatus;
}

export interface CellPassabilityDeps {
  world: GameWorld;
  humanPlayerId: number;
  mapWidth: number;
  mapHeight: number;
  worldOccupancy: WorldOccupancyLike;
  tiles: number[][];
  // Phase 2D: all slots cellPassability needs (constructionStates,
  // garrisonedByBuilding, garrisonedUnitToBuilding, wildlifeStates) are
  // on the accessor now; the BridgeState dep is no longer needed.
  // Phase 2D: garrisonedByBuilding migrated to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
}

export interface CellPassability {
  buildingOccupiesCell(
    buildingId: number,
    x: number,
    y: number,
    activeWorld?: CivWorld,
  ): boolean;
  isTerrainPassableForUnit(x: number, y: number, activeWorld?: CivWorld): boolean;
  /** Terrain-only check honouring the unit's domain (M5 naval). Excludes
   *  occupancy, so callers that allow stacking can use it on its own. */
  isTerrainPassableForUnitId(
    unitId: number,
    x: number,
    y: number,
    activeWorld?: CivWorld,
  ): boolean;
  isCellBlockedByBuilding(x: number, y: number): boolean;
  isCellBlockedByResource(
    x: number,
    y: number,
    ignoredResourceId?: number | null,
  ): boolean;
  isCellPassableForSpawn(x: number, y: number): boolean;
  /** Spawn passability for a DOMAIN (M5 naval): a ship needs open water, a
   *  land unit needs the ordinary land answer. */
  isCellPassableForSpawnInDomain(x: number, y: number, domain: UnitDomain): boolean;
  /** A prospective land unit has an owner for gate access, but no entity yet. */
  isCellPassableForLandOwner(owner: number, x: number, y: number): boolean;
  isCellPassableForUnit(
    unitId: number,
    x: number,
    y: number,
    activeWorld?: CivWorld,
  ): boolean;
  isCellPassableForWildlife(resourceId: number, x: number, y: number): boolean;
  isHarvestableResource(resourceId: number, resource: ResourceComponent): boolean;
  /** The footprint rule (placementFootprint.ts): the true map, or a view of it. */
  isPlacementBlocked(
    x: number,
    y: number,
    w: number,
    h: number,
    t?: BuildingType,
    view?: PlacementCellView,
  ): boolean;
  // agent-affordances A3: name what blocks a footprint (null = open).
  describePlacementBlockers(
    x: number,
    y: number,
    width: number,
    height: number,
    view?: PlacementCellView,
  ): PlacementBlockReport | null;
  // agent-affordances C: deterministic outward ring scan for open
  // footprint anchors. Only anchors whose EVERY footprint cell passes
  // `isCellVisible` are returned, so fog hides nothing (callers curry
  // the owner into the probe). Used by the placement_blocked rejection
  // suggestion and the agent snapshot's placementHints.
  findOpenPlacementAnchors(
    centerX: number,
    centerY: number,
    width: number,
    height: number,
    opts: {
      max: number;
      maxRadius?: number;
      isCellVisible: (x: number, y: number) => boolean;
      /** A claim that does not refuse the asker (placementFootprint's view). */
      standsAside?: (claim: OccupancyCellClaim) => boolean;
    },
  ): Position[];
  isGarrisonedUnit(id: number): boolean;
  getActionOptions(
    owner: number,
    buildingType: BuildingType,
    buildingId: number,
  ): ActionType[];
}

export function createCellPassability(deps: CellPassabilityDeps): CellPassability {
  const {
    world,
    humanPlayerId,
    mapWidth,
    mapHeight,
    worldOccupancy,
    tiles,
    accessor,
  } = deps;

  function buildingOccupiesCell(
    buildingId: number,
    x: number,
    y: number,
    activeWorld: CivWorld = world,
  ): boolean {
    const position = activeWorld.getComponent<Position>(buildingId, 'position');
    const building = activeWorld.getComponent<BuildingComponent>(buildingId, 'building');
    if (!position || !building) return false;

    const construction = accessor.get(constructionStatesCodec).get(buildingId);
    const footprint = construction ?? {
      width: buildingFootprint(building.buildingType).width,
      height: buildingFootprint(building.buildingType).height,
    };

    return (
      x >= position.x
      && x < position.x + footprint.width
      && y >= position.y
      && y < position.y + footprint.height
    );
  }

  function terrainKindAt(
    x: number,
    y: number,
    activeWorld: CivWorld,
  ): TerrainComponent['kind'] | null {
    if (x < 0 || x >= mapWidth || y < 0 || y >= mapHeight) return null;
    const tile = tiles[y]?.[x];
    const terrain = tile === undefined
      ? null
      : activeWorld.getComponent<TerrainComponent>(tile, 'terrain');
    return terrain ? terrain.kind : null;
  }

  function isTerrainPassableForUnit(
    x: number,
    y: number,
    activeWorld: CivWorld = world,
  ): boolean {
    const kind = terrainKindAt(x, y, activeWorld);
    return kind ? terrainPassableForDomain(kind, 'land') : false;
  }

  /** Terrain check for a specific unit, honouring its domain (M5 naval). */
  function isTerrainPassableForUnitId(
    unitId: number,
    x: number,
    y: number,
    activeWorld: CivWorld = world,
  ): boolean {
    const kind = terrainKindAt(x, y, activeWorld);
    if (!kind) return false;
    const unit = activeWorld.getComponent<UnitComponent>(unitId, 'unit');
    const domain = unit ? unitDomain(unit.unitType) : 'land';
    return terrainPassableForDomain(kind, domain);
  }

  function isCellPassableForSpawnInDomain(
    x: number,
    y: number,
    domain: UnitDomain,
  ): boolean {
    const kind = terrainKindAt(x, y, world);
    if (!kind || !terrainPassableForDomain(kind, domain)) return false;
    // A Fish Trap is a building ON water, so water is not auto-spawnable.
    if (domain === 'water') return !worldOccupancy.isCellBlockedByBuilding(x, y);
    return isCellPassableForSpawn(x, y);
  }

  function isCellBlockedByBuilding(x: number, y: number): boolean {
    return worldOccupancy.isCellBlockedByBuilding(x, y);
  }

  function isCellBlockedByResource(
    x: number,
    y: number,
    ignoredResourceId: number | null = null,
  ): boolean {
    return worldOccupancy.isCellBlockedByResource(x, y, ignoredResourceId);
  }

  function isCellPassableForSpawn(x: number, y: number): boolean {
    return worldOccupancy.isCellPassableForSpawn(x, y);
  }

  function isCellPassableForUnit(
    unitId: number,
    x: number,
    y: number,
    activeWorld: CivWorld = world,
  ): boolean {
    const unit = activeWorld.getComponent<UnitComponent>(unitId, 'unit');
    return canEnter(unit ? unitDomain(unit.unitType) : 'land', unit?.owner ?? null, x, y, activeWorld);
  }

  function canEnter(domain: UnitDomain, owner: number | null, x: number, y: number, activeWorld: CivWorld): boolean {
    // A ship and a villager disagree about every cell on the map, so the
    // occupancy answer (buildings, resources, bounds) is shared but the
    // TERRAIN answer is per-domain.
    const kind = terrainKindAt(x, y, activeWorld);
    if (!kind) return false;
    if (!terrainPassableForDomain(kind, domain)) return false;
    if (domain === 'water') {
      // Open water is clear (the spawn check rejects it merely for being
      // water), but a Fish Trap is a BUILDING on water — ships route around.
      return !worldOccupancy.isCellBlockedByBuilding(x, y);
    }
    if (isCellPassableForSpawn(x, y)) return true;
    // The cell is blocked — but a gate is a wall with a door, and the door is
    // open to the player who built it. Everything else stays blocked, including
    // the gate's own wall segments and an unfinished gate.
    return admitsThroughGate(owner, x, y, activeWorld);
  }

  // A path search may hit the same tree or wall from hundreds of directions.
  // Remember only the absence of a gate until a claim changes. A real gate
  // always checks completion, owner and allies, including in overflow claims.
  const nonGate = new Uint8Array(mapWidth * mapHeight);
  let nonGateRevision: number | undefined;
  function admitsThroughGate(
    owner: number | null,
    x: number,
    y: number,
    activeWorld: CivWorld,
  ): boolean {
    if (owner === null) return false;
    const revision = activeWorld === world ? worldOccupancy.structuralRevision?.() : undefined;
    const index = y * mapWidth + x;
    if (revision !== undefined) {
      if (revision !== nonGateRevision) {
        nonGate.fill(0);
        nonGateRevision = revision;
      }
      if (nonGate[index]) return false;
    }
    let sawGate = false;
    for (const claim of worldOccupancy.getCellStatus(x, y).blockedBy) {
      if (claim.entity === null) continue;
      const building = activeWorld.getComponent<BuildingComponent>(claim.entity, 'building');
      if (!building || !isGateBuilding(building.buildingType)) continue;
      sawGate = true;
      // v0.3.161: completion is the FIELD (a built gate keeps its entry).
      const isComplete = accessor.get(constructionStatesCodec).get(claim.entity)?.isComplete ?? true;
      if (gateAdmits(building.buildingType, building.owner, isComplete, owner, accessor.get(playerTeamsCodec))) return true;
    }
    if (!sawGate && revision !== undefined) nonGate[index] = 1;
    return false;
  }

  function isCellPassableForWildlife(
    resourceId: number,
    x: number,
    y: number,
  ): boolean {
    return worldOccupancy.isCellPassableForWildlife(resourceId, x, y);
  }

  function isHarvestableResource(
    resourceId: number,
    resource: ResourceComponent,
  ): boolean {
    if (resource.amount <= 0) return false;
    if (resource.resourceType === 'relic') return false;

    const wildlife = accessor.get(wildlifeStatesCodec).get(resourceId);
    if (!wildlife) return true;

    return !wildlife.isAlive && resource.resourceType !== 'wolf';
  }

  // The footprint rule lives in placementFootprint.ts with its views; this is
  // the one instance, over this world's occupancy and terrain.
  const footprint = createPlacementFootprint({
    mapWidth,
    mapHeight,
    getCellStatus: (x, y, ignoredEntityId) => worldOccupancy.getCellStatus(x, y, ignoredEntityId),
    terrainKindAt: (x, y) => terrainKindAt(x, y, world),
    isFootprintOccupied: (x, y, width, height) => worldOccupancy.isPlacementBlocked(x, y, width, height),
  });

  function isPlacementBlocked(
    x: number,
    y: number,
    width: number,
    height: number,
    buildingType?: BuildingType,
    view?: PlacementCellView,
  ): boolean {
    return footprint.isFootprintBlocked(x, y, width, height, buildingType, view);
  }

  const { describePlacementBlockers } = createPlacementBlockReporter({
    world,
    tiles,
    mapWidth,
    mapHeight,
    getCellStatus: (x, y, ignoredEntityId) => worldOccupancy.getCellStatus(x, y, ignoredEntityId),
  });

  function findOpenPlacementAnchors(
    centerX: number,
    centerY: number,
    width: number,
    height: number,
    opts: {
      max: number;
      maxRadius?: number;
      isCellVisible: (x: number, y: number) => boolean;
      standsAside?: (claim: OccupancyCellClaim) => boolean;
    },
  ): Position[] {
    const out: Position[] = [];
    const maxRadius = opts.maxRadius ?? 12;
    const consider = (x: number, y: number): void => {
      if (out.length >= opts.max) return;
      if (x < 0 || y < 0 || x + width > mapWidth || y + height > mapHeight) return;
      for (let cellY = y; cellY < y + height; cellY += 1) {
        for (let cellX = x; cellX < x + width; cellX += 1) {
          if (!opts.isCellVisible(cellX, cellY)) return;
        }
      }
      if (worldOccupancy.isPlacementBlocked(x, y, width, height, opts.standsAside)) return;
      out.push({ x, y });
    };
    // Chebyshev rings outward from the center, row-major within each
    // ring — pure function of (occupancy, visibility, center), so runs
    // are deterministic and replay-stable.
    for (let radius = 0; radius <= maxRadius && out.length < opts.max; radius += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          consider(centerX + dx, centerY + dy);
        }
      }
    }
    return out;
  }

  function isGarrisonedUnit(id: number): boolean {
    return accessor.get(garrisonedUnitToBuildingCodec).has(id);
  }

  function getActionOptions(
    owner: number,
    buildingType: BuildingType,
    buildingId: number,
  ): ActionType[] {
    const options: ActionType[] = [];
    if (
      owner === humanPlayerId
      && buildingGarrisonCapacity(buildingType, accessor.get(playerCivilizationsCodec).get(owner)) > 0
      && (accessor.get(garrisonedByBuildingCodec).get(buildingId)?.length ?? 0) > 0
    ) {
      options.push('ungarrison');
    }
    // The town bell (v0.3.115): the Town Center carries the alarm. Back to
    // Work appears once anyone is sheltering anywhere of the owner's.
    if (owner === humanPlayerId && buildingType === 'town-center') {
      options.push('ring-town-bell');
      let anySheltered = false;
      for (const ids of accessor.get(garrisonedByBuildingCodec).values()) {
        if (ids.length > 0) { anySheltered = true; break; }
      }
      if (anySheltered) options.push('back-to-work');
    }
    return options;
  }

  return {
    buildingOccupiesCell,
    isTerrainPassableForUnit,
    isTerrainPassableForUnitId,
    isCellBlockedByBuilding,
    isCellBlockedByResource,
    isCellPassableForSpawn,
    isCellPassableForSpawnInDomain,
    isCellPassableForLandOwner: (owner, x, y) => canEnter('land', owner, x, y, world),
    isCellPassableForUnit,
    isCellPassableForWildlife,
    isHarvestableResource,
    isPlacementBlocked,
    describePlacementBlockers,
    findOpenPlacementAnchors,
    isGarrisonedUnit,
    getActionOptions,
  };
}
