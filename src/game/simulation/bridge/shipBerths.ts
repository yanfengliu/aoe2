// A ship can share a passage with another ship. When launching or
// stopping, spread the hulls across free water instead of stacking them
// on the one edge of the Dock or sending them to a slot on land.
import type { Position } from 'civ-engine';
import type { WorldOccupancy } from '../worldOccupancy';
import type { UnitComponent } from '../types';
import { isWaterUnit } from '../unitDomain';
import { CARDINAL_NEIGHBOR_OFFSETS } from './bridgeConstants';
import type { UnitCommand } from './sharedTypes';
import type { GameWorld } from './pureHelpers';

type Open = (x: number, y: number) => boolean;
type Grid = Pick<WorldOccupancy, 'getCellStatus'>;

// Every returned cell connects to an origin via water within the radius.
// A second lake on the other side of a beach is never a legal fallback.
function* connected(origins: readonly Position[], water: Open, radius: number) {
  const seen = new Set<string>();
  let ring = origins.filter(({ x, y }) => water(x, y));
  for (const p of ring) seen.add(p.x + ',' + p.y);
  for (let i = 0; i <= radius && ring.length; ++i) {
    yield* ring;
    const next: Position[] = [];
    for (const p of ring) {
      for (const step of CARDINAL_NEIGHBOR_OFFSETS) {
        const x = p.x + step.x, y = p.y + step.y;
        const key = x + ',' + y;
        if (seen.has(key)) continue;
        seen.add(key);
        if (water(x, y)) next.push({ x, y });
      }
    }
    ring = next;
  }
}

export function launchShip(
  exits: Position[], water: Open, occupied: Open, safe: (cells: Position[]) => Position | null,
): Position | null {
  for (const cell of connected(exits, water, 2)) {
    if (!occupied(cell.x, cell.y) && safe([cell])) return cell;
  }
  return null;
}

export function shipArrival(
  world: GameWorld, grid: Grid, water: Open, id: number, at: Position, orders: ReadonlyMap<number, UnitCommand>,
): Position | null {
  const others = grid.getCellStatus(at.x, at.y, id).crowdedBy;
  // An anchored ship keeps its place. Resolve simultaneous arrivals in
  // entity order and let the normal move command finish the short trip.
  if (!others.some(({ entity }) => {
    if (entity == null) return false;
    const order = orders.get(entity);
    if (order?.type !== 'move' || !order.target) return true;
    // A ship passing through the line is on its way to a different slot.
    return entity < id && order.target.x === at.x && order.target.y === at.y;
  })) return null;
  // Another arrival this tick may already be sailing to a berth that
  // is still empty. Reserve those orders to avoid a convoy of redirects.
  const reserved = new Set<string>();
  const owner = world.getComponent<UnitComponent>(id, 'unit')?.owner;
  for (const [other, order] of orders) {
    if (order.type !== 'move' || !order.target) continue;
    const ship = world.getComponent<UnitComponent>(other, 'unit');
    if (ship && ship.owner === owner && isWaterUnit(ship.unitType)) reserved.add(order.target.x + ',' + order.target.y);
  }
  for (const p of connected([at], water, 16)) {
    if (reserved.has(p.x + ',' + p.y)) continue;
    if (!grid.getCellStatus(p.x, p.y).crowdedBy.length) return p;
  }
  return null;
}

export function shipGroupTargets(
  world: GameWorld, grid: Grid, waterFor: (id: number, x: number, y: number) => boolean,
  ids: readonly number[], at: Position, preferred?: readonly Position[] | null,
): Position[] | null {
  if (!ids.length || !ids.every(id => {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    return unit && isWaterUnit(unit.unitType);
  })) return null;
  const group = new Set(ids);
  const water = (x: number, y: number) => waterFor(ids[0]!, x, y);
  // Retain the line, box or wings wherever their slots connect to
  // the destination. Fill gaps at banks and Fish Traps in ring order.
  const slots = new Map<string, number>();
  preferred?.forEach((p, i) => {
    if (i < ids.length && water(p.x, p.y)) slots.set(p.x + ',' + p.y, i);
  });
  const assigned: (Position | undefined)[] = [];
  const spare: Position[] = [];
  let missing = ids.length;
  for (const p of connected([at], water, 16)) {
    const key = p.x + ',' + p.y;
    const slot = slots.get(key);
    slots.delete(key);
    if (!grid.getCellStatus(p.x, p.y).crowdedBy.some(c => c.entity != null && !group.has(c.entity))) {
      if (slot !== undefined) {
        assigned[slot] = p;
        missing--;
      } else if (spare.length < missing) spare.push(p);
    }
    if (!slots.size && spare.length >= missing) break;
  }
  // A click on dry land still aims at the nearest reachable shore.
  let next = 0;
  return ids.map((_, i) => assigned[i] ?? spare[next++] ?? at);
}
