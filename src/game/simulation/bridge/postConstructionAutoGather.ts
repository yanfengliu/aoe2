// A Mill or Mining Camp gives its active builders a local job through
// the normal recorded command channel at the next step, so it is validated,
// recorded, and replayed exactly like a player order. An explicit order issued
// in the same window wins through three layers: every human issue path — move,
// context, AND accepted chain-build placement (review iter-1) — evicts pending
// intentions for its units (removePendingUnitCommands, full-review M3);
// agent/AI intention pushes land after the auto-order in FIFO so their
// handlers write last; and the autoGather validator refuses any unit that is
// no longer idle-from-build at its own submit time. No eligible resource in range ->
// nothing is queued and the builders go idle exactly as before.

import type { Position } from 'civ-engine';

import { isShoreFish } from '../shoreFishing';
import { createEnemyDefenceLookup, isInsideDefenceReach } from './enemyDefenceRange';
import type { BuildingComponent, GathererComponent, ResourceComponent } from '../types';
import { unitCommandsCodec } from './bridgeStateSerialize';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import type { GameWorld } from './pureHelpers';
import type { RegisterAllSystemsDeps } from './registerAllSystemsTypes';

export const AUTO_MINE_GATHER_RADIUS = 7;

function findNearestHarvestableMine(world: GameWorld, anchor: Position): number | null {
  let bestId: number | null = null;
  let bestDistance = Infinity;
  for (const id of world.query('resource', 'position')) {
    const resource = world.getComponent<ResourceComponent>(id, 'resource');
    if (!resource) continue;
    if (resource.resourceType !== 'gold-mine' && resource.resourceType !== 'stone-mine') continue;
    if (resource.amount <= 0) continue;
    const position = world.getComponent<Position>(id, 'position');
    if (!position) continue;
    const distance = Math.hypot(position.x - anchor.x, position.y - anchor.y);
    if (distance > AUTO_MINE_GATHER_RADIUS) continue;
    if (
      distance < bestDistance
      || (distance === bestDistance && (bestId === null || id < bestId))
    ) {
      bestDistance = distance;
      bestId = id;
    }
  }
  return bestId;
}

type Completion = Pick<RegisterAllSystemsDeps,
  'pendingCommands' | 'isLandCell' | 'isHarvestableResource' | 'findResourceApproachPlan'
  | 'visibility' | 'hasQueuedEntityOrders' | 'legacyReplay'> & {
  world: GameWorld;
  accessor: BridgeStateAccessor;
  buildingId: number;
  buildingType: BuildingComponent['buildingType'];
  owner: number;
};

function millFood(params: Completion, anchor: Position) {
  const { world, accessor, owner, visibility, isHarvestableResource, isLandCell } = params;
  const defences = createEnemyDefenceLookup(accessor)(world, owner);
  const candidates: Array<{ id: number; distance: number; farm: boolean }> = [];
  for (const id of world.query('resource', 'position')) {
    const node = world.getComponent<ResourceComponent>(id, 'resource');
    const at = world.getComponent<Position>(id, 'position');
    if (!node || !at) continue;
    const distance = Math.hypot(at.x - anchor.x, at.y - anchor.y);
    if (distance > AUTO_MINE_GATHER_RADIUS || !isHarvestableResource(id, node)) continue;
    if (!visibility.isVisible(owner, at.x, at.y) || isInsideDefenceReach(at, defences)) continue;
    switch (node.resourceType) {
      case 'farm':
        if (node.baseOwner !== owner) continue;
        break;
      case 'fish':
        if (!isShoreFish(at, isLandCell)) continue;
        break;
      case 'deer':
      case 'sheep':
        if (!node.carcass) continue;
        break;
      case 'boar': // Only a dead boar passes isHarvestableResource.
      case 'berry-bush':
        break;
      default:
        continue;
    }
    candidates.push({ id, distance, farm: node.resourceType === 'farm' });
  }
  candidates.sort((a, b) => a.distance - b.distance || a.id - b.id);
  const occupied = new Set<number>();
  if (candidates.some(c => c.farm)) {
    for (const worker of world.query('gatherer')) {
      const target = world.getComponent<GathererComponent>(worker, 'gatherer')?.targetResourceId;
      if (target != null) occupied.add(target);
    }
    for (const pending of params.pendingCommands) {
      if (pending.type === 'unit.autoGather' && typeof pending.data.resourceId === 'number') occupied.add(pending.data.resourceId);
    }
  }
  return (worker: number) => {
    for (const target of candidates) {
      if (target.farm && occupied.has(target.id)) continue;
      if (!params.findResourceApproachPlan(worker, target.id, world)) continue;
      if (target.farm) occupied.add(target.id);
      return target.id;
    }
    return null;
  };
}

export function queuePostConstructionAutoGather(params: Completion): void {
  const { world, accessor, buildingType, buildingId, pendingCommands } = params;
  if (buildingType !== 'mining-camp' && (buildingType !== 'mill' || params.legacyReplay)) return;
  const anchor = world.getComponent<Position>(buildingId, 'position');
  if (!anchor) return;
  const mine = buildingType === 'mining-camp' ? findNearestHarvestableMine(world, anchor) : null;
  const food = buildingType === 'mill' ? millFood(params, anchor) : null;
  for (const [unitId, command] of accessor.get(unitCommandsCodec)) {
    if (command.type !== 'build' || command.buildingRef?.id !== buildingId) continue;
    if (command.queuedBuildRefs?.length || params.hasQueuedEntityOrders(unitId)) continue;
    const resourceId = food ? food(unitId) : mine;
    if (resourceId === null) continue;
    pendingCommands.push({
      type: 'unit.autoGather',
      data: { unitId, resourceId, campBuildingId: buildingId },
    });
  }
}
