// A House beside a tree turned the home woodcutters' route into a
// one-cell passage. The connectivity guard quite correctly kept it:
// units could still get through, but the two queues met at the door.
// Prefer leaving a passing place when current workers show both trips.
import type { Position } from 'civ-engine';

import type { GathererComponent, UnitComponent } from '../types';
import { buildingFootprint, type GameWorld } from './pureHelpers';

export type Hauler = Position & { task: 'to-resource' | 'to-dropoff' };

/** Only the builder's own villagers supply evidence of a busy path. */
export function haulersForBuilder(world: GameWorld, builderId: number): Hauler[] {
  const owner = world.getComponent<UnitComponent>(builderId, 'unit')?.owner;
  if (owner === undefined) return [];
  const workers: Hauler[] = [];
  for (const id of world.query('gatherer')) {
    const task = world.getComponent<GathererComponent>(id, 'gatherer')?.task;
    if (task !== 'to-resource' && task !== 'to-dropoff') continue;
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (unit?.owner !== owner || unit.unitType !== 'villager') continue;
    const position = world.getComponent<Position>(id, 'position');
    if (position) workers.push({ ...position, task });
  }
  return workers;
}

const cell = (x: number, y: number) => `${x},${y}`;
const OUTBOUND = 1;
const RETURNING = 2;

/** Three occupied cells in a line with both kinds of trip. If one
 *  side of the middle cell is blocked, leave its other side open. */
export function houseSitePreference(
  workers: readonly Hauler[],
  canWalk: (x: number, y: number) => boolean,
): ((anchor: Position) => boolean) | undefined {
  if (workers.length < 3) return;
  const traffic = new Map<string, number>();
  for (const { x, y, task } of workers) {
    const key = cell(x, y);
    const leg = task === 'to-resource' ? OUTBOUND : RETURNING;
    traffic.set(key, (traffic.get(key) ?? 0) | leg);
  }

  const keepOpen = new Set<string>();
  function checkAxis(x: number, y: number, dx: number, dy: number): void {
    const a = traffic.get(cell(x - dx, y - dy));
    const b = traffic.get(cell(x + dx, y + dy));
    if (!a || !b || (a | b | traffic.get(cell(x, y))!) !== (OUTBOUND | RETURNING)) return;
    if (!canWalk(x, y) || !canWalk(x - dx, y - dy) || !canWalk(x + dx, y + dy)) return;
    const left = canWalk(x - dy, y + dx);
    const right = canWalk(x + dy, y - dx);
    if (left && !right) keepOpen.add(cell(x - dy, y + dx));
    if (right && !left) keepOpen.add(cell(x + dy, y - dx));
  }
  for (const { x, y } of workers) {
    checkAxis(x, y, 1, 0);
    checkAxis(x, y, 0, 1);
  }
  if (!keepOpen.size) return;
  const { width, height } = buildingFootprint('house');
  return (anchor) => {
    for (let y = anchor.y; y < anchor.y + height; y++) {
      for (let x = anchor.x; x < anchor.x + width; x++) {
        if (keepOpen.has(cell(x, y))) return false;
      }
    }
    return true;
  };
}
