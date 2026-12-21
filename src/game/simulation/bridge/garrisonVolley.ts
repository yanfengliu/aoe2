// The selection panel and a shot in the world must agree on which
// occupants actually contribute. In particular, a newly built warship
// held inside a Dock occupies a berth but cannot shoot from it.
import { buildingArrowCount } from '../prototypeBuildingRules';
import { isArcherLineUnit } from '../prototypeUnitRules';
import type { BuildingComponent, UnitComponent } from '../types';
import { garrisonedByBuildingCodec, playerAgesCodec } from './bridgeStateSerialize';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import type { GameWorld } from './pureHelpers';

export function garrisonVolley(world: GameWorld, accessor: BridgeStateAccessor, id: number, building: BuildingComponent) {
  const occupants = accessor.get(garrisonedByBuildingCodec).get(id) ?? [];
  let archers = 0, villagers = 0, boats = 0;
  for (const occupant of occupants) {
    const unit = world.getComponent<UnitComponent>(occupant, 'unit');
    if (!unit || unit.owner !== building.owner) continue;
    if (unit.unitType === 'fishing-ship') boats++;
    else if (unit.unitType === 'villager') villagers++;
    else if (isArcherLineUnit(unit.unitType)) archers++;
  }
  return buildingArrowCount(building.buildingType, occupants.length, archers, villagers, boats,
    accessor.get(playerAgesCodec).get(building.owner));
}
