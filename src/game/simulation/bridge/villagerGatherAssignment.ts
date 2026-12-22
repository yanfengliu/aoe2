// Villager gather-target assignment (extracted from villagerEconomySystem to
// keep that file under the 500-LOC cap and to give the reachability-aware
// reroute a clean home). `assignNearestResource` picks an owner's nearest
// matching, gatherable resource, finishing local meat before owner preference (own > home-base
// neutral > other) and an optional fan-out that prefers under-subscribed
// resources.
//
// Reachability-aware reroute (campaign-11): a villager whose target resource
// is UNREACHABLE (all approach cells blocked — e.g. a sheep boxed in by
// berries + buildings) used to fall to `idle` and get re-assigned to the same
// unreachable owned resource every tick, oscillating forever (food income 0,
// never reached Feudal). Passing `requireReachable` makes the assignment skip
// the excluded id AND any candidate with no approach plan, so the villager
// falls through from an unreachable owned sheep to a reachable berry instead
// of latching. Default behaviour (neither option set) is byte-identical to the
// pre-extraction inline function, so the two hot call sites are unchanged.
//
// Enemy static defences (2026-09-02): a candidate inside an enemy Town
// Centre's, tower's or Castle's reach plus one cell is filtered out before
// anything else ranks it, because thirty villagers died walking to such nodes
// on the boot map. When NOTHING of the kind is safe the dangerous nodes are
// the candidates again — the exception the spec grants a kind that has no
// other node left anywhere — unless the caller passes `requireSafe`, which
// the kind fallback uses to ask "is there safe work of this kind?" before it
// accepts the exception on any kind.
//
// The distance is the WALK (2026-09-05, register entry 2026-09-01). Candidates
// were ranked by Manhattan distance to a drop-off while movement is strictly
// 4-connected, so around obstacles the ranking measured a distance the units
// cannot walk. A forest is a dense block of impassable cells, which is why the
// error concentrated in wood: villagers were sent to trees at Manhattan 8-9
// whose true walk was 35-45 cells while trees at walk 0-3 sat unused. The
// ranking key and the home-range filter now read `DropOffWalkField` — one
// multi-source breadth-first search from every drop-off of the kind, cached
// on the structural revision — so a node's key is the haul a villager working
// it actually pays, and an unreachable node is Infinity rather than "eight".
// Seventeen re-weightings of the Manhattan key failed before this; the metric
// was the defect, not the weights.

import type { Position } from 'civ-engine';
import { CARRY_ON_RADIUS, gatherPriority } from './gatherCarryOn';
import { setResourceOccupation } from '../resourceWorkerCounts';
import type {
  UnitComponent,
  GathererComponent,
  ResourceComponent,
  EconomyResourceKind,
} from '../types';
import { manhattanDistance, type GameWorld } from './pureHelpers';
import { resourceKindToEconomyResource } from '../prototypeEconomyRules';
import { canWorkNode } from '../gatherDomain';
import type { UnitMovementPlan } from './movementTypes';
import { isInsideDefenceReach, type EnemyStaticDefenceLookup } from './enemyDefenceRange';
import { foodRoute, type FoodRoute } from './dropOffBuildings';
import type { DropOffAssignmentDeps } from './villagerDropOffAssignment';
import type { DropOffWalkField } from './dropOffWalkField';
import type { LastResortGathering } from './lastResortGathering';

// Cap on how many candidates the reachability-aware reroute pathfinds against
// per call. The success case (a reachable resource exists) short-circuits at
// the first reachable candidate — typically the 1st–3rd, well within this cap.
// The cap only bites for a genuinely fully-boxed villager (NO reachable
// resource of its kind), bounding its per-tick pathfinding to a constant
// instead of scanning every resource on the map (campaign-11 review: a per-tick
// BFS that scaled with the map's resource count). 16 comfortably exceeds the
// number of same-kind resources clustered near any base, so it never idles a
// villager that has a reachable resource within reach.
const MAX_REACHABILITY_PROBES = 16;

export interface GatherAssignmentDeps {
  lastResort?: LastResortGathering;
  worksiteDanger?: import('./workerThreats').ThreatenedSites;
  isHarvestableResource: (id: number, resource: ResourceComponent) => boolean;
  /** Whether a land unit can stand on this cell — the shore test for fish. */
  isLandCell: (x: number, y: number) => boolean;
  legacyReplay?: boolean;
  findNearestDropOffBuilding: DropOffAssignmentDeps['findNearestDropOffBuilding'];
  // Used only when `requireReachable` is set: a null plan means the villager
  // cannot path to any cell adjacent to the resource (it is boxed in).
  findResourceApproachPlan: (
    villagerId: number,
    resourceId: number,
    activeWorld: GameWorld,
    probe?: 'automatic',
  ) => UnitMovementPlan | null;
  /** The complete static defences of the players `owner` is at war with,
   *  with their effective ranges — what the villager must keep out of. */
  enemyStaticDefences: EnemyStaticDefenceLookup;
  /** The walk from every node to the owner's nearest drop-off of the kind,
   *  as the probe unit walks it; null when the owner has no such drop-off. */
  findDropOffWalkField: (
    activeWorld: GameWorld,
    owner: number,
    kind: EconomyResourceKind,
    probeUnitId: number,
    route?: FoodRoute,
  ) => DropOffWalkField | null;
}

// How far from its drop-off a villager will be sent to gather on its own. Wide
// enough to cover a base's whole resource neighbourhood, short enough that it
// never reaches another player's territory on the maps this game ships.
const HOME_GATHER_RANGE = 24;

export interface AssignNearestResourceOptions {
  // When true, fan out: prefer resources with FEWER than `spreadCap` gatherers.
  preferUnsaturated: boolean;
  spreadCap: number;
  // Reachability-aware reroute: when true, skip any candidate whose approach
  // plan is null (and the `excludeResourceId`), picking the nearest REACHABLE
  // resource instead. Default false → behaviour identical to the legacy inline
  // function (pick the sorted first, no pathfinding). `excludeResourceId` is
  // honoured ONLY under `requireReachable` (its sole caller passes both).
  requireReachable?: boolean;
  excludeResourceId?: number | null;
  /** First step shared by a stalled queue. A preference on bounded safe recovery only. */
  avoidStep?: Position;
  // When true, a node under enemy static defences is never chosen, even when
  // it is all that is left of the kind: the gatherer is parked instead and the
  // outcome says why, so the caller can try another kind first.
  requireSafe?: boolean;
}

/** What an assignment did: work found; nothing of the kind at all (or nothing
 *  reachable); or only nodes under enemy arrows, refused under `requireSafe`. */
export type AssignmentOutcome = 'assigned' | 'none' | 'dangerous-only';

// Assigns `gatherer` (owned by `owner`) to a resource, mutating it in place to
// `to-resource` + the chosen target (or `idle` if none qualifies). The chosen
// target's slot in `gatherTargetCounts` is reserved (count++) so later
// same-tick assignments see it one fuller and spread to the next one.
// A villager holding resources always takes them home (v0.3.162). Assignment
// failing to find work is not a reason to strand a carry: AoE2's villager
// whose bush runs out walks its load to the drop-off, and an idle loaded one
// is production the economy already paid the walk for and cannot spend.
// Measured on `aoe2-prototype`: one AI villager stood idle 211 ticks holding
// a full 10 food while its owner's stockpile never passed 50.
function parkOrDeliver(gatherer: GathererComponent): void {
  gatherer.task = gatherer.carriedAmount > 0 ? 'to-dropoff' : 'idle';
  gatherer.targetResourceId = null;
}

interface Candidate {
  id: number;
  position: Position;
  resource: ResourceComponent;
  priority: number;
  /** The walk from beside this node to the nearest drop-off — the cost a
   *  villager pays on every load. Infinity when no drop-off can reach it. */
  haul: number;
}

export function assignNearestResource(
  deps: GatherAssignmentDeps,
  activeWorld: GameWorld,
  villagerId: number,
  gatherer: GathererComponent,
  owner: number,
  gatherTargetCounts: Map<number, number>,
  options: AssignNearestResourceOptions,
): AssignmentOutcome {
  const villagerPosition = activeWorld.getComponent<Position>(villagerId, 'position');
  if (!villagerPosition) return 'none';
  const gathererUnit = activeWorld.getComponent<UnitComponent>(villagerId, 'unit');
  if (!gathererUnit) return 'none';
  const gathererUnitType = gathererUnit.unitType;

  const { preferUnsaturated, spreadCap } = options;
  const excludeId = options.excludeResourceId ?? null;

  // V4-9: filter inline before allocating wrappers — only resources that pass
  // the type + harvestability + ownership gates get a wrapper.
  const matchingResources: Candidate[] = [];
  for (const id of activeWorld.query('position', 'resource')) {
    const position = activeWorld.getComponent<Position>(id, 'position');
    const resource = activeWorld.getComponent<ResourceComponent>(id, 'resource');
    if (!position || !resource) continue;
    if (!deps.isHarvestableResource(id, resource)) continue;
    if (resource.resourceType === 'sheep' && resource.owner !== null && resource.owner !== owner) continue;
    if (resourceKindToEconomyResource(resource.resourceType) !== gatherer.desiredResource) continue;
    const built = !!activeWorld.getComponent(id, 'building');
    if (!canWorkNode(gathererUnit, resource, position, deps.isLandCell, built, deps.legacyReplay)) continue;
    const priority = gatherPriority(
      resource,
      owner,
      preferUnsaturated && (gatherTargetCounts.get(id) ?? 0) >= spreadCap,
      gatherer.desiredResource === 'food'
        && (position.x - villagerPosition.x) ** 2 + (position.y - villagerPosition.y) ** 2 <= CARRY_ON_RADIUS ** 2,
    );
    matchingResources.push({ id, position, resource, priority, haul: Number.POSITIVE_INFINITY });
  }

  // No matching resource of the desired kind at all → idle, before paying the
  // walk-field lookup below (a maintain-order villager whose kind is fully
  // depleted re-runs assignment twice per tick indefinitely; review
  // 2026-07-02 low finding).
  if (matchingResources.length === 0) {
    parkOrDeliver(gatherer);
    return 'none';
  }

  // Steady-state gather throughput is dominated by the resource↔drop-off
  // ROUND-TRIP (the villager shuttles between them repeatedly), not by the
  // one-time first walk from the villager's current cell. So every candidate
  // carries its HAUL: the true 4-connected walk from beside the node to the
  // nearest drop-off of the kind, read from the walk field (see the header).
  // A villager that goes idle deep in a far forest then picks a node with a
  // short haul and cycles near a drop-off instead of spiralling outward
  // (the grounded AI wood-starvation of 2026-07-02, and the 35-cell hauls of
  // 2026-09-01). Null field — the owner has no drop-off for the kind — leaves
  // every haul Infinity, so the sort falls back to villager distance.
  // A forager and a shore fisher on the same beach can have different
  // return trips. Rank the next load by its source, not a previous catch.
  const kind = gatherer.desiredResource;
  const route = !deps.legacyReplay && kind === 'food' ? foodRoute(activeWorld, villagerId, false) : undefined;
  const walkField = deps.findDropOffWalkField(activeWorld, owner, kind, villagerId, route);
  const shoreField = route === 'land' && matchingResources.some(c => c.resource.resourceType === 'fish')
    ? deps.findDropOffWalkField(activeWorld, owner, kind, villagerId, 'shore')
    : walkField;
  if (walkField || shoreField) {
    for (const candidate of matchingResources) {
      const field = candidate.resource.resourceType === 'fish' ? shoreField : walkField;
      if (field) candidate.haul = field.haulDistance(candidate.position);
    }
  }

  // Enemy static defences. A node under the enemy's arrows leaves the list
  // before distance ever ranks it; it comes back only as the exception, when
  // the kind has no safe node anywhere — and never under `requireSafe`. The
  // `requireReachable` probe below keeps the dangerous nodes as its last
  // resort for the same exception, because "no other REACHABLE node" is what
  // the rule says.
  let candidates: Candidate[] = matchingResources;
  let dangerousFallback: Candidate[] = [];
  // Whether any node of this kind was refused for standing under enemy
  // arrows. Needed as its own flag because "no safe node" and "no safe node
  // this villager can REACH" both have to answer `dangerous-only` — see the
  // return below.
  let refusedForDanger = false;
  const defences = deps.enemyStaticDefences(activeWorld, owner);
  const guarded = gathererUnitType === 'villager' && !gatherer.hasExplicitGatherOrder
    ? deps.worksiteDanger?.(activeWorld, owner) : undefined;
  if (defences.length > 0 || guarded) {
    const safe: Candidate[] = [];
    const dangerous: Candidate[] = [];
    for (const candidate of matchingResources) {
      const exposed = isInsideDefenceReach(candidate.position, defences) || guarded?.(candidate.position);
      (exposed ? dangerous : safe).push(candidate);
    }
    refusedForDanger = dangerous.length > 0;
    if (safe.length > 0) {
      candidates = safe;
      dangerousFallback = options.requireSafe ? [] : dangerous;
    } else if (options.requireSafe) {
      parkOrDeliver(gatherer);
      return 'dangerous-only';
    }
  }

  // Home range. Ranking alone only ORDERS candidates, so once the nodes beside
  // the base are saturated or unreachable the list runs on to the far side of
  // the map: AI villagers were assigned resources forty cells away, walked into
  // the enemy's base, and were killed there — twenty of them over one match,
  // which is what emptied the AI's economy. A villager gathers near home, and
  // the whole map is still available when home has nothing left. Home is a
  // WALK, so a node no drop-off can reach is never home whatever its
  // Manhattan distance — before this, an unreachable tree at Manhattan 8
  // passed the filter and then ranked ahead of every reachable one.
  const everyMatch = candidates;
  let homeCandidates = candidates;
  if (walkField || shoreField) {
    const withinHomeRange = candidates.filter((candidate) => (
      candidate.haul <= HOME_GATHER_RANGE
    ));
    if (withinHomeRange.length > 0) {
      homeCandidates = withinHomeRange;
    }
  }

  // Shared comparator. `rankByHaul` picks the primary distance key: the
  // STEADY-STATE assignment ranks by the haul (round-trip cost); the
  // requireReachable RECOVERY probe ranks by villager proximity — its job is
  // to find SOMETHING reachable within the bounded probe budget, and probing
  // haul-first would let a walled-off pocket of >= MAX_REACHABILITY_PROBES
  // unreachable trees near the base exhaust the cap and starve a villager
  // standing beside a reachable tree (review 2026-07-02 medium finding,
  // refuting repro included). Owner preference and the unsaturated fan-out
  // dominate both orders.
  const compareCandidates = (
    left: Candidate,
    right: Candidate,
    rankByHaul: boolean,
  ): number => {
    // Finish nearby meat before starting a fresh animal. Otherwise prefer
    // the owner's resources, then home neutrals, then the rest.
    if (left.priority !== right.priority) return left.priority - right.priority;
    // Within the same owner tier, when redistributing a stuck villager, push
    // already-saturated resources to the back so it picks an under-subscribed
    // one; saturated resources stay a last resort.
    if (preferUnsaturated) {
      const leftSaturated =
        (gatherTargetCounts.get(left.id) ?? 0) >= spreadCap ? 1 : 0;
      const rightSaturated =
        (gatherTargetCounts.get(right.id) ?? 0) >= spreadCap ? 1 : 0;
      if (leftSaturated !== rightSaturated) {
        return leftSaturated - rightSaturated;
      }
    }
    if (rankByHaul && left.haul !== right.haul) {
      // Primary distance: the haul. A reachable node always precedes an
      // unreachable one (Infinity); two Infinities compare equal — no
      // drop-off, or neither reachable — and fall through to villager
      // distance, the legacy order.
      return left.haul - right.haul;
    }
    // Villager first-trip distance, then id for a stable deterministic order.
    const leftDistance = manhattanDistance(left.position, villagerPosition);
    const rightDistance = manhattanDistance(right.position, villagerPosition);
    if (leftDistance !== rightDistance) {
      return leftDistance - rightDistance;
    }
    return left.id - right.id;
  };

  const ranked = [...homeCandidates].sort((l, r) => compareCandidates(l, r, true));

  // Pick the target. Default: the sorted first. With `requireReachable`: probe
  // candidates in VILLAGER-proximity order (the pre-locality legacy order — see
  // the comparator memo), skipping the excluded id, and pick the first that is
  // actually reachable (non-null approach plan) — so an unreachable resource is
  // skipped in favour of a reachable one. The probe count is capped
  // (MAX_REACHABILITY_PROBES) so a fully-boxed villager does a BOUNDED amount of
  // pathfinding per tick. Pathfinding (and the extra re-sort) runs ONLY on this
  // requireReachable recovery path, never on the hot default path.
  let target: Candidate | undefined;
  if (options.requireReachable) {
    // Both safe passes can leave a blocked queue. Dangerous fallback
    // occurs only when requireSafe is false and keeps its usual ordering.
    const avoid = options.requireSafe ? options.avoidStep : undefined;
    const probeFrom = (candidates: readonly Candidate[]): Candidate | undefined => {
      const probeOrder = [...candidates].sort((l, r) => compareCandidates(l, r, false));
      let firstReachable: Candidate | undefined;
      let probes = 0;
      for (const candidate of probeOrder) {
        if (candidate.id === excludeId) continue;
        if (probes >= MAX_REACHABILITY_PROBES) break;
        probes += 1;
        const plan = deps.findResourceApproachPlan(villagerId, candidate.id, activeWorld);
        if (!plan) continue;
        if (!avoid) return candidate;
        firstReachable ??= candidate;
        if (plan.nextStep.x === avoid.x && plan.nextStep.y === avoid.y) continue;
        if (candidate === firstReachable) return candidate;
        // Changing trees in the same queue buys no progress. Within the
        // existing probe budget prefer other work only if it is no farther,
        // has room and costs no more to carry home.
        if ((gatherTargetCounts.get(candidate.id) ?? 0) >= spreadCap || candidate.haul > firstReachable.haul) continue;
        if (manhattanDistance(candidate.position, villagerPosition)
          > manhattanDistance(firstReachable.position, villagerPosition)) continue;
        if (candidate.resource.baseOwner !== null && candidate.resource.baseOwner !== owner) continue;
        return candidate;
      }
      return firstReachable;
    };
    // Home first. Widening only when nothing at home can be reached is what
    // keeps a villager beside a reachable resource from starving behind a
    // walled pocket next to its drop-off, without turning the ordinary
    // fan-out into a walk across the map. The nodes under enemy arrows come
    // last of all, and only when no safe node of the kind can be reached.
    target = probeFrom(homeCandidates)
      ?? (homeCandidates.length === everyMatch.length ? undefined : probeFrom(everyMatch))
      ?? (dangerousFallback.length === 0 ? undefined : probeFrom(dangerousFallback));
  } else {
    target = ranked[0];
  }

  if (!target) {
    parkOrDeliver(gatherer);
    // Under `requireSafe` the safe nodes may exist and simply be unreachable
    // — a walled pocket, the case the probe above was built for. That is
    // still "no safe work of this kind", so it must answer `dangerous-only`
    // and not `none`: `assignIdleGatherer`'s second pass revisits only the
    // kinds that said `dangerous-only`, so answering `none` here would hide
    // this kind's reachable-but-dangerous nodes for good and could leave the
    // villager with no work at all.
    return options.requireSafe && refusedForDanger ? 'dangerous-only' : 'none';
  }

  // Only a proven last resort spends the trip. In particular a blocked
  // candidate in the bounded reachability probe reserves nothing.
  if (deps.lastResort && !options.requireSafe && refusedForDanger && gathererUnitType === 'villager'
      && !gatherer.hasExplicitGatherOrder && isInsideDefenceReach(target.position, defences)
      && !deps.lastResort.claim(activeWorld, owner, villagerId, defences)) {
    parkOrDeliver(gatherer);
    return 'none';
  }

  // Reserve the chosen resource so other villagers assigned later THIS tick
  // already see it one fuller and spread to the next one.
  gatherTargetCounts.set(target.id, (gatherTargetCounts.get(target.id) ?? 0) + 1);
  setResourceOccupation(activeWorld, villagerId, gatherer.desiredResource);
  gatherer.task = 'to-resource';
  gatherer.targetResourceId = target.id;
  // A hint only: the deposit leg re-resolves the drop-off from the carrier's
  // live position the tick its load fills, before anything reads this.
  gatherer.dropOffBuildingId = deps.findNearestDropOffBuilding(
    activeWorld,
    owner,
    gatherer.desiredResource,
    target.position,
    undefined,
    route === 'land' && target.resource.resourceType === 'fish' ? 'shore' : route,
  );
  gatherer.gatherProgressTicks = 0;
  return 'assigned';
}
