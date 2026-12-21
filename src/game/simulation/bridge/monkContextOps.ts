// Monk context routing extracted from `unitCommandOps.ts` to keep that file
// under the 500-LOC budget. `routeMonkContextAtEntityCommandDirect` is the
// direct-mutation routing helper used by the `monk.contextAtEntity` handler.
// Body is verbatim from the prior unitCommandOps location, modulo: it accepts
// `setUnitMoveCommandDirect` as a dep (callback) so the move-fallback branch
// can stay inside the new file without circular imports.

import { canCarryRelics } from '../monasticUnits';
import type { EntityRef, Position } from 'civ-engine';
import type { BuildingComponent, ResourceComponent, UnitComponent } from '../types';
import type { GameCommands, GameWorld } from './pureHelpers';
import { monkMayConvert } from '../monasteryTechEffects';
import { isEnemyOwner } from '../alliances';
import { EMPTY_TECH_SET } from '../economyTechEffects';
import type { MonkTask } from './sharedTypes';
import {
  playerTeamsCodec,
  researchedTechnologiesCodec,
  combatStatesCodec,
  monkCarriedRelicCodec,
} from './bridgeStateSerialize';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { isHiddenUnstartedFoundation } from './unstartedFoundations';
import { relicHolder } from './relicGround';

type CivWorld = GameWorld;

export type MonkContextRouteOptions = Pick<
  GameCommands['monk.contextAtEntity'],
  'expectedOwner' | 'intendedTaskKind'
>;

export interface MonkContextOpsDeps {
  legacyReplay?: boolean;
  world: CivWorld;
  accessor: BridgeStateAccessor;
  setMonkTask: (
    monkId: number,
    kind: MonkTask['kind'],
    targetEntityRef: EntityRef,
  ) => boolean;
  getEntityRef: (id: number) => EntityRef | null;
  setUnitMoveCommandDirect: (unitId: number, target: Position) => boolean;
}

export interface MonkContextOps {
  routeMonkContextAtEntityCommandDirect(
    monkId: number,
    targetEntityId: number,
    options?: MonkContextRouteOptions,
  ): boolean;
}

export function createMonkContextOps(deps: MonkContextOpsDeps): MonkContextOps {
  const {
    world,
    accessor,
    setMonkTask,
    getEntityRef,
    setUnitMoveCommandDirect,
  } = deps;

  function routeMonkContextAtEntityCommandDirect(
    monkId: number,
    targetEntityId: number,
    options: MonkContextRouteOptions = {},
  ): boolean {
    const monkUnit = world.getComponent<UnitComponent>(monkId, 'unit');
    if (!monkUnit) return false;
    if (options.expectedOwner !== undefined && monkUnit.owner !== options.expectedOwner) {
      return false;
    }
    const targetPosition = world.getComponent<Position>(targetEntityId, 'position');
    if (!targetPosition) return false;
    const targetEntityRef = getEntityRef(targetEntityId);
    if (!targetEntityRef) return false;

    const targetUnit = world.getComponent<UnitComponent>(targetEntityId, 'unit');
    const targetBuilding = world.getComponent<BuildingComponent>(targetEntityId, 'building');
    const targetResource = world.getComponent<ResourceComponent>(targetEntityId, 'resource');
    const matchesIntendedTask = (kind: MonkTask['kind']): boolean =>
      options.intendedTaskKind === undefined || options.intendedTaskKind === kind;
    const suppressFallback = options.intendedTaskKind !== undefined;

    if (targetUnit) {
      if (targetUnit.owner === monkUnit.owner) {
        const combat = accessor.get(combatStatesCodec).get(targetEntityId);
        if (combat && combat.currentHp < combat.maxHp) {
          return matchesIntendedTask('heal') ? setMonkTask(monkId, 'heal', targetEntityRef) : false;
        }
        return suppressFallback ? false : setUnitMoveCommandDirect(monkId, targetPosition);
      }
      // An ALLY's unit is not a conversion target: the click is a walk, as the
      // ground route and every other unit's right-click treat an ally. Arming
      // the task only for the applier to abandon it left the Monk standing
      // (register 2026-09-24: shared sight puts the ally's units on screen).
      if (!isEnemyOwner(accessor.get(playerTeamsCodec), monkUnit.owner, targetUnit.owner)) {
        return suppressFallback ? false : setUnitMoveCommandDirect(monkId, targetPosition);
      }
      return matchesIntendedTask('convert') ? setMonkTask(monkId, 'convert', targetEntityRef) : false;
    }

    // An occupied hand cannot take a second relic. Falling through to
    // a walk here would cancel a perfectly good trip to the Monastery.
    if (!deps.legacyReplay && targetResource?.resourceType === 'relic'
      && accessor.get(monkCarriedRelicCodec).has(monkId)) return false;

    if (
      targetResource
      && targetResource.resourceType === 'relic'
      // Both the Monk and the mounted Missionary can carry one relic.
      && canCarryRelics(monkUnit.unitType)
      && accessor.get(monkCarriedRelicCodec).get(monkId) === undefined
      // A relic in another Monk's hands is not on the ground (relicGround.ts):
      // the click is a walk to where it is, as on any unit.
      && relicHolder(accessor, targetEntityId) === null
    ) {
      return matchesIntendedTask('pickup') ? setMonkTask(monkId, 'pickup', targetEntityRef) : false;
    }

    if (
      targetBuilding
      && targetBuilding.owner === monkUnit.owner
      && targetBuilding.buildingType === 'monastery'
      && accessor.get(monkCarriedRelicCodec).get(monkId) !== undefined
    ) {
      return matchesIntendedTask('deposit') ? setMonkTask(monkId, 'deposit', targetEntityRef) : false;
    }

    // An enemy's foundation nobody has started building is hidden from the
    // Monk's owner (work 121, unstartedFoundations.ts), so an order naming one
    // is not carried out, as an attack order on one is not.
    if (targetBuilding && isHiddenUnstartedFoundation(accessor, targetEntityId, targetBuilding.owner, monkUnit.owner)) {
      return false;
    }

    // Redemption (v0.3.100): an ENEMY building becomes a conversion target
    // once the technology is in. Eligibility — the never-convertible list,
    // the wall line, and the technology itself — lives in monkMayConvert,
    // asked HERE so an ineligible click stays an ordinary walk instead of
    // arming a task the applier would only abandon.
    if (
      targetBuilding
      && isEnemyOwner(accessor.get(playerTeamsCodec), monkUnit.owner, targetBuilding.owner)
      && monkMayConvert(
        { kind: 'building', buildingType: targetBuilding.buildingType },
        accessor.get(researchedTechnologiesCodec).get(monkUnit.owner) ?? EMPTY_TECH_SET,
      )
    ) {
      return matchesIntendedTask('convert') ? setMonkTask(monkId, 'convert', targetEntityRef) : false;
    }

    return suppressFallback ? false : setUnitMoveCommandDirect(monkId, targetPosition);
  }

  return { routeMonkContextAtEntityCommandDirect };
}
