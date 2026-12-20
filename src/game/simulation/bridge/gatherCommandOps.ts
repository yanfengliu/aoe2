// Gathering orders. Extracted from ./unitCommandOps.ts for the 500-LOC budget:
// this is the one command family that writes the GathererComponent rather than
// a unit command, so it is the cleanest seam in that file.

import { admitHumanCommand } from './humanCommandBoundary';
import type { Position } from 'civ-engine';

import type { DropOffAssignmentDeps } from './villagerDropOffAssignment';
import { foodRoute } from './dropOffBuildings';
import { canWorkNode } from '../gatherDomain';
import { canGatherResource, resourceKindToEconomyResource } from '../prototypeEconomyRules';
import type {
  GathererComponent,
  ResourceComponent,
  UnitComponent,
} from '../types';
import type { GameWorld } from './pureHelpers';
import { setResourceOccupation } from '../resourceWorkerCounts';

export interface GatherCommandOpsDeps {
  world: GameWorld;
  isLandCell: (x: number, y: number) => boolean;
  legacyReplay: boolean;
  isHarvestableResource: (resourceId: number, resource: ResourceComponent) => boolean;
  clearGathererOrder: (unitId: number) => void;
  clearUnitCommand: (unitId: number) => void;
  findNearestDropOffBuilding: DropOffAssignmentDeps['findNearestDropOffBuilding'];
}

export function createGatherCommandOps(deps: GatherCommandOpsDeps) {
  const {
    world,
    isHarvestableResource,
    clearGathererOrder,
    clearUnitCommand,
    findNearestDropOffBuilding,
  } = deps;

  function setUnitGatherCommandDirect(unitId: number, resourceId: number): boolean {
    const unit = world.getComponent<UnitComponent>(unitId, 'unit');
    const gatherer = world.getComponent<GathererComponent>(unitId, 'gatherer');
    const resource = world.getComponent<ResourceComponent>(resourceId, 'resource');
    const targetPosition = world.getComponent<Position>(resourceId, 'position');
    if (!unit || !gatherer || !resource || !targetPosition) return false;

    const economyResource = resourceKindToEconomyResource(resource.resourceType);
    if (economyResource === null || !isHarvestableResource(resourceId, resource)) {
      return false;
    }
    const built = !!world.getComponent(resourceId, 'building');
    const allowed = deps.legacyReplay
      ? canGatherResource(unit.owner, built, resource.baseOwner)
      : canWorkNode(unit, resource, targetPosition, deps.isLandCell, built);
    if (!allowed) return false;

    clearGathererOrder(unitId);
    gatherer.hasExplicitGatherOrder = true;
    clearUnitCommand(unitId);
    gatherer.desiredResource = economyResource;
    setResourceOccupation(world, unitId, economyResource);
    gatherer.task = 'to-resource';
    gatherer.targetResourceId = resourceId;
    gatherer.dropOffBuildingId = findNearestDropOffBuilding(
      world,
      unit.owner,
      economyResource,
      targetPosition,
      undefined,
      !deps.legacyReplay && economyResource === 'food' ? foodRoute(world, unitId, resource.resourceType === 'fish') : undefined,
    );
    gatherer.gatherProgressTicks = 0;
    return true;
  }

  // Bridge facade. HUD-time context-command fallthrough calls this; routes
  // through civ-engine's command channel so the recorder captures gather
  // intent. Handler delegates to setUnitGatherCommandDirect at start of
  // next step.
  function issueUnitGatherCommand(unitId: number, resourceId: number): boolean {
    const result = admitHumanCommand(world, 'unit.gather', { unitId, resourceId });
    return result.accepted;
  }

  return { setUnitGatherCommandDirect, issueUnitGatherCommand };
}
