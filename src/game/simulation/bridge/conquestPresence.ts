import { countsForConquestBuilding, countsForConquestUnit } from '../conquest';
import type { BuildingComponent, UnitComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { playerResourcesCodec } from './bridgeStateSerialize';
import type { GameWorld } from './pureHelpers';
import { isUnstartedFoundation } from './unstartedFoundations';

/** Scan once, stopping when all registered owners have a qualifying entity.
 *  If the human is out we finish the scan, so the explanation can distinguish
 *  buildings nobody has started and surviving civilian ships or walls. */
export function conquestPresence(
  world: GameWorld, accessor: BridgeStateAccessor, legacyReplay = false, humanPlayerId?: number,
) {
  const players = accessor.get(playerResourcesCodec);
  const eliminated = new Set(players.keys());
  let humanHasExempt = false;
  let anyoneHasExempt = false;
  for (const id of world.query('unit')) {
    if (eliminated.size === 0) break;
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (!unit) continue;
    if (!countsForConquestUnit(unit.unitType, legacyReplay)) {
      if (unit.owner === humanPlayerId) humanHasExempt = true;
      anyoneHasExempt = true;
      continue;
    }
    eliminated.delete(unit.owner);
  }
  // A foundation nobody has started building keeps nobody in: no enemy can
  // see it to destroy it (unstartedFoundations.ts), and Definitive Edition
  // update 46295 stopped a Donjon foundation keeping its owner in. The scan
  // never stops early while the human is out, so the flag below is whole
  // whenever it is read.
  let humanHoldsUnstartedFoundation = false;
  let anyoneHoldsUnstartedFoundation = false;
  if (eliminated.size > 0) {
    for (const id of world.query('building')) {
      if (eliminated.size === 0) break;
      const building = world.getComponent<BuildingComponent>(id, 'building');
      if (!building) continue;
      if (!countsForConquestBuilding(building.buildingType, legacyReplay)) {
        if (building.owner === humanPlayerId) humanHasExempt = true;
        anyoneHasExempt = true;
        continue;
      }
      if (isUnstartedFoundation(accessor, id)) {
        if (building.owner === humanPlayerId) humanHoldsUnstartedFoundation = true;
        anyoneHoldsUnstartedFoundation = true;
        continue;
      }
      eliminated.delete(building.owner);
    }
  }
  return { eliminated, humanHasExempt, anyoneHasExempt, humanHoldsUnstartedFoundation, anyoneHoldsUnstartedFoundation };
}

/** Derived at match end for the announcement. A positionless unit is
 *  credited to its own seat even if the ship has changed hands. */
export function getSurvivingOwners(world: GameWorld, accessor: BridgeStateAccessor, legacyReplay = false): number[] {
  const { eliminated } = conquestPresence(world, accessor, legacyReplay);
  return [...accessor.get(playerResourcesCodec).keys()].filter(owner => !eliminated.has(owner)).sort((a, b) => a - b);
}
