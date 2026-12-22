import type { Position } from 'civ-engine';
import type { UnitComponent } from '../../types';
import { RAM_LINE } from '../../aiSiege';
import { firesProjectile } from '../../prototypeUnitRules';
import { combatStatesCodec, unitCommandsCodec } from '../bridgeStateSerialize';
import { manhattanDistance } from '../pureHelpers';
import type { AttackStepDeps } from './attackCommandStep';

const moves = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
const opposite = [moves[2], moves[3], moves[0], moves[1]];
const limit = 6;
const rams: readonly string[] = RAM_LINE;

// Keep the normal approach until a peer on the same order has actually
// arrived. A local walk can round a corner. If it cannot, keep the
// existing step, including the normal queue at a one-cell opening.
// Never put unit traffic into the cache of routes through the terrain.
export function ramApproachStep(deps: AttackStepDeps, target: number, range: number, ordinary: Position): Position {
  const { activeWorld: world, id, unit, position, distanceToBuilding, isCellPassableForUnit: passable } = deps;
  const ram = rams.includes(unit.unitType);
  if (!passable || (!ram && (deps.legacyMatchRules || range !== 1 || firesProjectile(unit.unitType)))) return ordinary;
  // Keep every step of an admitted walk eligible. Rounding a wall can
  // initially take the follower farther from the occupied contact.
  if (distanceToBuilding(target, position) > range + limit) return ordinary;

  const width = world.grid.width;
  const occupied = new Set<number>();
  let earlier = 0;
  for (const [other, order] of deps.accessor.get(unitCommandsCodec)) {
    if (
      other === id ||
      order.type !== 'attack' ||
      order.targetEntityKind !== 'building' ||
      order.targetEntityRef?.id !== target ||
      deps.currentEntityId(world, order.targetEntityRef) !== target
    )
      continue;
    const peer = world.getComponent<UnitComponent>(other, 'unit');
    if (peer?.owner !== unit.owner || ram !== rams.includes(peer.unitType)) continue;
    if (!ram && (firesProjectile(peer.unitType) || deps.accessor.get(combatStatesCodec).get(other)?.attackRange !== 1)) continue;
    const at = world.getComponent<Position>(other, 'position');
    if (at && other < id) earlier++;
    if (at && distanceToBuilding(target, at) <= range && manhattanDistance(position, at) <= limit) {
      occupied.add(at.y * width + at.x);
    }
  }
  if (!occupied.size) return ordinary;

  // Search in steps from here, not from the target. The first alternative
  // is the shortest open approach. Every step still goes through normal
  // traffic arbitration. At most 85 cells belong to this diamond.
  // Break equal routes on opposite sides for successive members of a
  // column. Otherwise both follow the first turn and one must double
  // back on arrival. Use rank among the actual orders, even for sparse ids.
  const directions = earlier % 2 ? opposite : moves;
  const seen = occupied;
  seen.add(position.y * width + position.x);
  const queue = [{ at: position, steps: 0, first: position }];
  for (let i = 0; i < queue.length; i++) {
    const { at, steps, first } = queue[i];
    for (const [dx, dy] of directions) {
      const x = at.x + dx,
        y = at.y + dy;
      if (x < 0 || y < 0 || x >= width || y >= world.grid.height) continue;
      const k = y * width + x;
      if (seen.has(k)) continue;
      seen.add(k);
      if (!passable(id, x, y, world)) continue;
      const next = { x, y };
      const leg = steps ? first : next;
      if (distanceToBuilding(target, next) <= range) return leg;
      if (steps + 1 < limit) queue.push({ at: next, steps: steps + 1, first: leg });
    }
  }
  return ordinary;
}
