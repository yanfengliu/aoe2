/**
 * Pure activity-derivation helpers for the selection panel.
 *
 * All functions are side-effect-free. They accept an explicit `sources` bag
 * instead of closing over bridge scope, making them independently testable
 * and preventing accidental coupling to the bridge's mutable state.
 */

import { progressingEntryIndex, atPopulationLimit, waitingAtExit } from './productionProgress';
import { standingTree, treeIsFalling } from './treeFelling';
import { isMonasticUnit } from './monasticUnits';
import type { EntityRef, World } from 'civ-engine';
import type { PatrolRoute } from './patrolRoute';

import { resourceKindToEconomyResource } from './prototypeEconomyRules';
import { MONK_FAITH_MAX } from './bridge/bridgeConstants';
import type {
  BuildingComponent,
  GathererComponent,
  PopulationState,
  ProductionQueueEntry,
  ResourceComponent,
  UnitComponent,
} from './types';
import type {
  ConstructionState,
  MonkTask,
  TrebuchetPackState,
  UnitCommand,
} from './createSimulationBridge';

import { activityPriority, type ActivityPayload, type ActivityTarget, type ActivityVerb } from './activityTypes';
export type { ActivityPayload, ActivityTarget } from './activityTypes';

export interface SelectionActivitySources {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  world: World<any, any, any>;
  humanPlayerId: number;
  unitCommands: Map<number, UnitCommand>;
  patrolRoutes: ReadonlyMap<number, PatrolRoute>;
  monkTasks: Map<number, MonkTask>;
  /** Monk faith, monkId -> current. Absent means full (see monkFaithCodec). */
  monkFaith: Map<number, number>;
  monkCarriedRelic: Map<number, number>;
  trebuchetPackStates: Map<number, TrebuchetPackState>;
  productionQueues: Map<number, ProductionQueueEntry[]>;
  constructionStates: Map<number, ConstructionState>;
  getCurrentEntityId: (ref: EntityRef) => number | null;
}

// ─── Private helper ────────────────────────────────────────────────────────

function resolveTargetEntityRef(
  sources: SelectionActivitySources,
  ref: EntityRef | undefined,
): ActivityTarget | null {
  if (!ref) return null;
  const id = sources.getCurrentEntityId(ref);
  if (id === null) return null;
  const unit = sources.world.getComponent<UnitComponent>(id, 'unit');
  if (unit) return { kind: 'unit', type: unit.unitType };
  const building = sources.world.getComponent<BuildingComponent>(id, 'building');
  if (building) return { kind: 'building', type: building.buildingType };
  const resource = sources.world.getComponent<ResourceComponent>(id, 'resource');
  if (resource) return { kind: 'resource', type: resource.resourceType };
  return null;
}

// An active order must never fall through to the idle state. Keeping
// this switch exhaustive catches new command kinds during type checking.
function orderActivity(sources: SelectionActivitySources, id: number, cmd: UnitCommand): ActivityPayload {
  switch (cmd.type) {
    case 'move':
      return { verb: 'moving', target: null };
    case 'attack-move':
      // A patrol uses an attack-move for each leg. An actual encounter has
      // an attack command and should still name its target.
      return { verb: sources.patrolRoutes.has(id) ? 'patrolling' : 'attack move', target: null };
    case 'attack-ground':
      return { verb: 'attacking ground', target: null };
    case 'attack':
      return { verb: 'attacking', target: resolveTargetEntityRef(sources, cmd.targetEntityRef) };
    case 'build':
      return { verb: 'building', target: resolveTargetEntityRef(sources, cmd.buildingRef) };
    case 'repair':
      return { verb: 'repairing', target: resolveTargetEntityRef(sources, cmd.buildingRef ?? cmd.targetEntityRef) };
    case 'garrison':
      return { verb: 'garrisoning', target: resolveTargetEntityRef(sources, cmd.buildingRef ?? cmd.targetEntityRef) };
    case 'trade':
      return { verb: 'trading', target: resolveTargetEntityRef(sources, cmd.buildingRef) };
  }
}

// ─── Public API ────────────────────────────────────────────────────────────

export function computeUnitActivity(
  sources: SelectionActivitySources,
  id: number,
  unit: UnitComponent,
): ActivityPayload {
  // A monk below full faith is RESTING, and that outranks whatever task it is
  // holding: a monk standing next to the enemy it cannot convert yet would
  // otherwise report "Converting" while nothing happens (spec §12).
  if (
    isMonasticUnit(unit.unitType)
    && (sources.monkFaith.get(id) ?? MONK_FAITH_MAX) < MONK_FAITH_MAX
  ) {
    return { verb: 'resting', target: null };
  }
  const monkTask = sources.monkTasks.get(id);
  if (monkTask) {
    switch (monkTask.kind) {
      case 'heal': {
        const target = resolveTargetEntityRef(sources, monkTask.targetEntityRef);
        return { verb: 'healing', target };
      }
      case 'convert': {
        const target = resolveTargetEntityRef(sources, monkTask.targetEntityRef);
        return { verb: 'converting', target };
      }
      case 'pickup':
        return { verb: 'retrieving', target: null };
      case 'deposit':
        return { verb: 'carrying', target: null };
    }
  }

  const treb = sources.trebuchetPackStates.get(id);
  if (treb && treb.transitionTicksRemaining > 0) {
    return treb.packed
      ? { verb: 'unpacking', target: null }
      : { verb: 'packing', target: null };
  }

  const cmd = sources.unitCommands.get(id);
  if (cmd) return orderActivity(sources, id, cmd);

  // A monk that has picked up a relic but has no current task or active
  // command is still "carrying" the relic — surface that state instead of
  // falling through to 'idle'. Phase 1B monk.contextAtEntity: the bridge
  // facade queues the deposit command instead of mutating monkTasks
  // synchronously, so HUD-time activity reads see the carry state alone
  // until the handler runs at the start of the next step. Positioned
  // AFTER unitCommands so an active move order on a carrying monk still
  // wins ('moving') — the player's explicit intent takes precedence over
  // the passive carry state.
  if (sources.monkCarriedRelic.has(id)) {
    return { verb: 'carrying', target: null };
  }

  // Both kinds of gatherer keep their task after the walk order clears.
  if (unit.unitType === 'villager' || unit.unitType === 'fishing-ship') {
    const gatherer = sources.world.getComponent<GathererComponent>(id, 'gatherer');
    if (gatherer) {
      if (gatherer.task === 'to-resource' || gatherer.task === 'striking' || gatherer.task === 'gathering') {
        if (gatherer.targetResourceId !== null) {
          const r = sources.world.getComponent<ResourceComponent>(gatherer.targetResourceId, 'resource');
          if (r) {
            if (gatherer.task === 'gathering' && (standingTree(r) || treeIsFalling(r, sources.world.tick))) {
              return { verb: 'felling', target: { kind: 'resource', type: 'tree' } };
            }
            if (gatherer.task === 'striking' && !r.carcass) {
              return {
                verb: r.resourceType === 'sheep' ? 'slaughtering' : 'hunting',
                target: { kind: 'resource', type: r.resourceType },
              };
            }
            const econ = resourceKindToEconomyResource(r.resourceType);
            if (econ) return { verb: 'gathering', target: { kind: 'economy-resource', type: econ } };
          }
        }
        if (gatherer.desiredResource) return { verb: 'gathering', target: { kind: 'economy-resource', type: gatherer.desiredResource } };
        return { verb: 'gathering', target: null };
      }
      if (gatherer.task === 'to-dropoff' && gatherer.carriedResource && gatherer.carriedAmount > 0) {
        return { verb: 'dropping off', target: { kind: 'economy-resource', type: gatherer.carriedResource } };
      }
    }
  }

  return { verb: 'idle', target: null };
}

export function getBuildingActivity(
  sources: SelectionActivitySources,
  id: number,
  firing = false,
  population: PopulationState | null = null,
  inside = false,
): ActivityPayload {
  const construction = sources.constructionStates.get(id);
  if (construction && !construction.isComplete) {
    return { verb: 'under construction', target: null };
  }

  const queue = sources.productionQueues.get(id);
  const active = queue?.length ? progressingEntryIndex(queue, population) : -1;
  if (active < 0 && queue?.length && population) {
    return { verb: atPopulationLimit(population) ? 'population limit' : 'waiting for housing', target: null };
  }
  const head = queue?.[active];
  if (waitingAtExit(head)) return { verb: inside ? 'garrison full' : 'exit blocked', target: null };
  if (head) {
    if (head.kind === 'unit' && head.unitType) {
      return { verb: 'training', target: { kind: 'unit', type: head.unitType } };
    }
    if (head.kind === 'technology' && head.technologyType) {
      return { verb: 'researching', target: { kind: 'technology', type: head.technologyType } };
    }
  }

  // The reload starts on launch. Show it when there is no production
  // to report, without exposing a target that might have left sight.
  return { verb: firing ? 'attacking' : 'idle', target: null };
}

export function getSelectionActivityBreakdown(
  sources: SelectionActivitySources,
  ids: number[],
): { entries: { label: string; count: number }[]; overflow: number } | null {
  // Owned sheep have portraits and contribute to the group size, but they
  // are resources and do not have worker activities.
  const counts = new Map<ActivityVerb, number>();
  let sheep = 0;
  for (const id of ids) {
    const u = sources.world.getComponent<UnitComponent>(id, 'unit');
    if (u && u.owner === sources.humanPlayerId) {
      const v = computeUnitActivity(sources, id, u).verb;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    } else if (!u) {
      const resource = sources.world.getComponent<ResourceComponent>(id, 'resource');
      if (resource?.owner === sources.humanPlayerId && resource.resourceType === 'sheep') sheep++;
    }
  }
  if (counts.size === 0 && !sheep) return null;
  const sorted: { label: string; count: number }[] = [...counts.entries()]
    .sort(([aLabel, aCount], [bLabel, bCount]) =>
      activityPriority[aLabel] - activityPriority[bLabel] || bCount - aCount || aLabel.localeCompare(bLabel),
    )
    .map(([label, count]) => ({ label, count }));
  if (sheep) sorted.push({ label: 'sheep', count: sheep });
  const cap = 5;
  return sorted.length <= cap
    ? { entries: sorted, overflow: 0 }
    : { entries: sorted.slice(0, cap), overflow: sorted.length - cap };
}
