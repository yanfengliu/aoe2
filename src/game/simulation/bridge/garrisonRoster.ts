// The person clicked can be one of the people staying inside. Keep that
// identity as well as the exact occupants to release across a paused tick.
import type { EntityRef } from 'civ-engine';
import { productionCapacity } from '../prototypeBuildingRules';
import type { BuildingComponent, UnitComponent, UnitType } from '../types';
import type { GameWorld } from './pureHelpers';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { garrisonedByBuildingCodec, garrisonedUnitToBuildingCodec, playerCivilizationsCodec } from './bridgeStateSerialize';

export interface GarrisonRoster {
  owner: number;
  building: EntityRef;
  capacity: number;
  occupants: { ref: EntityRef; type: UnitType }[];
}

export interface GarrisonRelease {
  owner: number;
  building: EntityRef;
  anchor: EntityRef;
  units: EntityRef[];
}

export function garrisonRoster(
  world: GameWorld, accessor: BridgeStateAccessor, buildingId: number, owner: number,
): GarrisonRoster | undefined {
  const inside = accessor.get(garrisonedByBuildingCodec).get(buildingId);
  if (!inside?.length) return;
  const building = world.getEntityRef(buildingId);
  const site = world.getComponent<BuildingComponent>(buildingId, 'building');
  if (!building || !site || site.owner !== owner) return;
  const capacity = productionCapacity(site.buildingType, accessor.get(playerCivilizationsCodec).get(owner));
  const occupants: GarrisonRoster['occupants'] = [];
  for (const id of inside) {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    const ref = world.getEntityRef(id);
    if (ref && unit?.owner === owner) occupants.push({ ref, type: unit.unitType });
  }
  return occupants.length ? { owner, building, capacity: Math.max(capacity, occupants.length), occupants } : undefined;
}

function reference(value: unknown): value is EntityRef {
  return !!value && typeof value === 'object' && Object.keys(value).length === 2
    && 'id' in value && 'generation' in value
    && Number.isSafeInteger(value.id) && Number.isSafeInteger(value.generation)
    && Number(value.id) >= 0 && Number(value.generation) >= 0;
}

export function isGarrisonRelease(value: unknown): value is GarrisonRelease {
  return !!value && typeof value === 'object' && Object.keys(value).length === 4
    && 'owner' in value && Number.isSafeInteger(value.owner) && Number(value.owner) > 0
    && 'building' in value && reference(value.building)
    && 'anchor' in value && reference(value.anchor)
    && 'units' in value && Array.isArray(value.units) && value.units.length > 0
    && value.units.every(reference) && new Set(value.units.map(ref => ref.id)).size === value.units.length;
}

// Validate at admission and again after earlier commands in this tick.
// Never widen an empty or stale request to a general release.
export function currentRelease(
  world: GameWorld, accessor: BridgeStateAccessor, id: number, request: GarrisonRelease,
): boolean {
  if (!isGarrisonRelease(request) || request.building.id !== id || !world.isCurrent(request.building)
    || world.getComponent(id, 'building')?.owner !== request.owner) return false;
  const inside = accessor.get(garrisonedUnitToBuildingCodec);
  const present = (ref: EntityRef) => world.isCurrent(ref) && inside.get(ref.id) === id
    && world.getComponent(ref.id, 'unit')?.owner === request.owner;
  return present(request.anchor) && request.units.every(present);
}
