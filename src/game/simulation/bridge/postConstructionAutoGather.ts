// A resource building gives its active builders a local job through
// the normal recorded command channel at the next step, so it is validated,
// recorded, and replayed exactly like a player order. An explicit order issued
// in the same window wins through three layers: every human issue path — move,
// context, AND accepted chain-build placement (review iter-1) — evicts pending
// intentions for its units (removePendingUnitCommands, full-review M3);
// agent/AI intention pushes land after the auto-order in FIFO so their
// handlers write last; and the autoGather validator refuses any unit that is
// no longer idle-from-build at its own submit time. Other free builders
// can continue a nearby site using their regular construction chain.

import type { Position } from 'civ-engine';

import { depositLoad } from './depositLoad';
import { isShoreFish } from '../shoreFishing';
import { createEnemyDefenceLookup, isInsideDefenceReach } from './enemyDefenceRange';
import type { BuildingComponent, GathererComponent, ResourceComponent, UnitComponent } from '../types';
import { aiStatesCodec, constructionStatesCodec, unitCommandsCodec } from './bridgeStateSerialize';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { buildingFootprint, type GameWorld } from './pureHelpers';
import type { RegisterAllSystemsDeps } from './registerAllSystemsTypes';

export const AUTO_MINE_GATHER_RADIUS = 7;
const BUILD_HELP_RADIUS = 5;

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
  'isUnitAtTarget' | 'ensurePlayerScoreCounters' | 'pendingCommands' | 'isLandCell' | 'isHarvestableResource' | 'findResourceApproachPlan'
  | 'visibility' | 'hasQueuedEntityOrders' | 'legacyReplay' | 'findBuildingApproachPlan' | 'humanPlayerId'> & {
  world: GameWorld;
  accessor: BridgeStateAccessor;
  buildingId: number;
  buildingType: BuildingComponent['buildingType'];
  owner: number;
};

function localResources(params: Completion, anchor: Position) {
  const { world, accessor, owner, visibility, isHarvestableResource, isLandCell } = params;
  const defences = createEnemyDefenceLookup(accessor)(world, owner);
  const candidates: Array<{ id: number; distance: number; farm: boolean }> = [];
  for (const id of world.query('resource', 'position')) {
    if (params.buildingType === 'farm' && id !== params.buildingId) continue;
    const node = world.getComponent<ResourceComponent>(id, 'resource');
    const at = world.getComponent<Position>(id, 'position');
    if (!node || !at) continue;
    const distance = Math.hypot(at.x - anchor.x, at.y - anchor.y);
    if (distance > AUTO_MINE_GATHER_RADIUS || !isHarvestableResource(id, node)) continue;
    if (!visibility.isVisible(owner, at.x, at.y) || isInsideDefenceReach(at, defences)) continue;
    if (params.buildingType === 'lumber-camp') {
      if (node.resourceType === 'tree') candidates.push({ id, distance, farm: false });
      continue;
    }
    switch (node.resourceType) {
      case 'farm':
        if (node.baseOwner !== owner) continue;
        break;
      case 'fish':
        if (world.getComponent(id, 'building') || !isShoreFish(at, isLandCell)) continue;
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

// Finish the nearest active job first, then an unattended foundation.
// The owner may already have placed the latter in fog. Its ordinary
// first-work check still decides whether the ground can be occupied.
function nearbySites(params: Completion, anchor: Position) {
  const { world, accessor, buildingType, owner } = params;
  const sites: Array<{ id: number; unattended: boolean; distance: number }> = [];
  const footprint = buildingFootprint(buildingType);
  const active = new Set<number>();
  for (const command of accessor.get(unitCommandsCodec).values()) {
    if (command.type === 'build' && command.buildingRef) active.add(command.buildingRef.id);
  }
  for (const [id, site] of accessor.get(constructionStatesCodec)) {
    if (site.isComplete || id === params.buildingId) continue;
    const building = world.getComponent<BuildingComponent>(id, 'building');
    const at = world.getComponent<Position>(id, 'position');
    if (!building || !at || building.owner !== owner || building.buildingType === 'fish-trap') continue;
    const size = buildingFootprint(building.buildingType);
    // Measure edge to edge so a large building works the same on all sides.
    const dx = Math.max(0, at.x - anchor.x - footprint.width + 1, anchor.x - at.x - size.width + 1);
    const dy = Math.max(0, at.y - anchor.y - footprint.height + 1, anchor.y - at.y - size.height + 1);
    const distance = Math.hypot(dx, dy);
    if (distance <= BUILD_HELP_RADIUS) sites.push({ id, unattended: !active.has(id), distance });
  }
  sites.sort((a, b) => Number(a.unattended) - Number(b.unattended) || a.distance - b.distance || a.id - b.id);
  const defences = sites.length ? createEnemyDefenceLookup(accessor)(world, owner) : [];
  return (worker: number) => {
    for (const site of sites) {
      const plan = params.findBuildingApproachPlan(worker, site.id, 1, world, true);
      if (plan && !isInsideDefenceReach(plan.destination, defences)) return world.getEntityRef(site.id);
    }
    return null;
  };
}

// Finishing an economic building accepts any load held by its builders.
// An assigned worker still on the far side of the map cannot pay remotely.
function depositAtCompletion(params: Completion): void {
  const { buildingId, buildingType, owner, accessor, world } = params;
  if (buildingType !== 'mill' && buildingType !== 'farm' && buildingType !== 'town-center'
    && buildingType !== 'lumber-camp' && buildingType !== 'mining-camp') return;
  for (const [id, order] of accessor.get(unitCommandsCodec)) {
    if (order.type !== 'build' || order.buildingRef?.id !== buildingId || !world.isCurrent(order.buildingRef)) continue;
    const worker = world.getComponent<GathererComponent>(id, 'gatherer');
    if (!worker?.carriedAmount || world.getComponent<UnitComponent>(id, 'unit')?.owner !== owner) continue;
    const plan = params.findBuildingApproachPlan(id, buildingId, 1, world);
    if (plan && params.isUnitAtTarget(id, plan.destination, world)) {
      depositLoad(accessor, owner, worker, accessor.get(aiStatesCodec).get(owner), params.ensurePlayerScoreCounters);
    }
  }
}

export function continueAfterConstruction(params: Completion): void {
  if (!params.legacyReplay) depositAtCompletion(params);
  const { world, accessor, buildingType, buildingId, pendingCommands, owner } = params;
  // Computer builders already receive their next assignment in the same
  // tick. Preserve that assignment and the existing Mill and mine orders.
  const free = !params.legacyReplay && owner === params.humanPlayerId && !accessor.get(aiStatesCodec).has(owner);
  if (!free && buildingType !== 'mining-camp' && (buildingType !== 'mill' || params.legacyReplay)) return;
  const anchor = world.getComponent<Position>(buildingId, 'position');
  if (!anchor) return;
  const mine = buildingType === 'mining-camp' ? findNearestHarvestableMine(world, anchor) : null;
  const gather = buildingType === 'mill' || buildingType === 'lumber-camp' || buildingType === 'farm'
    ? localResources(params, anchor) : null;
  const trap = buildingType === 'fish-trap';
  let findSite: ReturnType<typeof nearbySites> | undefined;
  for (const [unitId, command] of accessor.get(unitCommandsCodec)) {
    if (command.type !== 'build' || command.buildingRef?.id !== buildingId || !world.isCurrent(command.buildingRef)) continue;
    const unit = world.getComponent<UnitComponent>(unitId, 'unit');
    if (unit?.unitType !== (trap ? 'fishing-ship' : 'villager')
      || unit.owner !== owner || params.hasQueuedEntityOrders(unitId)) continue;
    // A cancelled or already completed link does not reserve this worker.
    if (command.queuedBuildRefs?.some(ref => world.isCurrent(ref)
        && accessor.get(constructionStatesCodec).get(ref.id)?.isComplete === false)) continue;
    const resourceId = trap ? buildingId : gather ? gather(unitId) : mine;
    if (resourceId !== null) {
      pendingCommands.push({
        type: 'unit.autoGather',
        data: { unitId, resourceId, campBuildingId: buildingId },
      });
      if (trap) break;
    } else if (free) {
      findSite ??= nearbySites(params, anchor);
      const next = findSite(unitId);
      if (!next) continue;
      // The worker that put on the roof advances now. A builder that
      // already worked this tick advances on its next turn. Both use the
      // normal generation check, skip a site that finished and save safely.
      command.queuedBuildRefs = [next];
      accessor.markDirty(unitCommandsCodec);
    }
  }
}
