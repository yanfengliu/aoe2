// An unstarted foundation is walkable. If it will close the only
// way out of a working tile, get the builders across before the first
// hammer blow. The wall and gate commands keep the side the player chose.
import type { Position } from 'civ-engine';

import type { BuildingComponent } from '../../types';
import { builderWorkingEdges, orderApproachCandidates } from '../approachOrdering';
import { unitCommandsCodec } from '../bridgeStateSerialize';
import { openFootprintBorder } from '../placementSearch';
import { buildingFootprint, distanceFromBuildingFootprint, manhattanDistance, type GameWorld } from '../pureHelpers';
import type { PlayerCommandsSystemDeps } from './playerCommandsSystem';

type ExitDeps = Pick<PlayerCommandsSystemDeps,
  'accessor' | 'currentEntityId' | 'isCellPassableForUnit' | 'findMovementPlan'
  | 'findBuildingApproachPlan' | 'moveUnitOneSubgridStep'
>;

export function clearBuilderExit(
  deps: ExitDeps,
  world: GameWorld,
  id: number,
  position: Position,
  buildingId: number,
  building: BuildingComponent,
): boolean {
  const type = building.buildingType;
  const anchor = world.getComponent<Position>(buildingId, 'position');
  if (!anchor) return false;
  const size = buildingFootprint(type);
  if (distanceFromBuildingFootprint(anchor, size, position) > 1) return false;

  const free = (x: number, y: number) => deps.isCellPassableForUnit(id, x, y, world);
  const edges = openFootprintBorder({ ...anchor, ...size }, world.grid.width, world.grid.height, free);
  const open = builderWorkingEdges(type, anchor, edges, free);
  if (!open.length || open.length === edges.length) return false;

  // Only divert someone inside the footprint or on an edge it would
  // seal. Use normal routes and speed. If there is no route, keep
  // the ordinary construction and foundation checks.
  const orders = deps.accessor.get(unitCommandsCodec);
  const wayOut = (worker: number, at: Position) => {
    if (distanceFromBuildingFootprint(anchor, size, at) > 1
      || open.some(p => p.x === at.x && p.y === at.y)) return null;
    const help = orders.get(worker)?.helpSite;
    if (help?.id === buildingId && world.isCurrent(help)) {
      // The help route already leads to an open edge. Do not take a
      // shorter last step through fire or wait on a blocked helper.
      return deps.findBuildingApproachPlan(worker, buildingId, 1, world, 'help')?.nextStep;
    }
    // Split ties on the last step across the available sides. The
    // choice survives a save even if the crew order changes.
    const adjacent = open.filter(edge => manhattanDistance(at, edge) === 1);
    if (adjacent.length) return adjacent[worker % adjacent.length]!;
    return deps.findMovementPlan(worker, at, orderApproachCandidates(at, open), false, world)?.nextStep;
  };
  const step = wayOut(id, position);
  if (step) {
    deps.moveUnitOneSubgridStep(id, step, world);
    return true;
  }

  // A builder already on the open side waits only for members of
  // this crew that can get out. Ignore a bystander or a stale order.
  for (const [peer, order] of orders) {
    if (peer === id || order.type !== 'build' || deps.currentEntityId(world, order.buildingRef) !== buildingId) continue;
    const at = world.getComponent<Position>(peer, 'position');
    if (at && wayOut(peer, at)) return true;
  }
  return false;
}
