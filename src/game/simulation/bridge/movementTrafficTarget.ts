import type { EntityRef, Position } from 'civ-engine';

import type { BuildingComponent, UnitComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { combatStatesCodec } from './bridgeStateSerialize';
import { monkActionRange } from './monkActionRange';
import { buildingFootprint, currentEntityId, distanceFromBuildingFootprint, manhattanDistance, type GameWorld } from './pureHelpers';
import type { MonkTask, UnitCommand } from './sharedTypes';

// A stale order clears without claiming a lane. For a current target
// measure to its whole footprint, matching the attack and Monk systems.
function targetDistance(world: GameWorld, here: Position, ref: EntityRef | undefined): number | null {
  const target = currentEntityId(world, ref);
  if (target === null) return null;
  const at = world.getComponent<Position>(target, 'position');
  if (!at) return null;
  const building = world.getComponent<BuildingComponent>(target, 'building');
  return building
    ? distanceFromBuildingFootprint(at, buildingFootprint(building.buildingType), here)
    : manhattanDistance(here, at);
}

export function stationaryOrder(world: GameWorld, accessor: BridgeStateAccessor, id: number, order: UnitCommand): boolean {
  const work = order.type === 'repair' || order.type === 'build';
  if (!work && order.type !== 'attack' && order.type !== 'attack-ground') return false;
  const here = world.getComponent<Position>(id, 'position');
  if (!here) return false;
  if (work) {
    const distance = targetDistance(world, here, order.targetEntityRef ?? order.buildingRef);
    // A builder on the footprint itself may still need to walk out.
    return distance === null || distance === 1;
  }
  const combat = accessor.get(combatStatesCodec).get(id);
  if (!combat) return true;
  // A contact attacker holds the only melee position in a narrow
  // passage. In particular, a second ram must queue behind the first.
  if (order.type === 'attack' && combat.attackRange <= 1) return false;
  // A siege engine inside its minimum range holds fire in place as well.
  const distance = order.type === 'attack-ground'
    ? manhattanDistance(here, order.target)
    : targetDistance(world, here, order.targetEntityRef);
  return distance === null || distance <= combat.attackRange;
}

export function stationaryMonk(world: GameWorld, accessor: BridgeStateAccessor, id: number, task: MonkTask): boolean {
  const here = world.getComponent<Position>(id, 'position');
  const unit = world.getComponent<UnitComponent>(id, 'unit');
  if (!here || !unit) return false;
  const distance = targetDistance(world, here, task.targetEntityRef);
  return distance === null || distance <= monkActionRange(accessor, unit.owner, task.kind);
}
