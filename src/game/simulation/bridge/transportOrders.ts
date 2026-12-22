// Transport orders remember the actual vessel while each passenger and
// the ship move in their own terrain. Only the contact step changes cargo.
import type { Position } from 'civ-engine';
import { EMPTY_TECH_SET } from '../economyTechEffects';
import { canBoardTransport, transportCapacity } from '../transportShip';
import { reachableGroundFrom } from './aiWalkableGround';
import { garrisonedByBuildingCodec, monkTasksCodec, researchedTechnologiesCodec, unitCommandsCodec } from './bridgeStateSerialize';
import type { GarrisonOps } from './garrisonOps';
import { endPatrol } from './patrolCommandOps';
import { currentEntityId, manhattanDistance, type GameWorld } from './pureHelpers';
import type { UnitCommand } from './sharedTypes';
import type { PlayerCommandsSystemDeps } from './systems/playerCommandsSystem';
import type { TrainingMarketOpsDeps } from './trainingMarketOps';
import { createFerryRoutes } from './transportRoutes';
import { createTrebuchetStateOps } from './trebuchetState';

type Movement = Pick<PlayerCommandsSystemDeps, 'findUnitRangePlan' | 'isUnitAtTarget' | 'moveUnitOneSubgridStep'>;
export type TransportStep = (id: number, command: UnitCommand, position: Position, movement: Movement) => boolean;

export function boarding(command: UnitCommand, ship: number): boolean {
  return command.type === 'garrison' && command.targetEntityRef?.id === ship;
}

// A ship selected along with its passengers must not be ordered to
// sail over its own pickup. Reserve the selected transports as hosts.
export function boardingParty(world: GameWorld, ids: number[], target: Position, entity?: number): number[] {
  if (ids.length < 2) return ids;
  const ship = (id: number) => world.getComponent(id, 'unit')?.unitType === 'transport-ship';
  const host = entity === undefined
    ? ids.find(id => {
      if (!ship(id)) return false;
      const at = world.getComponent(id, 'position');
      return at && manhattanDistance(at, target) === 0;
    })
    : ids.includes(entity) && ship(entity) ? entity : undefined;
  if (host === undefined || !ids.some(id => {
    const unit = world.getComponent(id, 'unit');
    return unit && canBoardTransport(unit.unitType);
  })) return ids;
  return ids.filter(id => !ship(id));
}

const directions = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

// Search out from the actual beach on foot. An unconstrained spiral
// can put the last people across a wall or on a different island.
export function freeBeachCell(
  world: GameWorld, origin: Position, canWalk: (x: number, y: number) => boolean,
  free: (x: number, y: number) => boolean,
): Position | null {
  const { width, height } = world.grid;
  const seen = new Set<number>();
  const todo = [{ ...origin, depth: 0 }];
  for (const { x, y, depth } of todo) {
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const index = y * width + x;
    if (seen.has(index)) continue;
    seen.add(index);
    if (!canWalk(x, y)) continue;
    if (free(x, y)) return { x, y };
    if (depth >= 4) continue;
    for (const [dx, dy] of directions) todo.push({ x: x + dx, y: y + dy, depth: depth + 1 });
  }
  return null;
}

export function createTransportOrders(deps: TrainingMarketOpsDeps, hold: GarrisonOps) {
  const { world, accessor, isCellPassableForUnit: passable, setUnitCommand, clearUnitCommand } = deps;
  const { isTrebuchetStationary } = createTrebuchetStateOps(accessor);
  let topology: ReturnType<typeof createFerryRoutes> | undefined;
  const routes = () => topology ??= createFerryRoutes(world);
  const positionOf = (id: number) => world.getComponent(id, 'position');
  const unitOf = (id: number) => world.getComponent(id, 'unit');
  const cargo = (id: number) => accessor.get(garrisonedByBuildingCodec).get(id) ?? [];
  // A group right-click issues one order per unit. Reuse the two
  // connected regions while their owner, tick and obstacles agree.
  type Reach = ReturnType<typeof reachableGroundFrom>;
  const regions = new Map<boolean, { owner: number; revision: number; tick: number; inside: Reach }>();
  function reachable(id: number, from: Position) {
    const unit = unitOf(id)!;
    const water = unit.unitType === 'transport-ship';
    const revision = deps.structuralRevision?.();
    const last = regions.get(water);
    if (last && last.tick === world.tick && last.owner === unit.owner && last.revision === revision
      && last.inside(from.x, from.y)) return last.inside;
    const inside = reachableGroundFrom(from, world.grid, (x, y) => passable(id, x, y));
    if (revision !== undefined) regions.set(water, { owner: unit.owner, revision, tick: world.tick, inside });
    return inside;
  }

  function reservations(ship: number, except?: number) {
    let count = 0;
    for (const [id, command] of accessor.get(unitCommandsCodec)) {
      if (id !== except && boarding(command, ship) && world.isCurrent(command.targetEntityRef!)) count++;
    }
    return count;
  }

  function boardTransport(id: number, requested: number, onlyThis = false): boolean {
    if (deps.legacyReplay) return hold.boardTransport(id, requested);
    const unit = unitOf(id);
    const start = positionOf(id);
    const here = positionOf(requested);
    if (!unit || !start || !here || !canBoardTransport(unit.unitType) || deps.isGarrisonedUnit(id)) return false;
    const friendly = (host: number) => {
      const target = unitOf(host);
      return target?.unitType === 'transport-ship' && target.owner === unit.owner;
    };
    if (!friendly(requested)) return false;
    const capacity = transportCapacity(accessor.get(researchedTechnologiesCodec).get(unit.owner) ?? EMPTY_TECH_SET);
    const room = (ship: number) => cargo(ship).length + reservations(ship, id) < capacity;
    if (room(requested)) return tryPickup(id, start, requested);
    if (onlyThis) return false;
    const distance = (key: number) => manhattanDistance(here, positionOf(key)!);
    const alternatives = [...world.query('position', 'unit')].filter(key =>
      key !== requested && friendly(key) && distance(key) <= 4 && room(key),
    ).sort((a, b) => distance(a) - distance(b) || a - b);
    return alternatives.some(other => tryPickup(id, start, other));
  }

  function tryPickup(id: number, start: Position, ship: number) {
    const at = positionOf(ship)!;
    const ref = world.getEntityRef(ship);
    if (!ref) return false;
    const shipOrder = accessor.get(unitCommandsCodec).get(ship);
    const pickup = shipOrder?.pickup ? shipOrder.target : at;
    let target = pickup;
    if (manhattanDistance(at, pickup) || manhattanDistance(at, start) !== 1) {
      const sea = reachable(ship, at);
      const meet = routes().nearestLanding(at, routes().islandAt(start), reachable(id, start), pickup, sea);
      if (!meet) return false;
      // Prefer the old side of a corner only if it is still reachable.
      if (manhattanDistance(meet.beach, pickup) !== 1 || !sea(pickup.x, pickup.y)) target = meet.approach;
      if (shipOrder?.pickup && manhattanDistance(pickup, target) && reservations(ship, id)) return false;
    }
    endPatrol(accessor, id);
    endPatrol(accessor, ship);
    if (accessor.get(monkTasksCodec).delete(id)) accessor.markDirty(monkTasksCodec);
    deps.clearGathererOrder(id);
    clearUnitCommand(id);
    if (!isTrebuchetStationary(id) && manhattanDistance(at, target) === 0 && manhattanDistance(at, start) === 1) {
      if (!shipOrder?.pickup) clearUnitCommand(ship);
      return hold.boardTransport(id, ship);
    }
    // The ship has a pickup even when it is already moored. A queued
    // departure must wait, and Stop on the ship must release the walkers.
    if (!shipOrder?.pickup || manhattanDistance(shipOrder.target, target)) {
      setUnitCommand(ship, { type: 'move', target: { ...target }, pickup: true });
    }
    setUnitCommand(id, { type: 'garrison', target: { ...target }, targetEntityKind: 'unit', targetEntityRef: ref });
    return true;
  }

  function unloadTransport(ship: number, near: Position): boolean {
    if (deps.legacyReplay) return hold.unloadTransport(ship, near);
    const at = positionOf(ship);
    const first = cargo(ship)[0];
    if (!at || first === undefined || unitOf(ship)?.unitType !== 'transport-ship') return false;
    const site = routes().nearestLanding(at, routes().islandAt(near), (x, y) => passable(first, x, y), near, reachable(ship, at));
    if (!site || manhattanDistance(site.beach, near) > 3) return false;
    endPatrol(accessor, ship);
    clearUnitCommand(ship);
    if (manhattanDistance(at, site.beach) === 1) return hold.unloadTransport(ship, site.beach);
    setUnitCommand(ship, { type: 'move', target: site.approach, unloadAt: site.beach });
    return true;
  }

  // A pickup ends on contact, never at an unrelated closest cell.
  const stepTransport: TransportStep = (id, command, position, movement) => {
    if (command.type === 'move') {
      if (command.pickup) {
        if (reservations(id)) return movement.isUnitAtTarget(id, command.target, world);
        clearUnitCommand(id);
        return true;
      }
      if (!command.unloadAt || !movement.isUnitAtTarget(id, command.target, world)) return false;
      clearUnitCommand(id);
      hold.unloadTransport(id, command.unloadAt);
      return true;
    }
    if (command.type !== 'garrison' || command.targetEntityKind !== 'unit') return false;
    const ship = currentEntityId(world, command.targetEntityRef);
    const host = ship !== null ? unitOf(ship) : null;
    const at = ship !== null ? positionOf(ship) : null;
    if (!at || ship === null || host?.unitType !== 'transport-ship' || host.owner !== unitOf(id)?.owner) {
      clearUnitCommand(id);
      return true;
    }
    const arrived = manhattanDistance(at, command.target) === 0;
    const order = accessor.get(unitCommandsCodec).get(ship);
    if (!order?.pickup || manhattanDistance(order.target, command.target)) {
      clearUnitCommand(id);
      return true;
    }
    if (arrived && manhattanDistance(position, at) === 1) {
      if (!hold.boardTransport(id, ship)) clearUnitCommand(id);
      return true;
    }
    const plan = movement.findUnitRangePlan(id, command.target, 1, world);
    if (!plan || manhattanDistance(command.target, plan.destination) !== 1) clearUnitCommand(id);
    else if (!movement.isUnitAtTarget(id, plan.destination, world)) {
      movement.moveUnitOneSubgridStep(id, plan.nextStep, world);
    }
    return true;
  };
  return { boardTransport, unloadTransport, stepTransport };
}
