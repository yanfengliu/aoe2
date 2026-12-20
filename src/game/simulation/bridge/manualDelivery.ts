// Explicit right-click deliveries use the clicked building, even if a
// closer drop-off of the same kind exists. A destroyed target loses priority.
import type { Position } from 'civ-engine';

import type { EconomyResourceKind, GathererComponent, UnitComponent } from '../types';
import { collectDropOffBuildings, deliveryBuilding, foodRoute, type FoodRoute } from './dropOffBuildings';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import type { GameWorld } from './pureHelpers';

type Context = { world: GameWorld; accessor: BridgeStateAccessor };

function atCell({ world, accessor }: Context, point: Position, owner: number, kind: EconomyResourceKind, route: FoodRoute): number | null {
  for (const { id, position, footprint } of collectDropOffBuildings(world, accessor, owner, kind, route)) {
    if (point.x >= position.x && point.x < position.x + footprint.width
      && point.y >= position.y && point.y < position.y + footprint.height) return id;
  }
  return null;
}

export function createManualDelivery(deps: Context & {
  legacyReplay: boolean;
  clearUnitCommand: (id: number) => void;
  clearGathererOrder: (id: number) => void;
}) {
  return (id: number, target: number | Position): boolean => {
    if (deps.legacyReplay) return false;
    const worker = deps.world.getComponent<GathererComponent>(id, 'gatherer');
    if (!worker?.carriedResource || worker.carriedAmount <= 0) return false;
    const unit = deps.world.getComponent<UnitComponent>(id, 'unit');
    if (!unit) return false;
    const kind = worker.carriedResource;
    const route = kind === 'food' ? foodRoute(deps.world, id) : undefined;
    const site = typeof target === 'number' ? target : atCell(deps, target, unit.owner, kind, route);
    if (site === null || !deliveryBuilding(deps.world, deps.accessor, site, unit.owner, kind, route)) return false;
    const ref = deps.world.getEntityRef(site);
    if (!ref) return false;
    deps.clearUnitCommand(id);
    deps.clearGathererOrder(id);
    worker.task = 'to-dropoff';
    worker.dropOffBuildingId = site;
    worker.delivery = ref;
    return true;
  };
}

export function requestedDropOff(
  deps: Context, owner: number, kind: EconomyResourceKind, worker: GathererComponent, route?: FoodRoute,
): number | null {
  const request = worker.delivery;
  return request && deps.world.isCurrent(request)
    && deliveryBuilding(deps.world, deps.accessor, request.id, owner, kind, route) ? request.id : null;
}
