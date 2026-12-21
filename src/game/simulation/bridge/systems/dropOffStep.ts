// One tick of a villager carrying resources back to a drop-off. Extracted from
// ./villagerEconomySystem.ts for the 500-LOC budget: it is the only branch of
// that loop that reasons about the DEPOSIT rather than about the resource, and
// it carries its own reachability-reroute machinery.
//
// The delivery walk follows the drop-off WALK FIELD (2026-09-05, register
// entry 2026-09-01). It used to pick the Manhattan-nearest drop-off and then
// the first ring cell of it an A* could reach, in Manhattan order — so on
// Nomad a loaded villager at (14,14) was handed a 27-step loop around its base
// to the Manhattan-nearest ring cell while its neighbour at (15,14) got the
// 10-step route to the next ring cell THROUGH (14,14), and fourteen carriers
// shuffled into each other for 21,000 ticks. Descending the field gives every
// carrier the true shortest route to the walk-nearest ring cell of the
// walk-nearest drop-off, and every carrier on a cell the same route, with no
// per-carrier search at all. The A*-and-reroute path below is now the
// fallback for a carrier standing off the field: boxed in, or with no
// drop-off at all.

import type { Position } from 'civ-engine';

import { foodRoute, type FoodRoute } from '../dropOffBuildings';
import { queuedDepotIsNext } from '../queuedOrderRules';
import { requestedDropOff } from '../manualDelivery';
import { depositLoad } from '../depositLoad';
import type { AiState } from '../../ai';
import type { EconomyResourceKind, GathererComponent, UnitComponent } from '../../types';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import type { GameWorld } from '../pureHelpers';
import type { UnitMovementPlan } from '../movementTypes';
import type { DropOffWalkField } from '../dropOffWalkField';
import {
  findReachableDropOff,
  waitingForDropOffRetry,
  type DropOffAssignmentDeps,
} from '../villagerDropOffAssignment';

export interface DropOffStepContext {
  world: GameWorld;
  accessor: BridgeStateAccessor;
  popQueuedEntityOrder?: (id: number) => boolean;
  id: number;
  unit: UnitComponent;
  gatherer: GathererComponent;
  position: Position;
  aiStates: ReadonlyMap<number, AiState>;
  stuckMap: Map<number, number>;
  setStuck: (id: number, tick: number) => void;
  clearStuck: (id: number) => void;
  dropOffDeps: DropOffAssignmentDeps;
  legacyReplay?: boolean;
  findNearestDropOffBuilding: DropOffAssignmentDeps['findNearestDropOffBuilding'];
  findBuildingApproachPlan: (
    unitId: number,
    buildingId: number,
    range: number,
    world: GameWorld,
  ) => UnitMovementPlan | null;
  /** The walk field for the carried kind (dropOffWalkField.ts); null when
   *  the owner has no drop-off for it. */
  findDropOffWalkField: (
    world: GameWorld,
    owner: number,
    kind: EconomyResourceKind,
    probeUnitId: number,
    route?: FoodRoute,
  ) => DropOffWalkField | null;
  isUnitAtTarget: (unitId: number, target: Position, world: GameWorld) => boolean;
  moveUnitOneSubgridStep: (unitId: number, step: Position, world: GameWorld) => void;
  ensurePlayerScoreCounters: (owner: number) => { resourcesGathered: number };
}

  export function runDropOffStep(ctx: DropOffStepContext): 'handled' | 'continue' {
  const {
    world: activeWorld,
    accessor,
    id,
    unit,
    gatherer,
    position,
    aiStates,
    stuckMap,
    setStuck,
    clearStuck,
    dropOffDeps,
    findNearestDropOffBuilding,
    findBuildingApproachPlan,
    findDropOffWalkField,
    isUnitAtTarget,
    moveUnitOneSubgridStep,
    ensurePlayerScoreCounters,
  } = ctx;
  {
    const carriedResource = gatherer.carriedResource;
    if (carriedResource === null || gatherer.carriedAmount <= 0) {
      gatherer.task = 'idle';
      gatherer.carriedAmount = 0;
      gatherer.carriedResource = null;
      if (gatherer.shoreCatch) delete gatherer.shoreCatch;
      clearStuck(id);
      return 'handled';
    }

    const stuckSince = stuckMap.get(id);
    if (waitingForDropOffRetry(stuckSince, activeWorld.tick)) {
      return 'handled';
    }

    const route = !ctx.legacyReplay && carriedResource === 'food' ? foodRoute(activeWorld, id) : undefined;
    const requested = gatherer.delivery ? requestedDropOff(ctx, unit.owner, carriedResource, gatherer, route) : null;
    const chosen = requested !== null ? findBuildingApproachPlan(id, requested, 1, activeWorld) : null;
    if (gatherer.delivery && !chosen) delete gatherer.delivery;

    // Hot path: down the walk field — the true shortest route to the
    // walk-nearest ring cell of the walk-nearest drop-off (see the header).
    const descent = chosen ? null : findDropOffWalkField(activeWorld, unit.owner, carriedResource, id, route)
      ?.descendFrom(position) ?? null;
    let dropOffBuildingId: number | null = chosen ? requested : descent?.dropOffId ?? null;
    let dropOffPlan: UnitMovementPlan | null = descent
      ? { destination: descent.destination, nextStep: descent.nextStep }
      : chosen;

    if (!descent && !chosen) {
      // Off the field: the legacy search. Nearest drop-off by Manhattan
      // distance, then its approach plan.
      const nearestId = findNearestDropOffBuilding(activeWorld, unit.owner, carriedResource, position, undefined, route);
      dropOffBuildingId = nearestId;
      dropOffPlan = nearestId === null ? null : findBuildingApproachPlan(id, nearestId, 1, activeWorld);

      // Reachability reroute (recovery path only): if the nearest drop-off
      // is unreachable AND the villager has been stuck a full retry interval
      // on it (stuckSince set → a retry, not the first block), look past it
      // for the nearest REACHABLE drop-off so a persistently boxed-in
      // villager isn't latched forever (AI-vs-AI grounding regression — the
      // symmetric twin of the v0.1.47 resource reroute). Transient blocking
      // (< one interval) still just waits → hot path byte-identical.
      if (!dropOffPlan && stuckSince !== undefined) {
        const reachable = findReachableDropOff(
          dropOffDeps, activeWorld, unit.owner, carriedResource, id, position, route,
        );
        if (reachable) {
          dropOffBuildingId = reachable.buildingId;
          dropOffPlan = reachable.plan;
        }
      }
    }
    gatherer.dropOffBuildingId = dropOffBuildingId;

    if (!dropOffPlan) {
      if (!ctx.legacyReplay && dropOffBuildingId === null && ctx.popQueuedEntityOrder
          && queuedDepotIsNext(activeWorld, accessor, id, carriedResource, route)
          && ctx.popQueuedEntityOrder(id)) {
        clearStuck(id);
        return 'handled';
      }
      setStuck(id, activeWorld.tick);
    } else if (isUnitAtTarget(id, dropOffPlan.destination, activeWorld)) {
      depositLoad(accessor, unit.owner, gatherer, aiStates.get(unit.owner), ensurePlayerScoreCounters);
      if (gatherer.delivery) delete gatherer.delivery;
      gatherer.task = 'idle';
      // A gatherer under an order remembers its node across the delivery: the
      // human player's villager goes back to it (work 131, as DE's does), and
      // the computer re-tasks its own on this same tick whatever it holds.
      if (!gatherer.hasExplicitGatherOrder) gatherer.targetResourceId = null;
      gatherer.gatherProgressTicks = 0;
      clearStuck(id);
    } else {
      // SOLVED 2026-08-20, and NOT here — three attempts in this loop failed
      // because the defect was never in it. A movement plan existing is not the
      // same as the step landing, and the refusals were coming from traffic
      // arbitration: every wedged carrier was told to wait on every tick, by
      // `movementTrafficOps`, forever. Three separate rules there each admitted
      // nobody in a head-on jam (see that file). A single-step `setStuck`,
      // a consecutive-miss count and `resolveArrivalRedirect` all failed
      // here because none of them changed traffic arbitration.
      //
      // The lead they left behind was wrong: four carriers appearing to share
      // one fine transform read as broken slot allocation, and slot allocation
      // was fine. What made them look identical is that none of them had moved.
      // The instrument to reach for first is a per-unit count of the traffic
      // DECISION, not the transform.
      clearStuck(id);
      moveUnitOneSubgridStep(id, dropOffPlan.nextStep, activeWorld);
    }
  }
  return 'continue';
}
