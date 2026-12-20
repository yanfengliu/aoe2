// Phase 3 target-finding helpers. Pure geometry + filter queries the
// combat, AI, and villager systems call to pick a target from the
// current world state. Factored out of `createSimulationBridge.ts` so
// the priority tables + visible-target / nearest-drop-off helpers live
// next to each other. Same flat dep-bag factory as the other `bridge/`
// extractions.
//
// All helpers take whatever varies per call (viewer owner, origin,
// range, activeWorld) as arguments so the factory deps stay small —
// world + visibility + the three side maps this module reads.

import type { Position } from 'civ-engine';
import { targetPriority } from './targetPriority';
import { isEnemyOwner } from '../alliances';
import { playerTeamsCodec } from './bridgeStateSerialize';

import type {
  BuildingComponent,
  BuildingType,
  EconomyResourceKind,
  UnitComponent,
  UnitType,
} from '../types';
import type {
  GameWorld,
} from './pureHelpers';
import { manhattanDistanceToFootprint } from './footprintDistance';
import type { DropOffAssignmentDeps } from './villagerDropOffAssignment';
import { collectDropOffBuildings, type FoodRoute } from './dropOffBuildings';
import { createEnemyDefenceLookup, isFootprintInsideDefenceReach } from './enemyDefenceRange';
import {
  distanceFromBuildingFootprint,
  isFootprintVisible,
  manhattanDistance,
} from './pureHelpers';
import { getBuildingFootprint } from '../../content/buildingFootprints';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  combatStatesCodec,
} from './bridgeStateSerialize';
import type { TargetScanIndex } from './targetScanIndex';
import { isUnstartedFoundation } from './unstartedFoundations';

interface VisibilityQuery {
  isVisible: (playerId: number, x: number, y: number) => boolean;
}

export interface TargetFindingDeps {
  world: GameWorld;
  visibility: VisibilityQuery;
  // Phase 2D: combatStates + constructionStates migrated to world.state.aoe2.*
  // via accessor; the BridgeState dep is no longer needed here.
  accessor: BridgeStateAccessor;
}

export interface TargetFindingOps {
  // Per-unitType targeting priority. Lower numbers are picked first
  // (ties break by Manhattan distance downstream).
  targetPriority(unitType: UnitType): number;
  // Per-buildingType targeting priority. Same lower-first convention.
  buildingTargetPriority(buildingType: BuildingType): number;
  // Scan every enemy unit visible to `viewerOwner`, pick the one with
  // the best priority/distance, none nearer than `minimumRange`.
  findPreferredVisibleEnemyUnit(viewerOwner: number, origin: Position, minimumRange?: number, maximumRange?: number): number | null;
  // Footprint-aware variant. Measures distance from the nearest
  // footprint cell so a 4x4 Castle's stated range lands evenly all
  // the way around the footprint (not just from the anchor corner).
  findPreferredVisibleEnemyUnitInRangeOfBuilding(
    viewerOwner: number,
    buildingAnchor: Position,
    footprint: { width: number; height: number },
    range: number,
    minimumRange?: number,
    scan?: TargetScanIndex,
  ): number | null;
  // Scan every enemy building visible to `viewerOwner`, pick the one
  // with the best priority/distance, none nearer than `minimumRange`.
  findPreferredVisibleEnemyBuilding(
    viewerOwner: number, origin: Position, minimumRange?: number,
    accept?: (id: number, distance: number) => boolean,
  ): number | null;
  // Nearest owned, complete building that accepts drop-off of
  // `resourceKind`. `activeWorld` parameter lets system-loop callers
  // thread the world reference they already hold.
  findNearestDropOffBuilding: DropOffAssignmentDeps['findNearestDropOffBuilding'];
  // Scan for the nearest hostile unit within `aggroRange` of `origin`.
  // Used by wildlife aggro + similar auto-target behaviors.
  findNearestHostileWildlifeTarget(
    origin: Position,
    aggroRange: number,
    activeWorld?: GameWorld,
  ): number | null;
  // Personal-LOS variant of `findPreferredVisibleEnemyUnit`. Auto-
  // aggression (canonical AoE2 Aggressive Stance) uses the unit's own
  // sight radius — not the player-level fog state — so a Knight
  // standing next to an enemy spearman engages even if no allied
  // structure illuminates that tile. Returns the highest-priority
  // enemy unit within `radius` Manhattan distance from `origin`, and no
  // closer than `minimumRange`: a unit cannot fire inside its minimum, so a
  // target there would hold its fire for good (spec §10.4).
  // `scan` (here and below) is a system pass's candidate list: the same
  // answer, without the engine's spatial grid (targetScanIndex.ts).
  findPreferredEnemyUnitInRadius(
    viewerOwner: number,
    origin: Position,
    radius: number,
    minimumRange?: number,
    scan?: TargetScanIndex,
  ): number | null;
  // Personal-LOS variant of `findPreferredVisibleEnemyBuilding`. Same
  // contract as `findPreferredEnemyUnitInRadius` for buildings. A foundation
  // is a target once building starts (AoE2: damageable while building); one
  // nobody has started is hidden from enemies (unstartedFoundations.ts).
  findPreferredEnemyBuildingInRadius(
    viewerOwner: number,
    origin: Position,
    radius: number,
    minimumRange?: number,
    scan?: TargetScanIndex,
  ): number | null;
}

/** Use the same sight and start rules for ordinary units and the computer's
 * building specialists. A single visible footprint cell suffices. */
export function visibleEnemyBuildings(
  { world, visibility, accessor }: TargetFindingDeps,
  viewer: number,
  origin: Position,
  minimumRange = 0,
) {
  const teams = accessor.get(playerTeamsCodec);
  const targets: { id: number; position: Position; building: BuildingComponent; distance: number }[] = [];
  for (const id of world.query('position', 'building')) {
    const building = world.getComponent<BuildingComponent>(id, 'building');
    if (!building || !isEnemyOwner(teams, viewer, building.owner) || isUnstartedFoundation(accessor, id)) continue;
    const position = world.getComponent<Position>(id, 'position');
    if (!position) continue;
    const footprint = getBuildingFootprint(building.buildingType);
    const distance = distanceFromBuildingFootprint(position, footprint, origin);
    if (distance < minimumRange) continue;
    if (isFootprintVisible(visibility, viewer, position.x, position.y, footprint.width, footprint.height)) {
      targets.push({ id, position, building, distance });
    }
  }
  return targets;
}

export function createTargetFindingOps(deps: TargetFindingDeps): TargetFindingOps {
  // Every "is this an enemy" test in this module goes through the owner's TEAM
  // rather than its id, so an ally is never shot at, never auto-engaged and
  // never picked as an AI target. Read fresh per call: teams are scenario
  // state, and a stale copy would have a unit firing on a new ally.
  const teams = (): ReadonlyMap<number, number> => deps.accessor.get(playerTeamsCodec);
  const { world, visibility, accessor } = deps;
  // A carrier keeps out of the enemy's arrows on the way home as well (§6.4):
  // the nearest drop-off is the nearest SAFE one, and the nearest of all only
  // when no drop-off for the resource stands outside their reach.
  const enemyStaticDefences = createEnemyDefenceLookup(accessor);

  // Per-buildingType targeting priority for AI / unit-vs-building target
  // selection. Lower numbers are picked first (after the priority sort,
  // ties break by Manhattan distance). Castles and Town Centers are
  // intentionally pushed to the bottom: they have huge HP pools and are
  // poor first-strikes (per a prior review finding). Watch Towers are still
  // worth attacking quickly. Everything else stays in the middle so the
  // sort is stable for buildings without an explicit reason to defer.
  function buildingTargetPriority(buildingType: BuildingType): number {
    switch (buildingType) {
      case 'watch-tower':
      case 'bombard-tower':
        return 2;
      case 'wonder':
        // Slice 8: a Wonder with an active countdown is the single most
        // important target on the map — if it stands, its owner wins. Rank
        // it first so AI / auto-target picks swarm the Wonder.
        return 1;
      case 'town-center':
        return 9;
      case 'castle':
        return 10;
      case 'stone-wall':
      case 'palisade-wall':
        // FU3: walls sit behind every production / tech building. They're
        // attacked only when no better target is visible (ram punch-through
        // behavior). Units still attack a wall if it blocks their path to
        // a real objective — the pathing fallback handles that.
        return 11;
      default:
        return 5;
    }
  }

  function findPreferredVisibleEnemyUnit(viewerOwner: number, origin: Position, minimumRange = 0, maximumRange = Infinity): number | null {
    const candidates = [...world.query('position', 'unit')]
      .map((id) => ({
        id,
        position: world.getComponent<Position>(id, 'position'),
        unit: world.getComponent<UnitComponent>(id, 'unit'),
      }))
      .filter(
        (
          entry,
        ): entry is { id: number; position: Position; unit: UnitComponent } =>
          entry.position !== undefined
          && entry.unit !== undefined
          && isEnemyOwner(teams(), viewerOwner, entry.unit.owner)
          && visibility.isVisible(viewerOwner, entry.position.x, entry.position.y)
          && manhattanDistance(origin, entry.position) >= minimumRange
          && manhattanDistance(origin, entry.position) <= maximumRange,
      )
      .sort((left, right) => {
        const priorityDelta = targetPriority(left.unit.unitType) - targetPriority(right.unit.unitType);
        if (priorityDelta !== 0) {
          return priorityDelta;
        }

        return manhattanDistance(origin, left.position) - manhattanDistance(origin, right.position);
      });

    return candidates[0]?.id ?? null;
  }

  // FU3: range check for large buildings that measures distance from the
  // NEAREST footprint cell to the target (not from the anchor cell). The
  // anchor of a 4x4 Castle is its top-left corner, so a target at range 8
  // off the south-east corner used to be reported as distance 8 + 3 = 11
  // — three cells outside the stated range. This helper fixes that by
  // folding the footprint into the distance math so the Castle's stated
  // range lands evenly all the way around the footprint.
  function findPreferredVisibleEnemyUnitInRangeOfBuilding(
    viewerOwner: number,
    buildingAnchor: Position,
    footprint: { width: number; height: number },
    range: number,
    // Cells from the footprint the building CANNOT reach: a Tower or Castle
    // shoots down from arrow slits, so an attacker pressed against the wall is
    // underneath them. 0 for everything else, and 0 once the owner researches
    // Murder Holes. See buildingMinimumRange.ts.
    minimumRange = 0,
    // The pass's candidate list (targetScanIndex.ts): the same ids as the
    // engine's spatial query, without walking every tree in range.
    scan?: TargetScanIndex,
  ): number | null {
    // The spatial query measures a Euclidean disc from the anchor cell
    // (SpatialGrid.getInRadius's default metric); expand its radius by the
    // building's max span so targets at the far edge of the footprint are
    // still included in the initial candidate list. We then re-filter by
    // footprint distance before returning.
    const anchorQueryRadius = range + Math.max(footprint.width, footprint.height) - 1;
    const candidates = [...(scan
      ? scan.candidatesInRadius('unit', buildingAnchor.x, buildingAnchor.y, anchorQueryRadius)
      : world.queryInRadius(buildingAnchor.x, buildingAnchor.y, anchorQueryRadius, 'position', 'unit'))]
      .map((id) => ({
        id,
        position: world.getComponent<Position>(id, 'position'),
        unit: world.getComponent<UnitComponent>(id, 'unit'),
      }))
      .filter(
        (
          entry,
        ): entry is { id: number; position: Position; unit: UnitComponent } => {
          if (
            entry.position === undefined
            || entry.unit === undefined
            || !isEnemyOwner(teams(), viewerOwner, entry.unit.owner)
          ) {
            return false;
          }
          if (!visibility.isVisible(viewerOwner, entry.position.x, entry.position.y)) {
            return false;
          }
          const distance = distanceFromBuildingFootprint(
            buildingAnchor, footprint, entry.position,
          );
          return distance <= range && distance > minimumRange;
        },
      )
      .sort((left, right) => {
        const priorityDelta = targetPriority(left.unit.unitType) - targetPriority(right.unit.unitType);
        if (priorityDelta !== 0) {
          return priorityDelta;
        }

        return (
          distanceFromBuildingFootprint(buildingAnchor, footprint, left.position)
          - distanceFromBuildingFootprint(buildingAnchor, footprint, right.position)
        );
      });

    return candidates[0]?.id ?? null;
  }

  function findPreferredVisibleEnemyBuilding(
    viewerOwner: number, origin: Position, minimumRange = 0,
    accept?: (id: number, distance: number) => boolean,
  ): number | null {
    const candidates = visibleEnemyBuildings(deps, viewerOwner, origin, minimumRange)
      .sort((left, right) => {
        const priorityDelta =
          buildingTargetPriority(left.building.buildingType)
          - buildingTargetPriority(right.building.buildingType);
        if (priorityDelta !== 0) {
          return priorityDelta;
        }
        return manhattanDistance(origin, left.position) - manhattanDistance(origin, right.position);
      });

    if (accept) return candidates.find(t => accept(t.id, t.distance))?.id ?? null;
    return candidates[0]?.id ?? null;
  }

  function findNearestDropOffBuilding(
    activeWorld: GameWorld,
    owner: number,
    resourceKind: EconomyResourceKind,
    origin: Position,
    excludeIds?: ReadonlySet<number>,
    route?: FoodRoute,
  ): number | null {
    let nearestBuildingId: number | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    let nearestSafeBuildingId: number | null = null;
    let nearestSafeDistance = Number.POSITIVE_INFINITY;
    const defences = enemyStaticDefences(activeWorld, owner);

    // The same enumeration the drop-off walk field reads, so the two cannot
    // disagree about which buildings count (dropOffBuildings.ts).
    for (const { id, position, footprint } of collectDropOffBuildings(activeWorld, accessor, owner, resourceKind, route)) {
      // `excludeIds` lets the drop-off reroute skip ones already found unreachable.
      if (excludeIds?.has(id)) continue;

      // To the building's nearest OCCUPIED cell, not its origin corner. A 4x4
      // Town Centre's origin is up to three tiles from the cell a carrier
      // actually walks to, and wrong by a different amount from each side —
      // which let two adjacent cells disagree about which drop-off was
      // nearest. Measured on `seed-7`: a carrier holding ten wood paced
      // between (49,21) and (50,21) forever, traffic granting `proceed` every
      // tick, because measured to origins the Town Centre went from tied to
      // strictly worse across that one step.
      const distance = manhattanDistanceToFootprint(origin, position, footprint);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestBuildingId = id;
      }
      if (
        distance < nearestSafeDistance
        && !isFootprintInsideDefenceReach(position, footprint, defences)
      ) {
        nearestSafeDistance = distance;
        nearestSafeBuildingId = id;
      }
    }

    return nearestSafeBuildingId ?? nearestBuildingId;
  }

  function findNearestHostileWildlifeTarget(
    origin: Position,
    aggroRange: number,
    activeWorld: GameWorld = world,
  ): number | null {
    let bestUnitId: number | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const unitId of activeWorld.queryInRadius(
      origin.x,
      origin.y,
      aggroRange,
      'unit',
    )) {
      const unit = activeWorld.getComponent<UnitComponent>(unitId, 'unit');
      const position = activeWorld.getComponent<Position>(unitId, 'position');
      const combat = accessor.get(combatStatesCodec).get(unitId);
      if (!unit || !position || !combat || combat.currentHp <= 0) {
        continue;
      }

      const distance = manhattanDistance(origin, position);
      if (distance > aggroRange) {
        continue;
      }

      if (distance < bestDistance || (distance === bestDistance && unitId < (bestUnitId ?? Number.POSITIVE_INFINITY))) {
        bestDistance = distance;
        bestUnitId = unitId;
      }
    }

    return bestUnitId;
  }

  function findPreferredEnemyUnitInRadius(
    viewerOwner: number,
    origin: Position,
    radius: number,
    minimumRange = 0,
    scan?: TargetScanIndex,
  ): number | null {
    let bestId: number | null = null;
    let bestPriority = Number.POSITIVE_INFINITY;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const id of scan
      ? scan.candidatesInRadius('unit', origin.x, origin.y, radius)
      : world.queryInRadius(origin.x, origin.y, radius, 'position', 'unit')) {
      const position = world.getComponent<Position>(id, 'position');
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      if (!position || !unit || !isEnemyOwner(teams(), viewerOwner, unit.owner)) {
        continue;
      }

      const combat = accessor.get(combatStatesCodec).get(id);
      if (combat && combat.currentHp <= 0) {
        continue;
      }

      const distance = manhattanDistance(origin, position);
      if (distance > radius || distance < minimumRange) {
        continue;
      }

      const priority = targetPriority(unit.unitType);
      if (
        priority < bestPriority
        || (priority === bestPriority && distance < bestDistance)
      ) {
        bestPriority = priority;
        bestDistance = distance;
        bestId = id;
      }
    }

    return bestId;
  }

  function findPreferredEnemyBuildingInRadius(
    viewerOwner: number,
    origin: Position,
    radius: number,
    minimumRange = 0,
    scan?: TargetScanIndex,
  ): number | null {
    let bestId: number | null = null;
    let bestPriority = Number.POSITIVE_INFINITY;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const id of scan
      ? scan.candidatesInRadius('building', origin.x, origin.y, radius)
      : world.queryInRadius(origin.x, origin.y, radius, 'position', 'building')) {
      const position = world.getComponent<Position>(id, 'position');
      const building = world.getComponent<BuildingComponent>(id, 'building');
      if (
        !position || !building || !isEnemyOwner(teams(), viewerOwner, building.owner)
        || isUnstartedFoundation(accessor, id)
      ) continue;

      const distance = manhattanDistance(origin, position);
      if (distance > radius) {
        continue;
      }
      // The minimum is measured as the attack step measures a building's
      // reach: to the nearest cell of its footprint, not its anchor.
      if (
        minimumRange > 0
        && distanceFromBuildingFootprint(position, getBuildingFootprint(building.buildingType), origin) < minimumRange
      ) {
        continue;
      }

      const priority = buildingTargetPriority(building.buildingType);
      if (
        priority < bestPriority
        || (priority === bestPriority && distance < bestDistance)
      ) {
        bestPriority = priority;
        bestDistance = distance;
        bestId = id;
      }
    }

    return bestId;
  }

  return {
    targetPriority,
    buildingTargetPriority,
    findPreferredVisibleEnemyUnit,
    findPreferredVisibleEnemyUnitInRangeOfBuilding,
    findPreferredVisibleEnemyBuilding,
    findNearestDropOffBuilding,
    findNearestHostileWildlifeTarget,
    findPreferredEnemyUnitInRadius,
    findPreferredEnemyBuildingInRadius,
  };
}
