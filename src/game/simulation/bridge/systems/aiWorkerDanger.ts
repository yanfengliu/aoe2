import type { Position } from 'civ-engine';

import { isEnemyOwner } from '../../alliances';
import { isDeCivilianUnit } from '../../deCivilianUnits';
import type { GathererComponent, UnitComponent } from '../../types';
import { aiStatesCodec, combatStatesCodec, playerTeamsCodec, townCenterRefsCodec } from '../bridgeStateSerialize';
import { manhattanDistanceToFootprint } from '../footprintDistance';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import type { RecordPlayerHit } from '../playerHitFeed';
import { buildingFootprint, currentEntityId, manhattanDistance, type GameWorld } from '../pureHelpers';
import { withinTown } from '../approachOrdering';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

const WORKER_WARNING_DISTANCE = 4;

// Listen at impact alongside the HUD. Reading the transient hit feed
// would lose a warning when a save falls between two AI decisions.
export function withWorkerWarnings(
  world: GameWorld, accessor: BridgeStateAccessor, record: RecordPlayerHit,
): RecordPlayerHit {
  return (attackerId, from, id) => {
    record(attackerId, from, id);
    if (from === null) return;
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (unit?.unitType !== 'villager') return;
    const ai = accessor.get(aiStatesCodec).get(unit.owner);
    if (!ai || !isEnemyOwner(accessor.get(playerTeamsCodec), unit.owner, from)) return;
    const town = currentEntityId(world, accessor.get(townCenterRefsCodec).get(unit.owner));
    const home = town === null ? null : world.getComponent<Position>(town, 'position');
    const at = world.getComponent<Position>(id, 'position');
    const worker = world.getEntityRef(id);
    if (!worker || !at || !home || !withinTown(at.x, at.y, home)) return;
    const hits = ai.workerHits?.filter(hit => hit.id !== id) ?? [];
    hits.push({ ...worker, tick: world.tick + 1 });
    ai.workerHits = hits;
    accessor.markDirty(aiStatesCodec);
  };
}

// The retreat order ends one step from the Town Center. Recognize the
// same destination when reserving workers and when calling them inside.
export function retreatDestination(target: Position, home: Position): boolean {
  return manhattanDistanceToFootprint(target, home, buildingFootprint('town-center')) === 1;
}

// A far wood line cannot ring the bell for the whole town. Give only the
// workers in immediate danger a normal walk back to the town perimeter.
// A standing order owns the walk across subsequent decisions.
export function withdrawExposedWorkers(deps: AiPhaseDeps, ctx: AiOwnerContext): void {
  const { activeWorld: world, owner, ownerTownCenterPosition: home, ownerTownCenterId: town } = ctx;
  if (!home || town === null) return;
  // Claims expire every decision. Keep a return to this perimeter
  // reserved even after sight is lost. The move clears on arrival.
  for (const [id, order] of ctx.unitCommands) {
    if (order.type !== 'move' || !retreatDestination(order.target, home)) continue;
    const worker = world.getComponent<UnitComponent>(id, 'unit');
    if (worker?.owner === owner && worker.unitType === 'villager') ctx.claimedVillagers.add(id);
  }

  const teams = deps.accessor.get(playerTeamsCodec);
  const combat = deps.accessor.get(combatStatesCodec);
  const nearby: Position[] = [];
  for (const id of world.query('position', 'unit')) {
    const u = world.getComponent<UnitComponent>(id, 'unit')!;
    if (!isEnemyOwner(teams, owner, u.owner) || isDeCivilianUnit(u.unitType)) continue;
    if ((combat.get(id)?.attackDamage ?? 0) <= 0) continue;
    const p = world.getComponent<Position>(id, 'position')!;
    if (deps.visibility.isVisible(owner, p.x, p.y)) nearby.push(p);
  }
  if (!nearby.length) return;

  for (const id of world.query('position', 'unit', 'gatherer')) {
    const u = world.getComponent<UnitComponent>(id, 'unit')!;
    if (u.owner !== owner || u.unitType !== 'villager') continue;
    if (ctx.unitCommands.has(id) || ctx.claimedVillagers.has(id)) continue;
    const job = world.getComponent<GathererComponent>(id, 'gatherer')!;
    if (job.hasExplicitGatherOrder || job.task === 'to-dropoff') continue;
    const p = world.getComponent<Position>(id, 'position')!;
    if (withinTown(p.x, p.y, home)) continue;
    if (!nearby.some(enemy => manhattanDistance(p, enemy) <= WORKER_WARNING_DISTANCE)) continue;
    const path = deps.findBuildingApproachPlan(id, town, 1, world, true);
    if (path && deps.submitUnitMoveIntention(id, path.destination)) ctx.claimedVillagers.add(id);
  }
}
