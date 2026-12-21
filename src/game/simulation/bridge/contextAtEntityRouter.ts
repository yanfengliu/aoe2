// Right-click ON AN ENTITY. The sibling of `contextRouter`, which handles a
// right-click on a CELL — this repo routes right-click twice, and a rule that
// belongs to right-click has to land in both. Split out of `unitCommandOps` for
// the 500-line budget.

import type { Position } from 'civ-engine';

import type {
  BuildingComponent,
  ResourceComponent,
  UnitComponent,
} from '../types';
import { gathersResources } from '../unitDomain';
import { canBoardTransport } from '../transportShip';
import { canGarrisonAt } from '../prototypeBuildingRules';
import type { GameWorld } from './pureHelpers';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { constructionStatesCodec, playerCivilizationsCodec, playerTeamsCodec, wildlifeStatesCodec } from './bridgeStateSerialize';
import { isEnemyOwner } from '../alliances';

export function createContextAtEntityRouter(deps: {
  world: GameWorld;
  deliver?: (id: number, buildingId: number) => boolean;
  legacyReplay: boolean;
  accessor: BridgeStateAccessor;
  setUnitAttackCommandDirect: (
    unitId: number,
    targetEntityId: number,
    kind: 'unit' | 'building' | 'resource',
  ) => boolean;
  setUnitBuildCommandDirect: (unitId: number, buildingId: number) => boolean;
  tryRepairCharge: (
    unitId: number,
    targetEntityId: number,
    targetBuilding: BuildingComponent,
  ) => boolean;
  tryRepairUnitCharge: (unitId: number, targetEntityId: number) => boolean;
  boardTransport: (unitId: number, transportId: number, onlyThis?: boolean) => boolean;
  orderGarrison: (unitId: number, buildingId: number) => boolean;
  setUnitGatherCommandDirect: (unitId: number, resourceId: number) => boolean;
  setUnitMoveCommandDirect: (unitId: number, target: Position) => boolean;
  orderTradeRoute: (unitId: number, marketId: number) => boolean;
}) {
  const {
    world,
    accessor,
    setUnitAttackCommandDirect,
    setUnitBuildCommandDirect,
    tryRepairCharge,
    tryRepairUnitCharge,
    orderGarrison,
    setUnitGatherCommandDirect,
    setUnitMoveCommandDirect,
    orderTradeRoute,
  } = deps;

  function routeUnitContextAtEntityCommandDirect(
    unitId: number,
    targetEntityId: number,
    allowGarrison: boolean,
    forceAttack = false,
  ): boolean {
    const unit = world.getComponent<UnitComponent>(unitId, 'unit');
    const targetPosition = world.getComponent<Position>(targetEntityId, 'position');
    if (!unit || !targetPosition) return false;

    const targetUnit = world.getComponent<UnitComponent>(targetEntityId, 'unit');
    if (targetUnit && targetUnit.owner !== unit.owner) {
      // Teams (v0.3.102): a plain right-click on an ALLY is a walk to them,
      // never friendly fire — with Ctrl held it is the explicit attack AoE2
      // reserves for deliberate treachery. Enemies attack either way.
      const hostile = isEnemyOwner(accessor.get(playerTeamsCodec), unit.owner, targetUnit.owner);
      if (hostile || forceAttack) {
        return setUnitAttackCommandDirect(unitId, targetEntityId, 'unit');
      }
      return setUnitMoveCommandDirect(unitId, targetPosition);
    }

    if (!deps.legacyReplay && targetUnit?.unitType === 'transport-ship' && canBoardTransport(unit.unitType)) {
      if (!allowGarrison && tryRepairUnitCharge(unitId, targetEntityId)) return true;
      return deps.boardTransport(unitId, targetEntityId, forceAttack);
    }

    // A villager right-clicking a friendly damaged siege engine or ship
    // repairs it (spec §8.1, v0.3.107) — the mechanical counterpart of the
    // building-repair branch below. A full-HP or organic target falls
    // through to the ordinary move.
    if (targetUnit && tryRepairUnitCharge(unitId, targetEntityId)) {
      return true;
    }

    const targetBuilding = world.getComponent<BuildingComponent>(targetEntityId, 'building');
    if (targetBuilding) {
      if (targetBuilding.owner !== unit.owner) {
        const hostileBuilding = isEnemyOwner(
          accessor.get(playerTeamsCodec), unit.owner, targetBuilding.owner,
        );
        // A Trade Cart right-clicked on another player's Market opens a trade
        // route (spec §6.7) — any other player's, ally or enemy, as in AoE2.
        // It has to precede the attack branch: an attack-0 cart "attacking" a
        // Market is nonsense, and the enemy Market is the profitable target.
        const tradesHere = (unit.unitType === 'trade-cart' && targetBuilding.buildingType === 'market')
          || (unit.unitType === 'trade-cog' && targetBuilding.buildingType === 'dock');
        if (tradesHere && orderTradeRoute(unitId, targetEntityId)) {
          return true;
        }
        if (!hostileBuilding && !forceAttack) return setUnitMoveCommandDirect(unitId, targetPosition);
        return setUnitAttackCommandDirect(unitId, targetEntityId, 'building');
      }

      const construction = accessor.get(constructionStatesCodec).get(targetEntityId);
      if (
        construction
        && !construction.isComplete
        && gathersResources(unit.unitType)
        && setUnitBuildCommandDirect(unitId, targetEntityId)
      ) {
        return true;
      }

      // Alt and the computer's alarm both request shelter. Treating those
      // orders as repairs tied up the entire workforce when wood ran out.
      const shelter = allowGarrison
        && canGarrisonAt(
          targetBuilding.buildingType,
          unit.unitType,
          accessor.get(playerCivilizationsCodec).get(targetBuilding.owner), deps.legacyReplay,
        )
        && (!construction || construction.isComplete);
      // A plain click still repairs. Old replays also repaired on Alt.
      if ((!shelter || deps.legacyReplay) && tryRepairCharge(unitId, targetEntityId, targetBuilding)) {
        return true;
      }
      if (shelter) {
        // AoE2 walks the unit to the building and puts it in on arrival. Going
        // in from any distance made garrison a free escape from anything
        // chasing the unit — so a unit already standing against the building
        // enters now, and everyone else gets a walk order that ends in the
        // same place.
        return orderGarrison(unitId, targetEntityId);
      }
      if (deps.deliver?.(unitId, targetEntityId)) return true;
    }

    const targetResource = world.getComponent<ResourceComponent>(targetEntityId, 'resource');
    const wildlife = accessor.get(wildlifeStatesCodec).get(targetEntityId);
    if (targetResource && wildlife?.isAlive) {
      return setUnitAttackCommandDirect(unitId, targetEntityId, 'resource');
    }

    if ((unit.unitType === 'villager' || (!deps.legacyReplay && unit.unitType === 'fishing-ship'))
      && setUnitGatherCommandDirect(unitId, targetEntityId)) {
      return true;
    }

    return setUnitMoveCommandDirect(unitId, targetPosition);
  }

  return routeUnitContextAtEntityCommandDirect;
}
