// The `to-resource` leg of the gatherer state machine, extracted from
// villagerEconomySystem to keep that file inside the 500-line budget. It owns
// every way a walk to a resource can end: the target went away, the target
// cannot be reached, the villager arrived, or it takes one more step.

import type { Position } from 'civ-engine';

import type {
  GathererComponent,
  ResourceComponent,
  UnitComponent,
  UnitTransformComponent,
} from '../../types';
import type { GameWorld } from '../pureHelpers';
import type { UnitMovementPlan } from '../movementTypes';
import type { AssignmentOutcome, AssignNearestResourceOptions } from '../villagerGatherAssignment';
import { assignIdleGatherer, shouldRetryReachability } from '../idleGatherAssignment';
import type { EnemyStaticDefenceLookup } from '../enemyDefenceRange';
import { retargetOutOfEnemyDefence } from '../enemyDefenceRetarget';
import { trafficProgressClock } from '../movementTrafficElection';
import { GATHER_APPROACH_BUDGET_TICKS } from './gatherApproachBudget';
import { endGatherOrder, workedByAnother } from '../gatherCarryOn';

// Wood/gather gridlock fix (campaign-4): villagers piled onto ONE nearest tree
// (14/18 stuck) and to-resource had no give-up path, jamming forever. Fix: a
// villager stuck walking to an OVER-SUBSCRIBED resource for
// GATHER_APPROACH_BUDGET_TICKS reassigns to the nearest UNsaturated resource
// (fan-out). Surgical — normal idle→assign stays nearest-first (AI economy
// untouched); the approach timer reuses gatherProgressTicks (no new save state).
//
// The COMPUTER's spread only (work 145). It is the computer tasking its own
// villagers, not a rule of the node: DE names a worker limit for the Farm
// alone, so the human player's group walks on to the node it was ordered onto
// however many share it. After 600 ticks without changing cells it tries
// nearby work. Until work 145 a player's group ordered onto a
// node more than 32 tiles away was split here, all but two of it carried on.
export const MAX_GATHERERS_PER_RESOURCE = 2;
// The fan-out budget lives in gatherApproachBudget.ts, expressed in TILES so
// it tracks the movement clock: a flat 80 ticks was ~40 tiles under the old
// clock and only 6.4 under §12.4.2, which made villagers abandon ordinary
// walks just before arriving.
// The over-subscription timeout above only rescues a villager that is queueing
// behind others. A villager walking ALONE to a target it never reaches waited
// forever, because "a long walk to an uncontended resource is NOT abandoned"
// was written for a legitimately distant tree — and a blocked one looks exactly
// the same from here. Measured on the default map: the AI's whole economy froze
// at around tick 6000 with every villager holding a target it never arrived at,
// several of them marching forty cells toward the OTHER player's berries.
//
// Computer gatherers and historical recordings time the entire approach.
// For the player's workers the same limit measures a continuous wait in
// one cell. At base speed a villager can cover only 48 tiles in a minute.
const GATHER_UNREACHABLE_TIMEOUT_TICKS = 600;

export interface ToResourceStepDeps {
  legacyReplay?: boolean;
  legacyTraffic?: boolean;
  pinSheepOnArrival?: (id: number) => void;
  /** v0.3.141: drops the explicit-gather flag when a shift-queued chain
   *  waits and the walked-to target turns out to be dead (a co-gatherer
   *  landed the last swing while this villager was still walking). */
  endExplicitOrderIfChained: (id: number, gatherer: GathererComponent) => void;
  popQueuedEntityOrder: (id: number) => boolean;
  activeWorld: GameWorld;
  id: number;
  unit: UnitComponent;
  gatherer: GathererComponent;
  gatherTargetCounts: Map<number, number>;
  findResourceApproachPlan: (
    villagerId: number,
    resourceId: number,
    activeWorld: GameWorld,
  ) => UnitMovementPlan | null;
  isHarvestableResource: (id: number, resource: ResourceComponent) => boolean;
  isUnitAtTarget: (unitId: number, target: Position, activeWorld: GameWorld) => boolean;
  moveUnitOneSubgridStep: (
    entityId: number,
    nextStep: Position,
    activeWorld?: GameWorld,
    stepPerTick?: number,
  ) => void;
  assignResource: (
    activeWorld: GameWorld,
    villagerId: number,
    gatherer: GathererComponent,
    owner: number,
    gatherTargetCounts: Map<number, number>,
    options: AssignNearestResourceOptions,
  ) => AssignmentOutcome;
  /** The enemy's complete static defences, cached per tick (§6.4). */
  enemyStaticDefences: EnemyStaticDefenceLookup;
  /** The human player's villager (work 131): carried on from the node it
   *  cannot work, to the same kind within reach — true when it now holds a
   *  new node. Null for the computer's gatherers, which the reroutes below
   *  re-task as before. */
  playerCarryOn: ((fromId: number) => boolean) | null;
}

// The traffic arbiter already records continuous attempts in one cell.
function ticksInCell({ activeWorld, id }: ToResourceStepDeps): number | undefined {
  const position = activeWorld.getComponent<Position>(id, 'position');
  const transform = activeWorld.getComponent<UnitTransformComponent>(id, 'unitTransform');
  if (!position || !transform) return undefined;
  const since = trafficProgressClock(transform, position, activeWorld.tick);
  return since === undefined ? undefined : activeWorld.tick - since;
}

function stalledStep(deps: ToResourceStepDeps, next: Position): Position | undefined {
  if (deps.legacyReplay || deps.unit.unitType !== 'villager' || deps.gatherer.hasExplicitGatherOrder) return undefined;
  return (ticksInCell(deps) ?? 0) >= GATHER_APPROACH_BUDGET_TICKS ? next : undefined;
}

// A new fishing spot may be through the same narrow passage. Skipping one
// movement request at every 400 or 600 tick review resets the queue clock
// before the worker can ever qualify for relief at 750.
function continueQueuedStep(deps: ToResourceStepDeps, previous: number | null, step: Position): void {
  const { activeWorld, id, gatherer } = deps;
  if (deps.legacyReplay || gatherer.task !== 'to-resource' || gatherer.targetResourceId === null) return;
  if (gatherer.targetResourceId !== previous) {
    const plan = deps.findResourceApproachPlan(id, gatherer.targetResourceId, activeWorld);
    if (!plan || deps.isUnitAtTarget(id, plan.destination, activeWorld)) return;
    if (plan.nextStep.x !== step.x || plan.nextStep.y !== step.y) {
      // A computer worker can alternate woodlines at each review. Keep
      // asking in this cell, but only for the newly validated direction.
      if (deps.legacyTraffic || deps.playerCarryOn || gatherer.hasExplicitGatherOrder
        || deps.unit.unitType !== 'villager' || previous === null) return;
      const last = activeWorld.getComponent<UnitTransformComponent>(id, 'unitTransform');
      if (last?.trafficAttemptTick !== activeWorld.tick - 1
        || last.trafficIntentKey !== `gather:resource:${previous}` || !ticksInCell(deps)) return;
      step = plan.nextStep;
    }
  }
  deps.moveUnitOneSubgridStep(id, step, activeWorld);
}

export function runToResourceStep(deps: ToResourceStepDeps): 'started-order' | void {
  const {
    activeWorld,
    id,
    unit,
    gatherer,
    gatherTargetCounts,
    findResourceApproachPlan,
    isHarvestableResource,
    endExplicitOrderIfChained,
    isUnitAtTarget,
    moveUnitOneSubgridStep,
    assignResource,
    enemyStaticDefences,
    playerCarryOn,
  } = deps;
        const targetResource = gatherer.targetResourceId === null
          ? null
          : activeWorld.getComponent<ResourceComponent>(gatherer.targetResourceId, 'resource');
        // Walking into enemy arrows — a target that was safe when assigned,
        // or one from before the rule — turns around for a safe node of the
        // same kind on its next probe tick (§6.4). Nothing safe of the kind
        // leaves the walk exactly as it was: the exception, not a stall.
        const targetPosition = gatherer.targetResourceId === null
          ? null
          : activeWorld.getComponent<Position>(gatherer.targetResourceId, 'position');
        if (targetResource && targetPosition && retargetOutOfEnemyDefence({
          activeWorld, id, owner: unit.owner, gatherer, gatherTargetCounts, targetPosition,
          enemyDefences: enemyStaticDefences(activeWorld, unit.owner),
          spreadCap: MAX_GATHERERS_PER_RESOURCE, assignResource,
        })) {
          return;
        }
        const resourceApproachPlan = gatherer.targetResourceId === null
          ? null
          : findResourceApproachPlan(id, gatherer.targetResourceId, activeWorld);

        if (
          !targetResource
          || !isHarvestableResource(gatherer.targetResourceId ?? -1, targetResource)
        ) {
          gatherer.task = gatherer.carriedAmount > 0 ? 'to-dropoff' : 'idle';
          gatherer.targetResourceId = null;
          endExplicitOrderIfChained(id, gatherer);
        } else if (!resourceApproachPlan) {
          // Unreachable target (campaign-11 gridlock): the resource exists and
          // is harvestable, but every approach cell is blocked (e.g. a sheep
          // boxed in by berries + buildings), so there is no path to it.
          // Pre-fix this fell to `idle`, then the bottom-of-loop idle→assign
          // re-picked the same nearest unreachable resource every tick —
          // never trying the reachable resources, so food income stayed 0.
          if (playerCarryOn) {
            // The human player's villager keeps its trade and its patch (work
            // 131): on its probe tick it carries on to a reachable node of the
            // same kind near this one, with whatever it holds, or its order
            // ends — an interior tree clicked in a woodline is worked from the
            // woodline's edge, a walled-in bush never becomes a fish.
            const unreachableTarget = gatherer.targetResourceId;
            if (unreachableTarget !== null && shouldRetryReachability(activeWorld.tick, id)) {
              gatherTargetCounts.set(
                unreachableTarget,
                Math.max(0, (gatherTargetCounts.get(unreachableTarget) ?? 1) - 1),
              );
              if (!playerCarryOn(unreachableTarget)) endGatherOrder(gatherer);
            }
          } else if (gatherer.carriedAmount > 0) {
            // Deposit a carry first (mirrors the depleted/gone branch above —
            // a villager CAN reach `to-resource` carrying, via an explicit
            // gather order issued mid-carry); the next idle→assign reroutes
            // from empty.
            gatherer.task = 'to-dropoff';
            gatherer.targetResourceId = null;
          } else {
            // Re-target the nearest REACHABLE resource, excluding this one, so
            // the villager falls through to a gatherable resource. Release the
            // slot first so the count stays honest; the reachability scan is
            // bounded (MAX_REACHABILITY_PROBES) and also skips any OTHER
            // unreachable candidate. If no resource of this kind is reachable
            // at all (a genuinely fully-boxed villager — pathological: it
            // would need every nearby resource walled off), the assignment
            // leaves it idle. The bottom idle→assign re-arms this branch next
            // tick, but the bounded probe count caps the per-tick pathfinding
            // cost so it never scans the whole map.
            const unreachableTarget = gatherer.targetResourceId;
            if (unreachableTarget !== null) {
              gatherTargetCounts.set(
                unreachableTarget,
                Math.max(0, (gatherTargetCounts.get(unreachableTarget) ?? 1) - 1),
              );
            }
            if (shouldRetryReachability(activeWorld.tick, id)) {
              // Fall through to another KIND when nothing of this one can be
              // reached. Without that, a villager whose only food is
              // unreachable was left idle here and the idle→assign at the top
              // of the loop — which does not check reachability — handed the
              // same resource straight back next tick: six of the AI's
              // villagers held one marooned sheep for the last thirteen
              // thousand ticks of a 30000-tick match while its wood sat at
              // nineteen. The kind fallback is the same one an idle gatherer
              // already uses, and it runs on the staggered probe tick only,
              // so the bounded pathfinding cost is unchanged.
              assignIdleGatherer(gatherer, (safeOnly) => (
                assignResource(activeWorld, id, gatherer, unit.owner, gatherTargetCounts, {
                  preferUnsaturated: true,
                  spreadCap: MAX_GATHERERS_PER_RESOURCE,
                  requireReachable: true,
                  excludeResourceId: unreachableTarget,
                  requireSafe: safeOnly,
                })
              ));
            }
          }
        } else if (isUnitAtTarget(id, resourceApproachPlan.destination, activeWorld)) {
          // A Farm takes one villager (DE string 26149, "Only one Villager may
          // work a Farm at a time"; work 145). The human player's villager that
          // arrives at a Farm another villager works takes a free Farm close
          // by, or with none stands idle. The computer's farmers are as before:
          // holding them to one a Farm moved two self-play gates (plan 145).
          const site = gatherer.targetResourceId;
          const trap = site !== null && targetResource.resourceType === 'fish' && !!activeWorld.getComponent(site, 'building');
          if (playerCarryOn && site !== null && (trap || targetResource.resourceType === 'farm')
            && workedByAnother(activeWorld, site, id, trap)) {
            gatherTargetCounts.set(site, Math.max(0, (gatherTargetCounts.get(site) ?? 1) - 1));
            gatherer.gatherProgressTicks = 0;
            if (!playerCarryOn(site)) endGatherOrder(gatherer);
            return;
          }
          gatherer.task = 'gathering';
          gatherer.gatherProgressTicks = 0;
          if (targetResource.resourceType === 'sheep' && gatherer.targetResourceId !== null) {
            deps.pinSheepOnArrival?.(gatherer.targetResourceId);
          }
        } else {
          // The same timer counts approach attempts before the first
          // pickup. Check the movement clock only at the limit. Include
          // this attempt, and never charge a wait from a previous order.
          gatherer.gatherProgressTicks += 1;
          if (playerCarryOn && !deps.legacyReplay && gatherer.gatherProgressTicks >= GATHER_UNREACHABLE_TIMEOUT_TICKS) {
            const waited = ticksInCell(deps);
            if (waited !== undefined) gatherer.gatherProgressTicks = Math.min(gatherer.gatherProgressTicks, waited + 1);
          }
          const overSubscribed =
            (gatherTargetCounts.get(gatherer.targetResourceId ?? -1) ?? 0)
            > MAX_GATHERERS_PER_RESOURCE;
          const givenUp =
            gatherer.gatherProgressTicks >= GATHER_UNREACHABLE_TIMEOUT_TICKS;
          if (givenUp) {
            // Give up on THIS target and take the nearest one we can prove a
            // path to. Excluding the old target is what stops it being picked
            // straight back.
            const abandoned = gatherer.targetResourceId;
            if (abandoned !== null) {
              gatherTargetCounts.set(
                abandoned,
                Math.max(0, (gatherTargetCounts.get(abandoned) ?? 1) - 1),
              );
            }
            gatherer.gatherProgressTicks = 0;
            if (playerCarryOn) {
              // A queued mine can be through the same passage too.
              // Start at most one order and never before a loaded trip.
              if (abandoned !== null && playerCarryOn(abandoned)) {
                continueQueuedStep(deps, abandoned, resourceApproachPlan.nextStep);
                return;
              }
              endGatherOrder(gatherer);
              if (deps.legacyReplay || gatherer.carriedAmount > 0 || !deps.popQueuedEntityOrder(id)) return;
              continueQueuedStep(deps, abandoned, resourceApproachPlan.nextStep);
              return 'started-order';
            }
            const avoidStep = stalledStep(deps, resourceApproachPlan.nextStep);
            // Same safe-first walk as the unreachable-target branch above: a
            // give-up is an automatic re-assignment, and an automatic
            // re-assignment takes safe work of any kind before it accepts a
            // node under enemy arrows (§6.4).
            assignIdleGatherer(gatherer, (safeOnly) => (
              assignResource(activeWorld, id, gatherer, unit.owner, gatherTargetCounts, {
                preferUnsaturated: true,
                spreadCap: MAX_GATHERERS_PER_RESOURCE,
                requireReachable: true,
                avoidStep,
                excludeResourceId: abandoned,
                requireSafe: safeOnly,
              })
            ));
            continueQueuedStep(deps, abandoned, resourceApproachPlan.nextStep);
          } else if (
            !playerCarryOn
            && overSubscribed
            && gatherer.gatherProgressTicks >= GATHER_APPROACH_BUDGET_TICKS
          ) {
            // Reservation MOVE: release this villager's slot on the
            // over-subscribed target BEFORE reassigning. Once the excess
            // has left, the target is no longer over-subscribed, so the
            // remaining (within-cap) gatherers stay put — only the extras
            // redistribute (Codex gather-stall iter-1 MEDIUM).
            const previousTarget = gatherer.targetResourceId;
            if (previousTarget !== null) {
              gatherTargetCounts.set(
                previousTarget,
                Math.max(0, (gatherTargetCounts.get(previousTarget) ?? 1) - 1),
              );
            }
            const previousTask = gatherer.task;
            gatherer.gatherProgressTicks = 0;
            // The FIFTH automatic-assignment site, and the only one that must
            // not change the villager's resource KIND: it is redistributing
            // within one kind, and swapping the kind here would fight the AI's
            // allocation. So instead of the cross-kind walk it refuses a
            // dangerous node outright (§6.4) and stays where it is — a
            // crowded safe node beats an empty one under enemy arrows, and
            // the villager's next ordinary decision takes the kind walk.
            const outcome = assignResource(
              activeWorld, id, gatherer, unit.owner, gatherTargetCounts,
              {
                preferUnsaturated: true,
                spreadCap: MAX_GATHERERS_PER_RESOURCE,
                requireSafe: true,
              },
            );
            if (outcome === 'dangerous-only') {
              gatherer.task = previousTask;
              gatherer.targetResourceId = previousTarget;
              // The approach clock stays reset, exactly as on a SUCCESSFUL
              // redistribution: restoring it would leave the villager over
              // the budget and re-attempting this whole assignment on every
              // tick for as long as its kind has nothing safe left.
              if (previousTarget !== null) {
                gatherTargetCounts.set(
                  previousTarget,
                  (gatherTargetCounts.get(previousTarget) ?? 0) + 1,
                );
              }
            }
            continueQueuedStep(deps, previousTarget, resourceApproachPlan.nextStep);
          } else {
            moveUnitOneSubgridStep(id, resourceApproachPlan.nextStep, activeWorld);
          }
        }
}
