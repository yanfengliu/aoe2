import type { Position } from 'civ-engine';

import { canGathererHarvest } from '../gatherDomain';
import { canGatherResource, resourceKindToEconomyResource } from '../prototypeEconomyRules';
import { setResourceOccupation } from '../resourceWorkerCounts';
import { isShoreFish } from '../shoreFishing';
import type { BuildingComponent, EconomyResourceKind, GathererComponent, ResourceComponent, UnitType } from '../types';
import type { GameWorld } from './pureHelpers';

export interface RallyOrders {
  world: GameWorld;
  issueUnitMoveCommand: (unitId: number, target: Position) => boolean;
  isHarvestableResource: (resourceId: number, resource: ResourceComponent) => boolean;
  isLandCell: (x: number, y: number) => boolean;
}

// AoE2 rally-on-resource: if a harvestable resource sits on the rally cell,
// return it and its economy kind so a freshly-trained villager can gather it.
// Fog-agnostic on purpose — a deterministic system must not depend on
// per-player visibility, and the human sets the rally on a cell they can see,
// so a resource there is real. Uses the canonical `isHarvestableResource`
// predicate (not merely amount > 0) so live boars/wolves and relics are NOT
// treated as gatherable — rallying onto those falls through to a plain MOVE
// instead of handing the villager a generic food intent that sends it off to
// some other node.
function rallyResource(
  world: GameWorld,
  position: Position,
  owner: number,
  unitType: UnitType,
  isHarvestableResource: (resourceId: number, resource: ResourceComponent) => boolean,
  isLandCell: (x: number, y: number) => boolean,
): { id: number; kind: EconomyResourceKind } | null {
  for (const id of world.query('position', 'resource')) {
    const resourcePosition = world.getComponent<Position>(id, 'position');
    if (
      !resourcePosition
      || resourcePosition.x !== position.x
      || resourcePosition.y !== position.y
    ) {
      continue;
    }
    const resource = world.getComponent<ResourceComponent>(id, 'resource');
    if (!resource || !isHarvestableResource(id, resource)) continue;
    // Exact-node assignment keeps the same eligibility as ordinary gathering:
    // another player's Farm is owner-only, and deep fish need a water unit.
    if (!canGatherResource(owner, world.getComponent<BuildingComponent>(id, 'building') !== undefined, resource.baseOwner)) continue;
    if (!canGathererHarvest(unitType, resource.resourceType, {
      onShore: resource.resourceType === 'fish' && isShoreFish(resourcePosition, isLandCell),
    })) continue;
    const kind = resourceKindToEconomyResource(resource.resourceType);
    return kind === null ? null : { id, kind };
  }
  return null;
}

// A new recruit and a released unit obey the same flag. Stay in the
// recorded command or system, without submitting another command.
export function followRallyPoint(
  orders: RallyOrders, id: number, owner: number, type: UnitType, point: Position,
): void {
  const { world, isHarvestableResource, isLandCell } = orders;
  const node = type === 'villager'
    ? rallyResource(world, point, owner, type, isHarvestableResource, isLandCell)
    : null;
  const worker = node ? world.getComponent<GathererComponent>(id, 'gatherer') : null;
  if (!node || !worker) {
    orders.issueUnitMoveCommand(id, point);
    return;
  }
  worker.desiredResource = node.kind;
  worker.hasExplicitGatherOrder = true;
  worker.task = 'to-resource';
  worker.targetResourceId = node.id;
  worker.gatherProgressTicks = 0;
  setResourceOccupation(world, id, node.kind);
}
