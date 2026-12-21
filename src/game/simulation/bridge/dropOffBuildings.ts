// The drop-offs an owner can deliver a resource kind to, enumerated once so
// the nearest-drop-off lookup and the drop-off walk field cannot disagree
// about which buildings count: complete (a foundation is not a drop-off), the
// owner's own, and of a type that accepts the kind.

import type { Position } from 'civ-engine';
import type { BuildingComponent, EconomyResourceKind, GathererComponent, SelectionState, UnitComponent } from '../types';
import { canDropOffAt } from '../prototypeEconomyRules';
import { getBuildingFootprint } from '../../content/buildingFootprints';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { constructionStatesCodec } from './bridgeStateSerialize';
import { isFootprintInsideDefenceReach, type StaticDefenceView } from './enemyDefenceRange';
import type { GameWorld } from './pureHelpers';

export interface DropOffBuildingView {
  id: number;
  position: Position;
  footprint: { width: number; height: number };
}

// A shore catch accepts any food depot. Ships require a Dock and
// other food on land requires a Mill or Town Center. Saved games
// without an origin keep their food and deliver it as land food.
export type FoodRoute = 'boat' | 'land' | 'shore' | undefined;

export function foodRoute(world: GameWorld, id: number, shore?: boolean): FoodRoute {
  if (world.getComponent<UnitComponent>(id, 'unit')?.unitType === 'fishing-ship') return 'boat';
  return (shore ?? world.getComponent<GathererComponent>(id, 'gatherer')?.shoreCatch) ? 'shore' : 'land';
}

export function acceptsLoad(building: BuildingComponent, kind: EconomyResourceKind, route?: FoodRoute): boolean {
  if (kind === 'food' && route && route !== 'shore' && (building.buildingType === 'dock') !== (route === 'boat')) return false;
  return canDropOffAt(building.buildingType, kind);
}

export function deliveryBuilding(
  world: GameWorld, accessor: BridgeStateAccessor, id: number,
  owner: number, kind: EconomyResourceKind, route?: FoodRoute,
): BuildingComponent | null {
  const building = world.getComponent<BuildingComponent>(id, 'building');
  return building?.owner === owner && acceptsLoad(building, kind, route)
    && accessor.get(constructionStatesCodec).get(id)?.isComplete !== false ? building : null;
}

// Keep the command card in sync with the order validator even when
// the last Dock fell while a boat was still away.
export function dropOffStatus(
  world: GameWorld, accessor: BridgeStateAccessor, owner: number, carriers: readonly number[],
): NonNullable<SelectionState['dropOff']> {
  let loaded = false;
  for (const unit of carriers) {
    const worker = world.getComponent<GathererComponent>(unit, 'gatherer');
    if (!worker?.carriedResource || worker.carriedAmount <= 0) continue;
    loaded = true;
    const route = worker.carriedResource === 'food' ? foodRoute(world, unit) : undefined;
    for (const site of world.query('position', 'building')) {
      if (deliveryBuilding(world, accessor, site, owner, worker.carriedResource, route)) return 'loaded';
    }
  }
  return loaded ? 'unavailable' : 'empty';
}

export function collectDropOffBuildings(
  activeWorld: GameWorld,
  accessor: BridgeStateAccessor,
  owner: number,
  kind: EconomyResourceKind,
  route?: FoodRoute,
): DropOffBuildingView[] {
  const dropOffs: DropOffBuildingView[] = [];
  for (const id of activeWorld.query('position', 'building')) {
    const building = deliveryBuilding(activeWorld, accessor, id, owner, kind, route);
    if (!building) continue;
    const position = activeWorld.getComponent<Position>(id, 'position');
    if (!position) continue;
    const { width, height } = getBuildingFootprint(building.buildingType);
    dropOffs.push({ id, position, footprint: { width, height } });
  }
  return dropOffs;
}

/** The drop-offs outside enemy static-defence reach when any exist, else all
 *  of them — the preference `findNearestDropOffBuilding` applies, so the walk
 *  field ranks nodes against the same buildings a carrier will deliver to. */
export function preferSafeDropOffs(
  dropOffs: readonly DropOffBuildingView[],
  defences: readonly StaticDefenceView[],
): readonly DropOffBuildingView[] {
  if (defences.length === 0) return dropOffs;
  const safe = dropOffs.filter(
    (dropOff) => !isFootprintInsideDefenceReach(dropOff.position, dropOff.footprint, defences),
  );
  return safe.length > 0 ? safe : dropOffs;
}
