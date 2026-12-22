import type { Position } from 'civ-engine';

import { isEnemyOwner } from '../../alliances';
import { isDeCivilianUnit } from '../../deCivilianUnits';
import type { UnitComponent } from '../../types';
import { combatStatesCodec, playerTeamsCodec, wildlifeStatesCodec } from '../bridgeStateSerialize';
import { isCellSeen } from '../humanSight';
import { buildingFootprint, distanceFromBuildingFootprint } from '../pureHelpers';
import { knownDefences, visibleDefences } from '../visibleDefences';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

interface Threat {
  at: Position;
  footprint: { width: number; height: number };
  range: number;
}

const single = { width: 1, height: 1 };

/** Remember observed firing positions until their ground is seen again.
 * Moving enemies and wildlife count only while visible. */
export function scoutClearance(deps: AiPhaseDeps, ctx: AiOwnerContext, sight: number[]) {
  const { accessor, visibility } = deps;
  const { activeWorld: world, owner } = ctx;
  const teams = accessor.get(playerTeamsCodec);
  const buildings = deps.legacyMatchRules
    ? visibleDefences(world, owner, accessor, visibility, sight)
    : knownDefences(world, owner, accessor, visibility);
  const threats: Threat[] = buildings
    .map(d => ({ at: d.anchor, footprint: buildingFootprint(d.buildingType), range: d.attackRange }));
  for (const [id, combat] of accessor.get(combatStatesCodec)) {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (!unit || !isEnemyOwner(teams, owner, unit.owner) || isDeCivilianUnit(unit.unitType)) continue;
    const at = world.getComponent<Position>(id, 'position');
    if (!at || !isCellSeen(visibility, sight, at.x, at.y) || combat.attackDamage <= 0) continue;
    threats.push({ at, footprint: single, range: Math.max(4, combat.attackRange + 1) });
  }
  for (const [id, animal] of accessor.get(wildlifeStatesCodec)) {
    if (!animal.isAlive || !animal.autoAggro) continue;
    const at = world.getComponent<Position>(id, 'position');
    if (!at || !isCellSeen(visibility, sight, at.x, at.y)) continue;
    threats.push({ at, footprint: single, range: animal.aggroRange });
  }

  return (x: number, y: number) => {
    let gap = Infinity;
    for (const threat of threats) {
      const distance = distanceFromBuildingFootprint(threat.at, threat.footprint, { x, y });
      gap = Math.min(gap, distance - threat.range);
    }
    return gap;
  };
}
