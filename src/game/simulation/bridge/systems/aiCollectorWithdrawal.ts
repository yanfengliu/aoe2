import type { Position } from 'civ-engine';

import type { VisionSourceComponent } from '../../types';
import { monkTasksCodec } from '../bridgeStateSerialize';
import { buildingFootprint, distanceFromBuildingFootprint } from '../pureHelpers';
import { knownDefences } from '../visibleDefences';
import { scoutWithdrawal } from './aiScoutRoute';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

// A building can come into view when a collector is already several cells
// inside its range. The ordinary safe route deliberately won't cross those
// cells. Walk out on the best reachable leg before asking for a new job.
export function withdrawCollectors(deps: AiPhaseDeps, ctx: AiOwnerContext): void {
  const { activeWorld: world, owner, unitCommands } = ctx;
  const { accessor } = deps;
  // A short first leg can leave sight while still inside firing range.
  const threats = knownDefences(world, owner, accessor, deps.visibility);
  if (!threats.length) return;
  const clearance = (x: number, y: number) => {
    let gap = Infinity;
    for (const { anchor, buildingType, attackRange } of threats) {
      const distance = distanceFromBuildingFootprint(anchor, buildingFootprint(buildingType), { x, y });
      gap = Math.min(gap, distance - attackRange);
    }
    return gap;
  };
  const tasks = accessor.get(monkTasksCodec);
  // A recycled ID is last in the live index. A load rebuilds that index
  // in ascending ID order. Emit the same FIFO on both sides of a seek.
  const ids = [...(deps.monksByOwner.get(owner) ?? [])].sort((a, b) => a - b);
  for (const id of ids) {
    const task = tasks.get(id);
    if (task && task.kind !== 'pickup' && task.kind !== 'deposit') continue;
    if (unitCommands.has(id) || deps.hasPendingUnitCommand(id)) continue;
    const at = world.getComponent<Position>(id, 'position');
    const eyes = world.getComponent<VisionSourceComponent>(id, 'visionSource');
    if (!at || !eyes || clearance(at.x, at.y) > 0) continue;
    const exit = scoutWithdrawal(world.grid, at, eyes.radius,
      (x, y) => deps.isCellPassableForUnit(id, x, y, world), clearance);
    if (exit) deps.submitUnitMoveIntention(id, exit);
  }
}
