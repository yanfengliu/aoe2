import type { Position } from 'civ-engine';
import type { BuildingComponent, BuildingType } from '../../types';
import { combatStatesCodec } from '../bridgeStateSerialize';
import { visibleEnemyBuildings } from '../targetFindingOps';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

// The ordinary group avoids the long work of removing a Town Center.
// The ram line exists to do that work. A closer wall is a fallback only
// when a more important objective has no open approach.
function priority(type: BuildingType): number {
  switch (type) {
    case 'wonder': return 0;
    case 'town-center':
    case 'castle':
    case 'watch-tower':
    case 'bombard-tower': return 1;
    case 'barracks':
    case 'archery-range':
    case 'stable':
    case 'siege-workshop':
    case 'monastery':
    case 'dock': return 2;
    case 'house':
    case 'farm':
    case 'fish-trap':
    case 'outpost': return 4;
    case 'stone-wall':
    case 'palisade-wall':
    case 'stone-gate':
    case 'palisade-gate': return 5;
    default: return 3;
  }
}

/** During a push, replace a chase or a minor objective when a more useful
 * building comes into sight. Don't reset an attack on every decision, or
 * chase equal priorities around town. The attack step already cancels a
 * lost, converted or unreachable target. */
export function ramObjective(
  deps: AiPhaseDeps, ctx: AiOwnerContext, id: number, position: Position, current: number | null,
  tradePartners: ReadonlySet<number>,
): number | null {
  const building = current === null ? undefined : ctx.activeWorld.getComponent<BuildingComponent>(current, 'building');
  const score = (entity: number, type: BuildingType) => tradePartners.has(entity) ? 6 : priority(type);
  const rank = building && current !== null ? score(current, building.buildingType) : Infinity;
  if (!rank) return current;
  const range = deps.accessor.get(combatStatesCodec).get(id)?.attackRange;
  if (range === undefined) return null;
  const candidates = visibleEnemyBuildings(deps, ctx.owner, position)
    .filter(t => score(t.id, t.building.buildingType) < rank)
    .sort((a, b) => score(a.id, a.building.buildingType) - score(b.id, b.building.buildingType)
      || a.distance - b.distance || a.id - b.id);
  for (const target of candidates) {
    if (target.distance <= range || deps.findBuildingApproachPlan(id, target.id, range, ctx.activeWorld)) {
      return target.id;
    }
  }
  return current;
}
