import type { Position } from 'civ-engine';
import type { UnitComponent, VisionSourceComponent, WanderBoundsComponent } from '../../types';
import { combatStatesCodec, patrolRoutesCodec } from '../bridgeStateSerialize';
import { isCellSeen, readSightOwners } from '../humanSight';
import { scoutClearance } from './aiScoutDanger';
import { manhattanDistance } from '../pureHelpers';
import { exposedScoutWalk, scoutPatrolLeg, scoutPatrolReturn, scoutWaypoint, scoutWithdrawal } from './aiScoutRoute';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

interface Lookout { at: Position; radius: number }

// Circle the town by successive points along its border. Choosing by
// time and id keeps different patrols apart and needs no saved index.
const watch = [[-3, 1], [-2, -2], [2, -3], [5, -2], [6, 2], [5, 5], [1, 6], [-2, 5]];
function homePost(town: Position, tick: number, id: number): Position {
  const [dx, dy] = watch[(Math.floor(tick / 90) + id) % watch.length];
  return { x: town.x + dx, y: town.y + dy };
}

// Ordinary commands carry the whole trip across a save. Reconstruct
// the other scouts' plans from those same orders.
export function runScoutPhase(deps: AiPhaseDeps, ctx: AiOwnerContext): void {
  const { activeWorld: world, owner, unitCommands } = ctx;
  const { accessor, visibility } = deps;
  const reserved: Lookout[] = [];
  const scouts: (Lookout & { id: number; target?: Position })[] = [];
  for (const id of world.query('unit', 'position', 'velocity', 'wanderBounds', 'visionSource')) {
    const unit = world.getComponent<UnitComponent>(id, 'unit')!;
    if (unit.owner !== owner || unit.unitType !== 'scout') continue;
    if (deps.hasPendingUnitCommand(id) || accessor.get(patrolRoutesCodec).has(id)) continue;
    const order = unitCommands.get(id);
    if (order && (order.type !== 'move' || order.queuedTargets?.length)) continue;
    const radius = world.getComponent<VisionSourceComponent>(id, 'visionSource')!.radius;
    const at = world.getComponent<Position>(id, 'position')!;
    scouts.push({ id, at, radius, target: order?.target });
    if (order) reserved.push({ at: order.target, radius });
  }
  if (!scouts.length) return;

  const sight = readSightOwners(accessor, owner);
  const clearance = scoutClearance(deps, ctx, sight);
  const dangerous = (x: number, y: number) => clearance(x, y) <= 0;
  for (const { id, at, radius, target } of scouts.sort((a, b) => a.id - b.id)) {
    const danger = clearance(at.x, at.y) <= 0;
    if (target && !dangerous(target.x, target.y)) {
      // Leave an escape or a longer pre-existing order alone. A new
      // threat between us and a nearby lookout can invalidate that leg.
      if (danger || manhattanDistance(at, target) > radius || !exposedScoutWalk(world.grid, at, target, dangerous)) continue;
    }
    const hp = accessor.get(combatStatesCodec).get(id);
    const home = ctx.ownerTownCenterPosition;
    const post = home && hp && hp.currentHp < hp.maxHp ? homePost(home, ctx.currentTick, id) : undefined;
    const explored = (x: number, y: number) => sight.some(p => visibility.isExplored(p, x, y));
    // Occupants can change behind fog. Ask about live blockers only
    // where the seat has sight. The mover checks the actual walk.
    const passable = (x: number, y: number) => isCellSeen(visibility, sight, x, y)
      ? deps.isCellPassableForUnit(id, x, y, world) : deps.isLandCell(x, y);
    const patrol = deps.legacyMatchRules || target || post || danger
      ? undefined : world.getComponent<WanderBoundsComponent>(id, 'wanderBounds') ?? undefined;
    let next = danger
      ? scoutWithdrawal(world.grid, at, radius, (x, y) => explored(x, y) && passable(x, y), clearance)
      : scoutWaypoint(world.grid, at, radius, {
        explored, passable,
        dangerous,
        patrol,
        reserved: (x, y) => reserved.some(r => (r.at.x - x) ** 2 + (r.at.y - y) ** 2 <= r.radius ** 2),
      }, post);
    // Stagger the patrol check by rider. Once every 30 game seconds is
    // enough to break a short orbit without constantly redirecting scouts.
    if (!next && patrol) {
      const due = ctx.currentTick >= 300 && (ctx.currentTick + id * 60) % 300 < ctx.interval;
      const outside = at.x < patrol.minX || at.x > patrol.maxX || at.y < patrol.minY || at.y > patrol.maxY;
      if (!due && !outside) continue;
      const occupied = new Set<number>();
      for (const other of world.query('unit', 'position')) {
        if (other === id || world.getComponent<UnitComponent>(other, 'unit')?.owner !== owner) continue;
        const p = world.getComponent<Position>(other, 'position')!;
        occupied.add(p.y * world.grid.width + p.x);
      }
      const available = (x: number, y: number) => isCellSeen(visibility, sight, x, y)
        && deps.isCellPassableForUnit(id, x, y, world) && !occupied.has(y * world.grid.width + x);
      if (outside) {
        next = scoutPatrolReturn(world.grid, at, radius, patrol, available,
          (x, y) => explored(x, y) && passable(x, y), dangerous, ctx.currentTick >= 300);
      }
      if (!next && due) next = scoutPatrolLeg(world.grid, at, radius, patrol, available, dangerous);
    }
    if (next && (next.x !== target?.x || next.y !== target.y)
      && deps.submitUnitMoveIntention(id, next)) reserved.push({ at: next, radius });
  }
}
