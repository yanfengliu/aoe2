import type { Position, VisibilityMap } from 'civ-engine';

import { isEnemyOwner } from '../alliances';
import type { BuildingComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { buildingCombatStatesCodec, constructionStatesCodec, playerTeamsCodec } from './bridgeStateSerialize';
import type { StaticDefenceView } from './enemyDefenceRange';
import { isFootprintSeen, readSightOwners } from './humanSight';
import { buildingFootprint, type GameWorld } from './pureHelpers';

export type Defence = Pick<StaticDefenceView, 'anchor' | 'buildingType' | 'attackRange'>;

// Estimate one cell beyond the base range. Neither a scout nor a collector
// knows the other team's research or can see behind the fog.
export function visibleDefences(
  world: GameWorld, owner: number, accessor: BridgeStateAccessor, visibility: VisibilityMap,
  sight = readSightOwners(accessor, owner),
): Defence[] {
  const teams = accessor.get(playerTeamsCodec);
  const construction = accessor.get(constructionStatesCodec);
  const threats: Defence[] = [];
  for (const [id, combat] of accessor.get(buildingCombatStatesCodec)) {
    const building = world.getComponent<BuildingComponent>(id, 'building');
    const at = world.getComponent<Position>(id, 'position');
    if (!at || !building || !isEnemyOwner(teams, owner, building.owner)) continue;
    const footprint = buildingFootprint(building.buildingType);
    if (!isFootprintSeen(visibility, sight, at.x, at.y, footprint.width, footprint.height)) continue;
    if (construction.get(id)?.isComplete === false) continue;
    threats.push({ anchor: at, buildingType: building.buildingType, attackRange: combat.attackRange + 1 });
  }
  return threats;
}
