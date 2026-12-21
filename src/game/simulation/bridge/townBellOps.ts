// The town bell (spec §9.3, v0.3.115): ring it and every villager runs for
// the nearest shelter with room; Back to Work empties the shelters of
// VILLAGERS only, leaving deliberately-garrisoned military where it stands.
// Both flow through `building.action`, so replays reproduce the alarm.

import type { Position } from 'civ-engine';
import { currentRelease, type GarrisonRelease } from './garrisonRoster';
import { buildingFootprint, distanceFromBuildingFootprint } from './pureHelpers';

import { rallyInside, followRallyPoint, type RallyOrders } from './rallyOrders';
import { hasShelteringWorkers, returnToWork } from './shelterWork';
import type { UnitCommandOps } from './unitCommandOps';
import type { MovementPlanOps } from './movementPlanOps';
import type { GarrisonOps } from './garrisonOps';
import type { BuildingComponent, GathererComponent, UnitComponent } from '../types';
import { buildingGarrisonCapacity, canGarrisonAt } from '../prototypeBuildingRules';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  constructionStatesCodec,
  garrisonedByBuildingCodec,
  garrisonedUnitToBuildingCodec,
  playerCivilizationsCodec,
  queuedEntityOrdersCodec,
  rallyPointsCodec,
  unitCommandsCodec,
} from './bridgeStateSerialize';

export function createTownBellOps(deps: RallyOrders & {
  accessor: BridgeStateAccessor;
  commands: UnitCommandOps;
  clearUnitCommand: (id: number) => void;
  ungarrisonBuilding: GarrisonOps['ungarrisonBuilding'];
  findBuildingApproachPlan: MovementPlanOps['findBuildingApproachPlan'];
  legacyReplay: boolean;
}) {
  const { world, accessor, commands, ungarrisonBuilding } = deps;

  function ringTownBell(owner: number): boolean {
    if (!deps.legacyReplay && hasShelteringWorkers(world, accessor, owner, true)) return backToWork(owner);
    // Shelters: complete, owned, villager-admitting, with free room. Planned
    // occupancy fills as the bell assigns, so a full house overflows to the
    // next-nearest shelter rather than queueing twenty at one door.
    const civ = accessor.get(playerCivilizationsCodec).get(owner);
    const shelters: { id: number; position: Position; size: ReturnType<typeof buildingFootprint>; free: number }[] = [];
    for (const id of world.query('building', 'position')) {
      const building = world.getComponent<BuildingComponent>(id, 'building');
      const position = world.getComponent<Position>(id, 'position');
      if (!building || !position || building.owner !== owner) continue;
      if (!canGarrisonAt(building.buildingType, 'villager', civ, deps.legacyReplay)) continue;
      const construction = accessor.get(constructionStatesCodec).get(id);
      if (construction && !construction.isComplete) continue;
      const used = accessor.get(garrisonedByBuildingCodec).get(id)?.length ?? 0;
      const free = buildingGarrisonCapacity(building.buildingType, civ, deps.legacyReplay) - used;
      if (free > 0) shelters.push({ id, position, size: buildingFootprint(building.buildingType), free });
    }
    if (shelters.length === 0) return false;

    const garrisonedUnits = accessor.get(garrisonedUnitToBuildingCodec);
    let rang = false;
    for (const id of world.query('unit', 'position')) {
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      const position = world.getComponent<Position>(id, 'position');
      if (!unit || !position || unit.owner !== owner) continue;
      if (unit.unitType !== 'villager' || garrisonedUnits.has(id)) continue;
      let best: { id: number; free: number } | null = null;
      let bestDistance = Infinity;
      let exposed = false;
      for (const shelter of shelters) {
        if (shelter.free <= 0) continue;
        // A longer walk outside enemy fire beats any exposed approach.
        if (!deps.legacyReplay && !exposed
          && distanceFromBuildingFootprint(shelter.position, shelter.size, position) - 1 >= bestDistance) continue;
        const route = deps.legacyReplay ? null : deps.findBuildingApproachPlan(id, shelter.id, 1, world, 'shelter');
        if (!deps.legacyReplay && !route) continue;
        const distance = route?.steps ?? Math.abs(shelter.position.x - position.x) + Math.abs(shelter.position.y - position.y);
        const underFire = route?.exposed === true;
        if (!best || (exposed && !underFire) || (underFire === exposed && distance < bestDistance)) {
          bestDistance = distance;
          exposed = underFire;
          best = shelter;
        }
      }
      if (!best) continue;
      if (commands.orderGarrison(id, best.id, true)) {
        best.free -= 1;
        rang = true;
      }
    }
    return rang;
  }

  function backToWork(owner: number): boolean {
    let released = false;
    // Include workers still approaching the door. An interrupted shelter
    // walk must not carry on after the other villagers have come out.
    if (!deps.legacyReplay) {
      for (const [id, order] of [...accessor.get(unitCommandsCodec)]) {
        if (order.type !== 'garrison') continue;
        const unit = world.getComponent<UnitComponent>(id, 'unit');
        if (unit?.owner !== owner || unit.unitType !== 'villager') continue;
        const job = world.getComponent<GathererComponent>(id, 'gatherer')?.shelter?.job;
        deps.clearUnitCommand(id);
        returnToWork(world, accessor, commands, id, job);
        released = true;
      }
    }
    for (const [buildingId] of [...accessor.get(garrisonedByBuildingCodec)]) {
      const building = world.getComponent<BuildingComponent>(buildingId, 'building');
      if (!building || building.owner !== owner) continue;
      if (ungarrisonBuilding(buildingId, 'villager', (id, work) => {
        if (!deps.legacyReplay) returnToWork(world, accessor, commands, id, work?.job);
      })) released = true;
    }
    return released;
  }

  function ungarrison(buildingId: number, release?: GarrisonRelease): boolean {
    if (release !== undefined && !currentRelease(world, accessor, buildingId, release)) return false;
    const requested = release && new Set(release.units.map(unit => unit.id));
    const point = accessor.get(rallyPointsCodec).get(buildingId);
    if (deps.legacyReplay) return ungarrisonBuilding(buildingId, undefined, undefined, requested);
    const building = world.getComponent<BuildingComponent>(buildingId, 'building');
    const at = world.getComponent<Position>(buildingId, 'position');
    return ungarrisonBuilding(buildingId, undefined, id => {
      // G replaces the old work, including its Shift orders. Do this
      // only when the unit really gets out. Back to Work keeps its queue.
      if (accessor.get(queuedEntityOrdersCodec).delete(id)) accessor.markDirty(queuedEntityOrdersCodec);
      if (!point || (building && at && rallyInside(point, at, building.buildingType))) return;
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      if (unit) followRallyPoint(deps, id, unit.owner, unit.unitType, point);
    }, requested);
  }

  return { ringTownBell, backToWork, ungarrison };
}
