import { VisibilityMap, type Position } from 'civ-engine';

import type {
  BuildingComponent,
  ResourceComponent,
  UnitComponent,
  UnitType,
} from '../types';
import { buildingFootprint, type GameWorld } from './pureHelpers';
import { canGarrisonAt } from '../prototypeBuildingRules';
import type { BridgeState } from './bridgeState';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  constructionStatesCodec,
  wildlifeStatesCodec,
  playerCivilizationsCodec,
  playerTeamsCodec,
} from './bridgeStateSerialize';
import { isEnemyOwner } from '../alliances';
import { isCellSeen, readSightOwners } from './humanSight';
import { isUnstartedFoundation } from './unstartedFoundations';

export interface SelectionFindersDeps {
  legacyReplay?: boolean;
  world: GameWorld;
  humanPlayerId: number;
  visibility: VisibilityMap;
  state: BridgeState;
  // Phase 2D: constructionStates migrated to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
  buildingOccupiesCell: (entityId: number, x: number, y: number) => boolean;
}

export interface SelectionFinders {
  findResourceAtCell(x: number, y: number): number | null;
  findHostileUnitAtCell(x: number, y: number, attackerOwner: number): number | null;
  findOwnedTransportAtCell(x: number, y: number, owner: number): number | null;
  findHostileBuildingAtCell(x: number, y: number, attackerOwner: number): number | null;
  findHostileWildlifeAtCell(x: number, y: number): number | null;
  findOwnedGarrisonBuildingAtCell(
    x: number,
    y: number,
    owner: number,
    unitType: UnitType,
  ): number | null;
  /** An own building STILL UNDER CONSTRUCTION covering this cell — the
   *  foundation a right-click on the ground puts a builder onto. */
  findOwnedConstructionSiteAtCell(x: number, y: number, owner: number): number | null;
  distanceToBuilding(id: number, position: Position): number;
}

export function createSelectionFinders(deps: SelectionFindersDeps): SelectionFinders {
  const { world, humanPlayerId, visibility, accessor, buildingOccupiesCell } = deps;
  // A click picks what the human SEES — through its allies' eyes too
  // (humanSight.ts) — so a target an ally has spotted is a target.
  const seen = (x: number, y: number): boolean =>
    isCellSeen(visibility, readSightOwners(accessor, humanPlayerId), x, y);
  // Hostile means an ENEMY: a right-click that lands on an ally through the
  // ground route walks there, as the by-entity route already did (v0.3.102).
  const hostile = (attackerOwner: number, owner: number): boolean =>
    isEnemyOwner(accessor.get(playerTeamsCodec), attackerOwner, owner);

  function findResourceAtCell(x: number, y: number): number | null {
    for (const id of world.query('position', 'resource')) {
      const position = world.getComponent<Position>(id, 'position');
      const resource = world.getComponent<ResourceComponent>(id, 'resource');
      if (
        position?.x === x
        && position.y === y
        && resource
        && resource.amount > 0
        && seen(x, y)
      ) {
        return id;
      }
    }
    return null;
  }

  function findHostileUnitAtCell(x: number, y: number, attackerOwner: number): number | null {
    for (const id of world.query('position', 'unit')) {
      const position = world.getComponent<Position>(id, 'position');
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      if (
        position?.x === x
        && position.y === y
        && unit
        && hostile(attackerOwner, unit.owner)
        && seen(x, y)
      ) {
        return id;
      }
    }
    return null;
  }

  /** An owned, ready Transport Ship standing on this cell, if any. */
  function findOwnedTransportAtCell(x: number, y: number, owner: number): number | null {
    for (const id of world.query('position', 'unit')) {
      const position = world.getComponent<Position>(id, 'position');
      const unit = world.getComponent<UnitComponent>(id, 'unit');
      if (
        position?.x === x
        && position.y === y
        && unit?.unitType === 'transport-ship'
        && unit.owner === owner
      ) {
        return id;
      }
    }
    return null;
  }

  // An enemy's foundation nobody has started building is not there for the
  // attacker (unstartedFoundations.ts): the click walks onto its ground.
  function findHostileBuildingAtCell(
    x: number,
    y: number,
    attackerOwner: number,
  ): number | null {
    for (const id of world.query('position', 'building')) {
      const position = world.getComponent<Position>(id, 'position');
      const building = world.getComponent<BuildingComponent>(id, 'building');
      if (
        position
        && building
        && hostile(attackerOwner, building.owner)
        && !isUnstartedFoundation(accessor, id)
        && buildingOccupiesCell(id, x, y)
        && seen(x, y)
      ) {
        return id;
      }
    }
    return null;
  }

  function findHostileWildlifeAtCell(x: number, y: number): number | null {
    for (const id of world.query('position', 'resource')) {
      const position = world.getComponent<Position>(id, 'position');
      const resource = world.getComponent<ResourceComponent>(id, 'resource');
      const wildlife = accessor.get(wildlifeStatesCodec).get(id);
      if (
        position?.x === x
        && position.y === y
        && resource
        && wildlife?.isAlive
        && seen(x, y)
      ) {
        return id;
      }
    }
    return null;
  }

  function findOwnedGarrisonBuildingAtCell(
    x: number,
    y: number,
    owner: number,
    unitType: UnitType,
  ): number | null {
    for (const id of world.query('position', 'building')) {
      const position = world.getComponent<Position>(id, 'position');
      const building = world.getComponent<BuildingComponent>(id, 'building');
      if (
        position
        && building
        && building.owner === owner
        && canGarrisonAt(
          building.buildingType,
          unitType,
          accessor.get(playerCivilizationsCodec).get(building.owner), deps.legacyReplay,
        )
        && buildingOccupiesCell(id, x, y)
      ) {
        const construction = accessor.get(constructionStatesCodec).get(id);
        if (construction && !construction.isComplete) continue;
        return id;
      }
    }
    return null;
  }

  // Ordering a builder onto an EXISTING foundation (AoE2): any cell of the
  // footprint counts, not just the anchor, because that is what the player
  // clicks. No visibility gate — an owner always knows where its own
  // foundation is, which matches findOwnedGarrisonBuildingAtCell above.
  function findOwnedConstructionSiteAtCell(x: number, y: number, owner: number): number | null {
    for (const id of world.query('position', 'building')) {
      const building = world.getComponent<BuildingComponent>(id, 'building');
      if (!building || building.owner !== owner) continue;
      if (!buildingOccupiesCell(id, x, y)) continue;
      const construction = accessor.get(constructionStatesCodec).get(id);
      if (construction && !construction.isComplete) return id;
    }
    return null;
  }

  function distanceToBuilding(id: number, position: Position): number {
    const buildingPosition = world.getComponent<Position>(id, 'position');
    const building = world.getComponent<BuildingComponent>(id, 'building');
    if (!buildingPosition || !building) return Number.POSITIVE_INFINITY;

    const footprint = buildingFootprint(building.buildingType);
    const minX = buildingPosition.x;
    const maxX = buildingPosition.x + footprint.width - 1;
    const minY = buildingPosition.y;
    const maxY = buildingPosition.y + footprint.height - 1;

    const dx =
      position.x < minX ? minX - position.x
      : position.x > maxX ? position.x - maxX
      : 0;
    const dy =
      position.y < minY ? minY - position.y
      : position.y > maxY ? position.y - maxY
      : 0;

    return dx + dy;
  }

  return {
    findResourceAtCell,
    findHostileUnitAtCell,
    findOwnedTransportAtCell,
    findHostileBuildingAtCell,
    findHostileWildlifeAtCell,
    findOwnedGarrisonBuildingAtCell,
    findOwnedConstructionSiteAtCell,
    distanceToBuilding,
  };
}
