import type { Position, VisibilityMap } from 'civ-engine';

import { isEnemyOwner } from '../alliances';
import { createBuildingCombatState } from '../prototypeBuildingRules';
import type { BuildingComponent, BuildingType } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { buildingCombatStatesCodec, constructionStatesCodec, lastSeenStaticCodec, playerTeamsCodec } from './bridgeStateSerialize';
import type { StaticDefenceView } from './enemyDefenceRange';
import { isFootprintSeen, readSightOwners } from './humanSight';
import { buildingFootprint, type GameWorld } from './pureHelpers';

export type Defence = Pick<StaticDefenceView, 'anchor' | 'buildingType' | 'attackRange'>;

type Sighting = Defence & { id: number; owner: number };

// Estimate one cell beyond the base range. Neither a scout nor a collector
// knows the other team's research or can see behind the fog.
export function visibleDefences(
  world: GameWorld, owner: number, accessor: BridgeStateAccessor, visibility: VisibilityMap,
  sight = readSightOwners(accessor, owner),
): Sighting[] {
  const teams = accessor.get(playerTeamsCodec);
  const construction = accessor.get(constructionStatesCodec);
  const threats: Sighting[] = [];
  for (const [id, combat] of accessor.get(buildingCombatStatesCodec)) {
    const building = world.getComponent<BuildingComponent>(id, 'building');
    const at = world.getComponent<Position>(id, 'position');
    if (!at || !building || !isEnemyOwner(teams, owner, building.owner)) continue;
    const footprint = buildingFootprint(building.buildingType);
    if (!isFootprintSeen(visibility, sight, at.x, at.y, footprint.width, footprint.height)) continue;
    if (construction.get(id)?.isComplete === false) continue;
    threats.push({ id, owner: building.owner, anchor: at, buildingType: building.buildingType, attackRange: combat.attackRange + 1 });
  }
  return threats;
}

// Do not consult the live components of a remembered building. Losing
// sight, reusing its ID or razing it under fog cannot open a route.
export function knownDefences(
  world: GameWorld, owner: number, accessor: BridgeStateAccessor, visibility: VisibilityMap,
): Defence[] {
  const sight = readSightOwners(accessor, owner);
  const threats: Defence[] = visibleDefences(world, owner, accessor, visibility, sight);
  const memory = accessor.get(lastSeenStaticCodec).get(owner);
  if (!memory) return threats;
  const teams = accessor.get(playerTeamsCodec);
  for (const entry of memory.values()) {
    if (entry.kind !== 'building' || entry.visualVariant === 'construction' || entry.owner === null
      || !isEnemyOwner(teams, owner, entry.owner)) continue;
    const buildingType = entry.entityType as BuildingType;
    const combat = createBuildingCombatState(buildingType);
    if (!combat) continue;
    const { position: anchor, footprintWidth, footprintHeight } = entry;
    if (!isFootprintSeen(visibility, sight, anchor.x, anchor.y, footprintWidth, footprintHeight)) {
      threats.push({ anchor, buildingType, attackRange: combat.attackRange + 1 });
    }
  }
  return threats;
}
