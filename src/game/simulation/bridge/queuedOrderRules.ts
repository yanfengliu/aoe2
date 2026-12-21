// A foundation may wait behind any earlier job. Do not replay its click
// as a repair, a new Farm assignment or an attack if the owner has changed.
import type { EconomyResourceKind } from '../types';
import { acceptsLoad, type FoodRoute } from './dropOffBuildings';
import type { EntityRef } from 'civ-engine';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  constructionStatesCodec, garrisonedUnitToBuildingCodec, monkTasksCodec,
  queuedEntityOrdersCodec, unitCommandsCodec,
} from './bridgeStateSerialize';
import type { GameWorld } from './pureHelpers';
import type { QueuedOrder } from './sharedTypes';

export const QUEUED_ENTITY_ORDER_CAP = 8;

export function hasActiveOrder(world: GameWorld, accessor: BridgeStateAccessor, id: number, legacy = false): boolean {
  if (!legacy && accessor.get(garrisonedUnitToBuildingCodec).has(id)) return true;
  if (accessor.get(unitCommandsCodec).has(id) || accessor.get(monkTasksCodec).has(id)) return true;
  const worker = world.getComponent(id, 'gatherer');
  return worker !== undefined && worker.task !== 'idle';
}

export function canFinishSite(world: GameWorld, accessor: BridgeStateAccessor, id: number, site: EntityRef): boolean {
  if (!world.isCurrent(site) || accessor.get(constructionStatesCodec).get(site.id)?.isComplete !== false) return false;
  const siteBuilding = world.getComponent(site.id, 'building');
  const builder = world.getComponent(id, 'unit');
  return !!siteBuilding && !!builder && siteBuilding.owner === builder.owner
    && builder.unitType === (siteBuilding.buildingType === 'fish-trap' ? 'fishing-ship' : 'villager');
}

export function canFollowOrder(
  world: GameWorld, accessor: BridgeStateAccessor, id: number, next: QueuedOrder, endingId?: number,
): boolean {
  if ('move' in next) return true;
  if (next.target.id === endingId) return false;
  if (next.build) return canFinishSite(world, accessor, id, next.target);
  if (!world.isCurrent(next.target)) return false;
  return !next.ownUnit || world.getComponent(next.target.id, 'unit')?.owner === world.getComponent(id, 'unit')?.owner;
}

// A full worker cannot deliver to a building that only this worker
// is scheduled to construct. Never skip an intervening order.
export function queuedDepotIsNext(
  world: GameWorld, accessor: BridgeStateAccessor, id: number, kind: EconomyResourceKind, route?: FoodRoute,
): boolean {
  const first = accessor.get(queuedEntityOrdersCodec).get(id)?.find(o => canFollowOrder(world, accessor, id, o));
  if (!first || !('target' in first) || !first.build) return false;
  const site = world.getComponent(first.target.id, 'building');
  return !!site && acceptsLoad(site, kind, route);
}

// Keep consecutive sites on the current construction order. Once another
// kind of order intervenes, every later site must go in the mixed queue.
export function planQueuedSite(world: GameWorld, accessor: BridgeStateAccessor, id: number) {
  const chain = accessor.get(queuedEntityOrdersCodec).get(id)?.filter(o => canFollowOrder(world, accessor, id, o)) ?? [];
  const standing = accessor.get(unitCommandsCodec).get(id);
  if (!chain.length && standing?.type === 'build') {
    const sites = standing.queuedBuildRefs?.filter(ref => canFinishSite(world, accessor, id, ref)) ?? [];
    return sites.length < QUEUED_ENTITY_ORDER_CAP ? { kind: 'build', standing, sites } as const : null;
  }
  if (!chain.length && !hasActiveOrder(world, accessor, id)) return { kind: 'start' } as const;
  return chain.length < QUEUED_ENTITY_ORDER_CAP ? { kind: 'mixed', chain } as const : null;
}
