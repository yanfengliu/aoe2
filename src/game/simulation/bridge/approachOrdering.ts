// Which edge of a thing a unit walks to (2026-09-02, play-test finding F2).
//
// For shelter, relics and work on the player’s own buildings, compare walking
// distances and use the list to settle ties. Other searches take the
// first reachable cell. Unsorted, the search took whatever cell
// the footprint enumeration named first: a villager two tiles west of a House
// site walked around to the EAST edge — 22 s of game time before the first
// hammer blow — and a 37-villager AI crew all queued for that one cell while
// the Wonder crept up at a single builder's rate.
//
// EVERY approach to a BUILDING orders by distance — construction, repair,
// garrison, drop-off, attack, a monk's target. They are one geometry problem:
// walking a lap of a 4x4 building to reach the cell an enumeration happened to
// name first is wrong whatever the errand is.
//
// A plain MOVE's candidate list is arrival slots, where order is allocation.
// Resources use three policies. Trees always compare the actual four-way
// walk. Other player gathering orders do that too and split tied approaches.
// The computer keeps its other crews in enumeration order. Sorting all
// approaches once stopped nine villagers cold on (51,28). More recently,
// shortening every computer route kept one Siege Workshop from producing
// and doubled long waits on default-seed (work 161). Check both economies
// and the production census before widening that rule again.
//
// `findUnitRangePlan` is a third approach shape (cells within a RANGE of a
// point). A relic pickup compares actual walks too. In open ground on the
// west side it took three steps to reach the north instead of one to the west.
//
// HISTORY worth keeping: this rule first shipped scoped to construction walks
// only, on the reasoning that the drop-off path was implicated in the deadlock
// too. A reviewer tested that by restoring the ordering on every building
// approach: `aiEconomyKeepsMoving` and the full `playtest:corpus` (two seeds,
// 20,000 ticks, progression gates) both stayed green. The drop-off half had
// been asserted, never measured — only the RESOURCE path reproduces.

import type { Position } from 'civ-engine';
import { manhattanDistanceToFootprint } from './footprintDistance';
import { buildingFootprint, distanceFromBuildingFootprint } from './pureHelpers';
import type { BuildingType } from '../types';

// An empty plot is walkable. Plan all the way to a side where the
// first hammer blow will not box the builder in. Keep the chosen side
// of a wall or gate. Workers can still cross a completed farm.
export function builderWorkingEdges(
  type: BuildingType, anchor: Position, edges: Position[], free: (x: number, y: number) => boolean,
): Position[] {
  if (type === 'farm' || type === 'stone-wall' || type === 'palisade-wall'
    || type === 'stone-gate' || type === 'palisade-gate') return edges;
  const size = buildingFootprint(type);
  const exit = (x: number, y: number) =>
    distanceFromBuildingFootprint(anchor, size, { x, y }) > 0 && free(x, y);
  return edges.filter(({ x, y }) => exit(x + 1, y) || exit(x - 1, y) || exit(x, y + 1) || exit(x, y - 1));
}

export const SHELTER_RADIUS = 10;
const town = buildingFootprint('town-center');

// A computer alarm calls workers in town. Let them wind around local
// walls, but never lead them out of town to find another way back.
export function withinTown(x: number, y: number, home: Position): boolean {
  return manhattanDistanceToFootprint({ x, y }, home, town) <= SHELTER_RADIUS;
}

/**
 * Orders approach candidates nearest-first from `start`.
 *
 * Keep the established ordering for computer builders. Player workers
 * and tree orders use it to settle ties between equal walks.
 * Here, squared straight-line distance
 * breaks a Chebyshev tie toward the cell that is genuinely closer; the x then
 * y comparison breaks what is left, so two equidistant cells always resolve
 * the same way — replay determinism depends on that last clause.
 */
export function orderApproachCandidates(
  start: Position,
  candidates: readonly Position[],
): Position[] {
  return [...candidates].sort((a, b) => {
    const chebyshev = Math.max(Math.abs(a.x - start.x), Math.abs(a.y - start.y))
      - Math.max(Math.abs(b.x - start.x), Math.abs(b.y - start.y));
    if (chebyshev !== 0) return chebyshev;
    const straight = ((a.x - start.x) ** 2 + (a.y - start.y) ** 2)
      - ((b.x - start.x) ** 2 + (b.y - start.y) ** 2);
    if (straight !== 0) return straight;
    return a.x !== b.x ? a.x - b.x : a.y - b.y;
  });
}

// Split a group across the two near edges when they cost the same number
// of grid steps. A worker already beside the resource always keeps its cell.
export function orderGatheringApproach(id: number, start: Position, cells: Position[]): Position[] {
  // Straight-line distance changes as workers round a corner. Break ties by
  // the same map coordinates on every tick so both do not switch sides.
  const steps = (p: Position) => Math.abs(start.x - p.x) + Math.abs(start.y - p.y);
  const direction = (id & 1) ? -1 : 1;
  return [...cells].sort((a, b) => steps(a) - steps(b) || direction * (a.x - b.x || a.y - b.y));
}
