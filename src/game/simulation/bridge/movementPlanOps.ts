// Movement plan ops. Walks A* over a passable-cell predicate and shapes the
// result into a `UnitMovementPlan` (destination + nextStep). The cached
// walk order reuses a shortest path until the order or passability changes.
// See moveDestinationSearch for the tie rule that makes a reload agree.

import { isMonasticUnit } from '../monasticUnits';
import { shoreCorners } from '../shoreFishing';
import { findGridPath, type Position } from 'civ-engine';

import { avoidOnApproach, type GatherDanger, type GatherDangerLookup } from './gatherRouteSafety';
import { builderWorkingEdges, orderApproachCandidates, orderGatheringApproach, withinTown } from './approachOrdering';
import { buildingFootprint, clonePosition, type GameWorld } from './pureHelpers';
import type { BuildingComponent, ResourceComponent, UnitComponent } from '../types';
import type { UnitMovementPlan } from './movementTypes';
import { createApproachPlanCache } from './approachPlanCache';
import { createMoveDestinationSearch, type MoveDestinationSearchDeps } from './moveDestinationSearch';

type CivWorld = GameWorld;

interface ResolvedMovementPath {
  destination: Position;
  path: Position[];
}

type IsPassable = MoveDestinationSearchDeps['isCellPassableForUnit'];

export interface MovementPlanOpsDeps extends MoveDestinationSearchDeps {
  playerGatherer?: (unit: UnitComponent) => boolean;
  gatherDangerFor?: GatherDangerLookup;
  relicDangerFor?: GatherDangerLookup;
  world: GameWorld;
  isCellPassableForWildlife: IsPassable;
}

export interface MovementPlanOps {
  uniquePositions(positions: Position[]): Position[];
  getCellsWithinRange(center: Position, range: number): Position[];
  getApproachCellsForFootprint(
    anchor: Position,
    width: number,
    height: number,
    range?: number,
  ): Position[];
  getNearestMoveCandidates(target: Position): Position[];
  findMovementPathToCandidates(
    unitId: number,
    start: Position,
    candidates: Position[],
    preferCurrentCell: boolean,
    activeWorld?: CivWorld,
    isPassable?: IsPassable,
  ): ResolvedMovementPath | null;
  findMovementPlan(
    unitId: number,
    start: Position,
    candidates: Position[],
    preferCurrentCell: boolean,
    activeWorld?: CivWorld,
    isPassable?: IsPassable,
  ): UnitMovementPlan | null;
  resolveMovePlanFromCache(
    unitId: number,
    target: Position,
    activeWorld?: CivWorld,
  ): UnitMovementPlan | null;
  /** One sentence when a walk order cannot be carried out, else null. */
  describeWalkOrderReach(
    unitIds: readonly number[],
    target: Position,
    activeWorld?: CivWorld,
  ): string | null;
  findResourceApproachPlan(
    unitId: number,
    resourceId: number,
    activeWorld?: CivWorld,
    probe?: 'automatic',
  ): UnitMovementPlan | null;
  findBuildingApproachPlan(
    unitId: number, buildingId: number, range?: number, activeWorld?: CivWorld, approach?: boolean | 'shelter' | 'alarm' | 'help',
  ): UnitMovementPlan | null;
  findUnitRangePlan(
    unitId: number,
    targetPosition: Position,
    range: number,
    activeWorld?: CivWorld,
    pickup?: boolean,
  ): UnitMovementPlan | null;
  findWildlifeRangePlan(
    resourceId: number,
    targetPosition: Position,
    range: number,
    activeWorld?: CivWorld,
  ): UnitMovementPlan | null;
}

export function createMovementPlanOps(deps: MovementPlanOpsDeps): MovementPlanOps {
  const {
    world,
    mapWidth,
    mapHeight,
    isCellPassableForUnit,
    isCellPassableForWildlife,
  } = deps;
  const destinationSearch = createMoveDestinationSearch(deps);

  function uniquePositions(positions: Position[]): Position[] {
    const seen = new Set<string>();
    const unique: Position[] = [];

    for (const position of positions) {
      const key = `${position.x},${position.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(position);
    }

    return unique;
  }

  function getCellsWithinRange(center: Position, range: number): Position[] {
    const cells: Position[] = [];

    for (let y = center.y - range; y <= center.y + range; y += 1) {
      for (let x = center.x - range; x <= center.x + range; x += 1) {
        if (x < 0 || x >= mapWidth || y < 0 || y >= mapHeight) {
          continue;
        }

        const distance = Math.abs(center.x - x) + Math.abs(center.y - y);
        if (distance > range) {
          continue;
        }

        cells.push({ x, y });
      }
    }

    return cells;
  }

  function getApproachCellsForFootprint(
    anchor: Position,
    width: number,
    height: number,
    range = 1,
  ): Position[] {
    const candidates: Position[] = [];
    const minX = anchor.x - range;
    const maxX = anchor.x + width - 1 + range;
    const minY = anchor.y - range;
    const maxY = anchor.y + height - 1 + range;

    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (x < 0 || x >= mapWidth || y < 0 || y >= mapHeight) {
          continue;
        }

        const dx =
          x < anchor.x ? anchor.x - x
          : x > anchor.x + width - 1 ? x - (anchor.x + width - 1)
          : 0;
        const dy =
          y < anchor.y ? anchor.y - y
          : y > anchor.y + height - 1 ? y - (anchor.y + height - 1)
          : 0;
        const distance = dx + dy;
        if (distance === 0 || distance > range) {
          continue;
        }

        candidates.push({ x, y });
      }
    }

    return uniquePositions(candidates);
  }

  function getNearestMoveCandidates(target: Position): Position[] {
    const candidates: Position[] = [];
    const maxRadius = Math.max(mapWidth, mapHeight);

    for (let radius = 0; radius <= maxRadius; radius += 1) {
      for (let y = target.y - radius; y <= target.y + radius; y += 1) {
        for (let x = target.x - radius; x <= target.x + radius; x += 1) {
          if (x < 0 || x >= mapWidth || y < 0 || y >= mapHeight) {
            continue;
          }

          const distance = Math.abs(target.x - x) + Math.abs(target.y - y);
          if (distance !== radius) {
            continue;
          }

          candidates.push({ x, y });
        }
      }
    }

    return uniquePositions(candidates);
  }

  function isGridCell(position: Position): boolean {
    return Number.isInteger(position.x) && Number.isInteger(position.y)
      && position.x >= 0 && position.y >= 0 && position.x < mapWidth && position.y < mapHeight;
  }

  /** The cells A* can reach from `start`: orthogonal steps through passable cells, as findGridPath walks. */
  function floodReachable(start: Position, passable: (x: number, y: number) => boolean): Uint8Array {
    const reached = new Uint8Array(mapWidth * mapHeight);
    if (!isGridCell(start) || !passable(start.x, start.y)) return reached;
    // 0 unknown, 1 reached, 2 read as blocked: each cell's passability is read once.
    const queue = [start.y * mapWidth + start.x];
    reached[queue[0]!] = 1;
    for (let head = 0; head < queue.length; head += 1) {
      const index = queue[head]!;
      const x = index % mapWidth;
      const y = (index - x) / mapWidth;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= mapWidth || ny >= mapHeight) continue;
        const next = ny * mapWidth + nx;
        if (reached[next] !== 0) continue;
        if (passable(nx, ny)) {
          reached[next] = 1;
          queue.push(next);
        } else {
          reached[next] = 2;
        }
      }
    }
    for (let index = 0; index < reached.length; index += 1) if (reached[index] === 2) reached[index] = 0;
    return reached;
  }

  function findMovementPathToCandidates(
    unitId: number,
    start: Position,
    candidates: Position[],
    preferCurrentCell: boolean,
    activeWorld: CivWorld = world,
    isPassable: IsPassable = isCellPassableForUnit,
    shortest = false,
  ): ResolvedMovementPath | null {
    // Candidate order breaks ties on shortest walks and decides other walks.
    const uniqueCandidates = uniquePositions(candidates).filter((candidate) =>
      isPassable(unitId, candidate.x, candidate.y, activeWorld),
    );

    if (preferCurrentCell) {
      const currentCellCandidate = uniqueCandidates.find(
        (candidate) => candidate.x === start.x && candidate.y === start.y,
      );
      if (currentCellCandidate) {
        return {
          destination: clonePosition(currentCellCandidate),
          path: [clonePosition(start)],
        };
      }
    }

    // On the first failure, flood the passable region once and skip
    // goals known to lie outside it. A* still decides all other walks,
    // including its iteration limit (movementPlanCandidateReach.test.ts).
    // Without the flood a boxed sheep caused 2,731 searches per tick.
    // The unit's own cell counts as open (work 145): a sheep that stops on a
    // villager's cell blocked it, and A* refuses a blocked start, so every
    // order from there failed. A unit can always walk off the cell it is on.
    const passable = (x: number, y: number): boolean => (
      (x === start.x && y === start.y) || isPassable(unitId, x, y, activeWorld)
    );
    let reachable: Uint8Array | null = null;
    let best: ResolvedMovementPath | null = null;
    for (const destination of uniqueCandidates) {
      // The walk includes the start. A four-way walk cannot beat this bound.
      if (best && Math.abs(destination.x - start.x) + Math.abs(destination.y - start.y) >= best.path.length - 1) continue;
      if (reachable && isGridCell(destination) && reachable[destination.y * mapWidth + destination.x] === 0) {
        continue;
      }
      const pathResult = findGridPath({
        width: mapWidth,
        height: mapHeight,
        start,
        goal: destination,
        blocked: (x, y) => !passable(x, y),
      });
      if (!pathResult) {
        reachable ??= floodReachable(start, passable);
        continue;
      }

      if (best && pathResult.path.length >= best.path.length) continue;
      best = { destination: clonePosition(destination), path: pathResult.path.map(clonePosition) };
      if (!shortest) break;
    }
    return best;
  }

  function findMovementPlan(
    unitId: number,
    start: Position,
    candidates: Position[],
    preferCurrentCell: boolean,
    activeWorld: CivWorld = world,
    isPassable: IsPassable = isCellPassableForUnit,
    shortest = false,
  ): UnitMovementPlan | null {
    const movementPath = findMovementPathToCandidates(
      unitId, start, candidates, preferCurrentCell, activeWorld, isPassable, shortest,
    );
    if (movementPath) {
      return {
        destination: movementPath.destination,
        nextStep: movementPath.path[1] ?? movementPath.destination,
        ...(shortest && { steps: movementPath.path.length - 1 }),
      };
    }

    return null;
  }

  const approachPlans = createApproachPlanCache<UnitMovementPlan>({ legacyReplay: deps.legacyReplay });
  const rangePlans = createApproachPlanCache<UnitMovementPlan>();

  // Only the bound world has a known passability revision. Unit churn
  // does not change it. A recycled id can have a different movement type
  // or gate access even on the same tile.
  function routeIdentity(id: number, activeWorld: CivWorld, historical = false) {
    const revision = activeWorld === world ? deps.structuralRevision?.() : undefined;
    if (historical || revision === undefined) return { actor: id, revision };
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (!unit) return { actor: id, revision: undefined };
    const actor = `${id}:${world.getEntityGeneration(id)}:${unit.owner}:${unit.unitType}`;
    return { actor, revision };
  }

  function copyPlan(plan: UnitMovementPlan | null): UnitMovementPlan | null {
    if (!plan) return null;
    const destination = clonePosition(plan.destination);
    const nextStep = plan.nextStep === plan.destination ? destination : clonePosition(plan.nextStep);
    return { ...plan, destination, nextStep };
  }

  function outsideFire(danger?: GatherDanger): IsPassable | undefined {
    return danger && ((id, x, y, w) => !danger.cells[y * mapWidth + x] && isCellPassableForUnit(id, x, y, w));
  }

  function findResourceApproachPlan(
    unitId: number,
    resourceId: number,
    activeWorld: CivWorld = world,
    probe?: 'automatic',
  ): UnitMovementPlan | null {
    const position = activeWorld.getComponent<Position>(unitId, 'position');
    const resourcePosition = activeWorld.getComponent<Position>(resourceId, 'position');
    if (!position || !resourcePosition) return null;
    const { actor, revision } = routeIdentity(unitId, activeWorld, deps.legacyReplay);
    const pair = `r${actor}:${resourceId}`;
    const danger = deps.legacyReplay ? undefined
      : avoidOnApproach(deps.gatherDangerFor?.(activeWorld, unitId, probe), mapWidth, position, resourcePosition);
    const cacheKey = deps.legacyReplay ? pair : `${pair}:${resourcePosition.x},${resourcePosition.y}:${danger?.revision ?? 0}`;
    const reused = approachPlans.get(cacheKey, revision, position);
    if (reused) return copyPlan(reused.plan);
    const cells = getApproachCellsForFootprint(resourcePosition, 1, 1, 1);
    // Compare actual walk lengths for human orders and for all woodcutters.
    // Keep the computer's approach order for its other gathering crews.
    const kind = activeWorld.getComponent<ResourceComponent>(resourceId, 'resource')?.resourceType;
    const tree = !deps.legacyReplay && kind === 'tree';
    const worker = !deps.legacyReplay && !tree && activeWorld.getComponent<UnitComponent>(unitId, 'unit');
    const player = !!worker && deps.playerGatherer?.(worker) === true;
    const candidates = tree ? orderApproachCandidates(position, cells)
      : player ? orderGatheringApproach(unitId, position, cells) : cells;
    let plan = findMovementPlan(
      unitId, position, candidates, true, activeWorld, outsideFire(danger), tree || player,
    );
    if (!plan && !deps.legacyReplay && kind === 'fish') {
      plan = findMovementPlan(unitId, position, shoreCorners(resourcePosition), true, activeWorld, outsideFire(danger), true);
    }
    if (revision === undefined) return plan;
    approachPlans.set(cacheKey, revision, position, plan);
    return copyPlan(plan);
  }

  function findBuildingApproachPlan(
    unitId: number,
    buildingId: number,
    range = 1,
    activeWorld: CivWorld = world,
    approach: boolean | 'shelter' | 'alarm' | 'help' = true,
  ): UnitMovementPlan | null {
    const position = activeWorld.getComponent<Position>(unitId, 'position');
    const buildingPosition = activeWorld.getComponent<Position>(buildingId, 'position');
    const building = activeWorld.getComponent<BuildingComponent>(buildingId, 'building');
    if (!position || !buildingPosition || !building) return null;

    const { actor, revision } = routeIdentity(unitId, activeWorld, deps.legacyReplay);
    const mode = deps.legacyReplay && approach ? true : approach;
    const danger = mode === 'shelter' || mode === 'help'
      ? deps.gatherDangerFor?.(activeWorld, unitId, mode === 'help' ? 'automatic' : mode)
      : building.buildingType === 'monastery' && activeWorld.getComponent<UnitComponent>(unitId, 'unit')?.owner === building.owner
        ? deps.relicDangerFor?.(activeWorld, unitId) : undefined;
    const cacheKey = `b${actor}:${buildingId}:${range}:${mode}:${danger?.revision ?? 0}`;
    const reused = approachPlans.get(cacheKey, revision, position);
    if (reused) return copyPlan(reused.plan);
    // Build cells only after a cache miss (7.8% of calls over 20,000 ticks).
    const { width, height } = buildingFootprint(building.buildingType);
    let cells = getApproachCellsForFootprint(buildingPosition, width, height, range);
    if (mode === 'help') cells = builderWorkingEdges(building.buildingType, buildingPosition, cells,
      (x, y) => isCellPassableForUnit(unitId, x, y, activeWorld));
    const goals = mode ? orderApproachCandidates(position, cells) : cells;
    const passable: IsPassable | undefined = mode === 'alarm'
      ? (id, x, y, w) => withinTown(x, y, buildingPosition) && isCellPassableForUnit(id, x, y, w)
      : outsideFire(danger);
    // Compare actual walks for workers and both ends of a relic trip.
    const worker = mode === true && !deps.legacyReplay && range === 1
      && activeWorld.getComponent<UnitComponent>(unitId, 'unit');
    const shortest = mode === 'shelter' || mode === 'help' || (!!worker && worker.owner === building.owner
      && (deps.playerGatherer?.(worker) === true || (building.buildingType === 'monastery' && isMonasticUnit(worker.unitType))));
    let plan = findMovementPlan(unitId, position, goals, true, activeWorld, passable, shortest);
    if (!plan && mode === 'shelter' && danger) {
      // A surrounded worker can still reach safety through enemy fire.
      plan = findMovementPlan(unitId, position, goals, true, activeWorld, undefined, true);
      if (plan) plan.exposed = true;
    }
    if (!plan && range === 1 && building.buildingType === 'dock' && !deps.legacyReplay
        && activeWorld.getComponent<UnitComponent>(unitId, 'unit')?.unitType === 'fishing-ship') {
      plan = findMovementPlan(unitId, position, shoreCorners(buildingPosition, width, height), true, activeWorld, passable, shortest);
    }
    if (revision === undefined) return plan;
    approachPlans.set(cacheKey, revision, position, plan);
    return copyPlan(plan);
  }

  function findUnitRangePlan(
    unitId: number,
    targetPosition: Position,
    range: number,
    activeWorld: CivWorld = world,
    pickup = false,
  ): UnitMovementPlan | null {
    const position = activeWorld.getComponent<Position>(unitId, 'position');
    if (!position) return null;

    const { actor, revision } = routeIdentity(unitId, activeWorld);
    // The cell beside a relic can be safe even when the relic itself is under fire.
    const danger = pickup ? deps.relicDangerFor?.(activeWorld, unitId) : undefined;
    const shortest = pickup && !deps.legacyReplay;
    const key = `${actor}:${shortest}:${targetPosition.x},${targetPosition.y}:${range}:${danger?.revision ?? 0}`;
    const cached = rangePlans.get(key, revision, position);
    if (cached) return copyPlan(cached.plan);

    const candidates = getCellsWithinRange(targetPosition, range)
      .filter((candidate) => !(candidate.x === targetPosition.x && candidate.y === targetPosition.y));
    const plan = findMovementPlan(unitId, position, candidates, true, activeWorld, outsideFire(danger), shortest);
    if (revision === undefined) return plan;
    rangePlans.set(key, revision, position, plan);
    return copyPlan(plan);
  }

  function findWildlifeRangePlan(
    resourceId: number,
    targetPosition: Position,
    range: number,
    activeWorld: CivWorld = world,
  ): UnitMovementPlan | null {
    const position = activeWorld.getComponent<Position>(resourceId, 'position');
    if (!position) {
      return null;
    }

    const candidates = getCellsWithinRange(targetPosition, range)
      .filter((candidate) => !(candidate.x === targetPosition.x && candidate.y === targetPosition.y));
    return findMovementPlan(
      resourceId,
      position,
      candidates,
      true,
      activeWorld,
      isCellPassableForWildlife,
    );
  }

  return {
    uniquePositions,
    getCellsWithinRange,
    getApproachCellsForFootprint,
    getNearestMoveCandidates,
    findMovementPathToCandidates,
    findMovementPlan,
    resolveMovePlanFromCache: (unitId, target, activeWorld = world) => (
      destinationSearch.resolveMovePlanFromCache(unitId, target, activeWorld)
    ),
    describeWalkOrderReach: (unitIds, target, activeWorld = world) => (
      destinationSearch.describeWalkOrderReach(unitIds, target, activeWorld)
    ),
    findResourceApproachPlan,
    findBuildingApproachPlan,
    findUnitRangePlan,
    findWildlifeRangePlan,
  };
}
