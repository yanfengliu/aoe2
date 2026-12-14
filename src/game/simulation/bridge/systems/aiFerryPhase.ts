// The AI's amphibious line (spec §5.4 Islands, v0.3.95): when the attack
// group is mustered but a sea separates it from the target's Town Center,
// ferry the army across. Land attacks share the same cached island check.
//
// The ferry uses recorded commands. Soldiers board by targeting the
// transport. The ship sails to a water cell in its own sea and targets
// the adjacent beach to unload once inside unloadTransport's range.

import type { Position } from 'civ-engine';
import type { TerrainComponent, UnitComponent } from '../../types';
import { attackGroupSize } from '../../ai';
import { transportCapacity } from '../../transportShip';
import { isWaterUnit } from '../../unitDomain';
import {
  constructionStatesCodec,
  garrisonedByBuildingCodec,
  populationCodec,
  researchedTechnologiesCodec,
} from '../bridgeStateSerialize';
import { EMPTY_TECH_SET } from '../../economyTechEffects';
import { canAfford } from '../../prototypeEconomyRules';
import { ownerConstructionCost, ownerTrainingCost } from '../ownerCosts';
import { ownerHardPopCap } from '../ownerPopCap';
import { reachableGroundFrom } from '../aiWalkableGround';
import { openFootprintBorder } from '../placementSearch';
import { buildingFootprint, manhattanDistance, type GameWorld } from '../pureHelpers';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

interface Landing {
  beach: Position;
  approach: Position;
}

interface FerryRoutes {
  islandAt(position: Position): number;
  nearestLanding(
    ship: Position,
    island: number,
    canReach: (x: number, y: number) => boolean,
  ): Landing | null;
}

/** Water never changes during a match. Label continents and seas once, on
 *  the first mustered attack, for all owners in this world. These labels
 *  decide whether a sea separates two points. The caller supplies current
 *  walking routes for the few decisions that actually move a ship. */
export function createFerryRoutes(world: GameWorld): FerryRoutes {
  const { width, height } = world.grid;
  const shores = new Map<number, Set<number>>();
  let regions: Int32Array | undefined;

  function indexTerrain(): Int32Array {
    const size = width * height;
    const water = new Uint8Array(size);
    for (const tile of world.query('terrain', 'position')) {
      if (world.getComponent<TerrainComponent>(tile, 'terrain')?.kind !== 'water') continue;
      const p = world.getComponent<Position>(tile, 'position')!;
      water[p.y * width + p.x] = 1;
    }
    // Positive labels are land, negative labels are water. Each sea
    // collects only the dry cells its ships can sail alongside.
    const labels = new Int32Array(size);
    const queue = new Int32Array(size);
    for (let start = 0; start < size; start++) {
      if (labels[start] !== 0) continue;
      const region = water[start] ? -(start + 1) : start + 1;
      const shore = region < 0 ? new Set<number>() : undefined;
      if (shore) shores.set(region, shore);
      labels[start] = region;
      queue[0] = start;
      let tail = 1;
      for (let head = 0; head < tail; head++) {
        const index = queue[head];
        const x = index % width;
        if (x > 0) visit(index - 1);
        if (x + 1 < width) visit(index + 1);
        if (index >= width) visit(index - width);
        if (index + width < size) visit(index + width);
      }

      function visit(neighbor: number): void {
        if (water[neighbor] !== water[start]) {
          shore?.add(neighbor);
        } else if (labels[neighbor] === 0) {
          labels[neighbor] = region;
          queue[tail++] = neighbor;
        }
      }
    }
    return labels;
  }

  function regionAt({ x, y }: Position): number {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    regions ??= indexTerrain();
    return regions[y * width + x];
  }

  return {
    islandAt: (position) => Math.max(0, regionAt(position)),
    nearestLanding(ship, island, canReach) {
      const sea = regionAt(ship);
      const shore = shores.get(sea);
      if (!shore || !regions || island <= 0) return null;
      let best = -1;
      let distance = Number.POSITIVE_INFINITY;
      for (const index of shore) {
        if (regions[index] !== island) continue;
        const x = index % width;
        const y = Math.floor(index / width);
        const d = Math.abs(ship.x - x) + Math.abs(ship.y - y);
        if (d > distance || (d === distance && index >= best) || !canReach(x, y)) continue;
        best = index;
        distance = d;
      }
      if (best < 0) return null;
      const beach = { x: best % width, y: Math.floor(best / width) };
      // Only navigate to water in this sea. A non-walkable neighbor
      // could also be a tree, or water in a separate lake.
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
        const approach = { x: beach.x + dx, y: beach.y + dy };
        if (regionAt(approach) === sea) return { beach, approach };
      }
      return null;
    },
  };
}

/** While a crossing is under way the ordinary march can still direct
 *  troops who have landed. Later purchases share the wood left over
 *  after this decision's orders and the price of the next ship. */
interface FerryPlan {
  reservedWood: number;
  houseFirst?: boolean;
  landed: ReadonlySet<number>;
}

export function runFerryPhase(deps: AiPhaseDeps, ctx: AiOwnerContext, routes: FerryRoutes): FerryPlan | null {
  const {
    accessor,
    isCellPassableForUnit,
    findOwnedMilitaryUnits,
    findOwnedBuilding,
    pushUnitContextIntention,
    findBuildPlacementNear,
    countQueuedUnits,
  } = deps;
  const { activeWorld, owner, currentAge, stockpile, targetTownCenterPosition, unitCommands, purchases } = ctx;

  if (!targetTownCenterPosition || !stockpile) return null;

  // The transport comes first: its HOLD counts toward the army, because
  // findOwnedMilitaryUnits only sees positioned units and a fully boarded
  // army would otherwise read as zero and strand itself mid-ferry.
  let transportId: number | null = null;
  let transportPosition: Position | null = null;
  for (const id of activeWorld.query('unit', 'position')) {
    const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
    if (!unit || unit.owner !== owner || unit.unitType !== 'transport-ship') continue;
    transportId = id;
    transportPosition = activeWorld.getComponent<Position>(id, 'position') ?? null;
    break;
  }
  const aboard = transportId === null ? [] : accessor.get(garrisonedByBuildingCodec).get(transportId) ?? [];

  const ashore: Array<{ id: number; position: Position }> = [];
  for (const { id } of findOwnedMilitaryUnits(owner)) {
    const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
    if (!unit || isWaterUnit(unit.unitType)) continue;
    const position = activeWorld.getComponent<Position>(id, 'position');
    if (position) ashore.push({ id, position });
  }

  // A crossing already in progress must finish even if losses or an
  // age-up take the force below the muster threshold mid-voyage.
  if (aboard.length === 0 && ashore.length < attackGroupSize(currentAge)) return null;
  const targetIsland = routes.islandAt(targetTownCenterPosition);
  if (targetIsland === 0) return null;
  const probe = ashore.find((soldier) => routes.islandAt(soldier.position) !== targetIsland);
  const walker = aboard[0] ?? probe?.id;
  if (walker === undefined) return null;

  const landed = new Set<number>();
  for (const soldier of ashore) {
    if (routes.islandAt(soldier.position) === targetIsland) landed.add(soldier.id);
  }
  const crossing = { reservedWood: 0, landed };
  if (transportId === null || !transportPosition) {
    // A Dark Age army can be ready before the Dock can train a Transport
    // Ship. Do not starve the Houses and prerequisites that unlock one.
    if (!deps.getTrainOptions(owner, 'dock').includes('transport-ship')) return crossing;
    const dockId = findOwnedBuilding(owner, 'dock');
    if (dockId !== null && countQueuedUnits(dockId, 'transport-ship') > 0) return crossing;
    const shipPrice = ownerTrainingCost(accessor, owner, 'transport-ship');
    const dockPrice = dockId === null ? ownerConstructionCost(accessor, owner, 'dock') : { wood: 0 };
    const reservedWood = (shipPrice.wood ?? 0) + (dockPrice.wood ?? 0);
    // A ship queued at the housing limit could consume the last House's
    // wood. Once a House is under way its cost has already been paid.
    const population = accessor.get(populationCodec).get(owner);
    if (ctx.populationBlocked && ctx.ownerTownCenterPosition && population
      && population.cap < ownerHardPopCap(accessor, owner) && !deps.isConstructingBuilding(owner, 'house')) {
      const houseWood = ownerConstructionCost(accessor, owner, 'house').wood ?? 0;
      return { landed, reservedWood: reservedWood + houseWood, houseFirst: true };
    }
    const funding = { reservedWood, landed };
    if (dockId !== null) {
      // Keep the ship's wood while the crew finishes the existing Dock.
      if (accessor.get(constructionStatesCodec).get(dockId)?.isComplete === false) return funding;
      if (canAfford(stockpile, shipPrice)) {
        purchases.buy({ kind: 'train', buildingId: dockId, unit: 'transport-ship', price: shipPrice });
      }
      return funding;
    }
    if (!canAfford(stockpile, dockPrice)) return funding;
    const first = ctx.findAvailableVillagerForBuild(owner);
    if (!probe || first === null) return crossing;
    // Search near the army but ask about the villager's reach. As for
    // other buildings, choose the shortest walk once the site is known.
    const anchor = findBuildPlacementNear(probe.position, 'dock', [first]);
    if (!anchor) return crossing;
    const site = { ...anchor, ...buildingFootprint('dock'), toBePlaced: true };
    const builderId = ctx.findAvailableVillagerForBuild(owner, site) ?? first;
    if (!purchases.buy({ kind: 'place', builderId, building: 'dock', anchor, price: dockPrice })) return funding;
    ctx.claimedVillagers.add(builderId);
    ctx.pendingBuildsByOwner.set(owner, (ctx.pendingBuildsByOwner.get(owner) ?? 0) + 1);
    return funding;
  }

  // A boarded soldier keeps its owner and land domain. The mover checks
  // structures, resources and gate rights, ignoring passing units. Start
  // beside the Town Center because its own footprint blocks movement.
  const canWalk = (x: number, y: number) => isCellPassableForUnit(walker, x, y, activeWorld);
  const { grid } = activeWorld;
  const approaches = openFootprintBorder(
    { ...targetTownCenterPosition, ...buildingFootprint('town-center') }, grid.width, grid.height, canWalk,
  );
  const toObjective = reachableGroundFrom(approaches, grid, canWalk);
  const destination = routes.nearestLanding(transportPosition, targetIsland, toObjective);
  if (!destination) return crossing;
  const shipId = transportId;
  const order = unitCommands.get(shipId);
  // After an unload the old shore can remain the move target. Suppress
  // only a repeated order to the same water cell.
  const sailTo = (approach: Position): void => {
    if (order?.type === 'move' && manhattanDistance(order.target, approach) === 0) return;
    deps.submitUnitMoveIntention(shipId, approach);
  };

  if (aboard.length === 0) {
    // A detachment can be enclosed inland despite sharing an island with
    // the rest of the army. Try each occupied clearing at most once.
    const stranded: Array<(x: number, y: number) => boolean> = [];
    for (const { id, position } of ashore) {
      if (landed.has(id) || unitCommands.has(id)) continue;
      if (stranded.some((inside) => inside(position.x, position.y))) continue;
      const toPickup = reachableGroundFrom(position, grid, canWalk);
      const pickup = routes.nearestLanding(transportPosition, routes.islandAt(position), toPickup);
      if (!pickup) {
        stranded.push(toPickup);
        continue;
      }
      if (manhattanDistance(transportPosition, pickup.beach) > 3) {
        sailTo(pickup.approach);
        return crossing;
      }

      // Fill one hold from the group that can walk to this pickup.
      let slots = transportCapacity(
        accessor.get(researchedTechnologiesCodec).get(owner) ?? EMPTY_TECH_SET,
      );
      for (const soldier of ashore) {
        if (slots <= 0) break;
        if (unitCommands.has(soldier.id) || !toPickup(soldier.position.x, soldier.position.y)) continue;
        pushUnitContextIntention(soldier.id, { ...transportPosition }, false);
        slots--;
      }
      break;
    }
    return crossing;
  }

  // A partial hold also sails, so a busy soldier cannot strand everybody
  // aboard. Only the click on the beach itself asks the ship to unload.
  if (manhattanDistance(transportPosition, destination.beach) <= 3) {
    pushUnitContextIntention(shipId, destination.beach, false);
  } else {
    sailTo(destination.approach);
  }
  return crossing;
}
