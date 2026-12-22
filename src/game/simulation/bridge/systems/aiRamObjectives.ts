import type { Position } from 'civ-engine';
import type { BuildingComponent, BuildingType, UnitComponent } from '../../types';
import { sightedApproach } from './aiSightedApproach';
import { isWallLineBuilding } from '../../gates';
import { countsForConquestBuilding } from '../../conquest';
import { getBuildingFootprint } from '../../../content/buildingFootprints';
import { unitMinAttackRange } from '../../prototypeUnitRules';
import { distanceFromBuildingFootprint } from '../pureHelpers';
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

// A unit which arrived earlier may still be chipping at the perimeter
// after the rest of the group has found a way inside. Only support an
// actual assault by this group. The caller checks current visibility,
// allegiance and a firing position for the particular helper.
export function activeAssaults(
  deps: AiPhaseDeps, ctx: AiOwnerContext, landed?: ReadonlySet<number>, requireContact = false,
): Set<number> {
  const targets = new Set<number>();
  for (const id of ctx.state.attackGroup) {
    if (landed && !landed.has(id)) continue;
    const order = ctx.unitCommands.get(id);
    if (order?.type !== 'attack' || order.targetEntityKind !== 'building') continue;
    const target = deps.currentEntityId(ctx.activeWorld, order.targetEntityRef);
    if (target === null || targets.has(target)) continue;
    const building = ctx.activeWorld.getComponent<BuildingComponent>(target, 'building');
    if (!building || priority(building.buildingType) > 1) continue;
    if (requireContact) {
      // An order on the way to a distant sighting must not pull a
      // second wave out of town. Use the attack step's footprint range.
      const kind = building.buildingType;
      if (kind !== 'castle' && kind !== 'town-center' && kind !== 'wonder') continue;
      const unit = ctx.activeWorld.getComponent<UnitComponent>(id, 'unit');
      const from = ctx.activeWorld.getComponent<Position>(id, 'position');
      const to = ctx.activeWorld.getComponent<Position>(target, 'position');
      const range = deps.accessor.get(combatStatesCodec).get(id)?.attackRange;
      if (!unit || !from || !to || range === undefined) continue;
      const distance = distanceFromBuildingFootprint(to, getBuildingFootprint(kind), from);
      if (distance < unitMinAttackRange(unit.unitType) || distance > range) continue;
    }
    targets.add(target);
  }
  return targets;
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
  const score = (entity: number, type: BuildingType) => {
    if (tradePartners.has(entity)) return 6;
    // Keep a blocked route breachable without ranking a spare wall or
    // empty field ahead of a reachable final Market.
    const tier = priority(type);
    return !deps.legacyMatchRules && tradePartners.size && !countsForConquestBuilding(type) ? tier + 3 : tier;
  };
  const rank = building && current !== null ? score(current, building.buildingType) : Infinity;
  if (!rank) return current;
  const range = deps.accessor.get(combatStatesCodec).get(id)?.attackRange;
  if (range === undefined) return null;
  // Don't infer a gap from live occupants hidden under fog. When a
  // perimeter is visible, prefer a breach to a speculative detour.
  const visible = visibleEnemyBuildings(deps, ctx.owner, position);
  const screened = visible.some(t => isWallLineBuilding(t.building.buildingType));
  const approach = sightedApproach(deps, ctx, id, position, screened);
  const candidates = visible
    .filter(t => score(t.id, t.building.buildingType) < rank)
    .sort((a, b) => score(a.id, a.building.buildingType) - score(b.id, b.building.buildingType)
      || a.distance - b.distance || a.id - b.id);
  for (const target of candidates) {
    if (target.distance <= range || approach(target.id, 0, range)) {
      return target.id;
    }
  }
  return current;
}
