import type { Position } from 'civ-engine';

import { canWorkNode } from '../gatherDomain';
import { resourceKindToEconomyResource } from '../prototypeEconomyRules';
import { setResourceOccupation } from '../resourceWorkerCounts';
import type { BuildingComponent, EconomyResourceKind, GathererComponent, ResourceComponent, UnitType } from '../types';
import { buildingFootprint } from './pureHelpers';
import type { GameWorld } from './pureHelpers';

// A point on a producer's footprint means keep recruits inside. The
// position already persists in the ordinary rally-point slot.
export function rallyInside(
  point: Position | undefined, at: Position, type: BuildingComponent['buildingType'],
): boolean {
  if (!point || point.x < at.x || point.y < at.y) return false;
  const { width, height } = buildingFootprint(type);
  return point.x < at.x + width && point.y < at.y + height;
}

export interface RallyOrders {
  world: GameWorld;
  legacyReplay?: boolean;
  issueUnitMoveCommand: (unitId: number, target: Position) => boolean;
  isHarvestableResource: (resourceId: number, resource: ResourceComponent) => boolean;
  isLandCell: (x: number, y: number) => boolean;
}

// AoE2 rally-on-resource: if a harvestable resource sits on the rally cell,
// return it and its economy kind so a new Villager or Fishing Ship can gather it.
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
  legacyReplay?: boolean,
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
    const built = !!world.getComponent(id, 'building');
    if (!canWorkNode({ owner, unitType }, resource, resourcePosition, isLandCell, built, legacyReplay)) continue;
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
  const node = type === 'villager' || (!orders.legacyReplay && type === 'fishing-ship')
    ? rallyResource(world, point, owner, type, isHarvestableResource, isLandCell, orders.legacyReplay)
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
