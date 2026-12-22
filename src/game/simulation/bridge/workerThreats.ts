import type { Position, VisibilityMap } from 'civ-engine';
import { isEnemyOwner } from '../alliances';
import { isDeCivilianUnit } from '../deCivilianUnits';
import type { UnitComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { aiStatesCodec, combatStatesCodec, playerTeamsCodec } from './bridgeStateSerialize';
import { manhattanDistance, type GameWorld } from './pureHelpers';

export const WORKER_WARNING_DISTANCE = 4;
interface Attacker extends Position { reach: number }

// A moving army leaves no lasting exclusion zone. Both withdrawal and
// assigning the next trip use only soldiers the owner can see right now.
export function visibleRaiders(
  world: GameWorld, owner: number, accessor: BridgeStateAccessor, sight: VisibilityMap,
): Attacker[] {
  const teams = accessor.get(playerTeamsCodec);
  const combat = accessor.get(combatStatesCodec);
  const soldiers: Attacker[] = [];
  for (const id of world.query('position', 'unit')) {
    const u = world.getComponent<UnitComponent>(id, 'unit')!;
    if (!isEnemyOwner(teams, owner, u.owner) || isDeCivilianUnit(u.unitType)) continue;
    const weapon = combat.get(id);
    if (!weapon || weapon.attackDamage <= 0) continue;
    const { x, y } = world.getComponent<Position>(id, 'position')!;
    if (sight.isVisible(owner, x, y)) soldiers.push({ x, y, reach: Math.max(WORKER_WARNING_DISTANCE, weapon.attackRange) });
  }
  return soldiers;
}

export type ThreatenedSites = (world: GameWorld, owner: number) => ((site: Position) => boolean) | undefined;

// All automatic assignments in the same economy pass see the same troops.
// No sight or threat data crosses a tick, load or map change.
export function worksiteDanger(accessor: BridgeStateAccessor, sight: VisibilityMap): ThreatenedSites {
  let previous: GameWorld | undefined;
  let tick = -1;
  const owners = new Map<number, ReturnType<ThreatenedSites>>();
  return (world, owner) => {
    if (!accessor.get(aiStatesCodec).has(owner)) return;
    if (world !== previous || tick !== world.tick) {
      owners.clear();
      previous = world;
      tick = world.tick;
    }
    if (!owners.has(owner)) {
      const troops = visibleRaiders(world, owner, accessor, sight);
      owners.set(owner, troops.length ? at => troops.some(u => manhattanDistance(at, u) <= u.reach) : undefined);
    }
    return owners.get(owner);
  };
}
