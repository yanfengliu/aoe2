import type { Position } from 'civ-engine';
import { getBuildingFootprint } from '../../../content/buildingFootprints';
import type { BuildingComponent } from '../../types';
import { reachableGroundFrom } from '../aiWalkableGround';
import { isCellSeen, readSightOwners } from '../humanSight';
import { distanceFromBuildingFootprint } from '../pureHelpers';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

// A commander choosing a target can plan around known coastlines and
// visible defences. A movement order still collides with the real walls.
export function sightedRegion(deps: AiPhaseDeps, ctx: AiOwnerContext, id: number, position: Position, visibleOnly = false) {
  const sight = readSightOwners(deps.accessor, ctx.owner);
  const world = ctx.activeWorld;
  return reachableGroundFrom(position, world.grid, (x, y) =>
    deps.legacyMatchRules || isCellSeen(deps.visibility, sight, x, y)
      ? deps.isCellPassableForUnit(id, x, y, world)
      : !visibleOnly && deps.isTerrainPassableForUnitId(id, x, y));
}

// Share the flood across all candidates for this unit. A unit that
// already has a firing position does not need to plan a route.
export function sightedApproach(deps: AiPhaseDeps, ctx: AiOwnerContext, id: number, position: Position, visibleOnly = false) {
  let reached: ReturnType<typeof sightedRegion> | undefined;
  const world = ctx.activeWorld;
  return (target: number, minimum: number, range: number) => {
    if (deps.legacyMatchRules) return deps.findBuildingApproachPlan(id, target, range, world) !== null;
    const anchor = world.getComponent<Position>(target, 'position');
    const building = world.getComponent<BuildingComponent>(target, 'building');
    if (!anchor || !building) return false;
    reached ??= sightedRegion(deps, ctx, id, position, visibleOnly);
    const footprint = getBuildingFootprint(building.buildingType);
    const steps = Math.floor(range);
    for (let y = anchor.y - steps; y < anchor.y + footprint.height + steps; y++) {
      for (let x = anchor.x - steps; x < anchor.x + footprint.width + steps; x++) {
        if (!reached(x, y)) continue;
        const distance = distanceFromBuildingFootprint(anchor, footprint, { x, y });
        if (distance > 0 && distance >= minimum && distance <= range) return true;
      }
    }
    return false;
  };
}
