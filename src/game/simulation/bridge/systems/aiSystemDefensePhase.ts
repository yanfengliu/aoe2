// AI defence phase: the town bell. When enemies are inside the base, the AI's
// villagers stop working and take cover in the Town Center until it passes.
//
// Measured on the default map before this existed: in an AI-vs-AI match both
// sides lost entire villager forces to raids neither answered — one side was
// down from 23 villagers to zero by tick 10000 while its stockpile sat
// untouched. The economy fixes that made the AI play at all are what exposed
// this: a frozen AI never gets raided.

import { retreatDestination } from './aiWorkerDanger';
import { footprintCentre } from '../footprintDistance';
import { SHELTER_RADIUS, withinTown } from '../approachOrdering';
import type { Position } from 'civ-engine';

import type { AiState } from '../../ai';
import type { BuildingComponent, UnitComponent } from '../../types';
import { buildingGarrisonCapacity } from '../../prototypeBuildingRules';
import { garrisonedByBuildingCodec, playerCivilizationsCodec } from '../bridgeStateSerialize';
import { buildingFootprint, distanceFromBuildingFootprint, manhattanDistance, type GameWorld } from '../pureHelpers';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

// How close to the Town Center an enemy has to be before the AI reads it as a
// raid on the base rather than a skirmish somewhere on the map. Tighter than
// the sighting scan (AI_BASE_VISION_RADIUS, 12) on purpose: a scout passing the
// edge of vision is not a reason to stop gathering.
const RAID_RADIUS = 8;
// How long after the last sighting the AI keeps everyone inside. Long enough
// that a raider circling the base does not cause a stream of in-and-out, short
// enough that the economy restarts promptly once it leaves.
const ALL_CLEAR_INTERVALS = 4;

export function inRaidRadius(position: Position, townCenter: Position, legacyReplay = false): boolean {
  const centre = legacyReplay ? townCenter : footprintCentre(townCenter, buildingFootprint('town-center'));
  return manhattanDistance(position, centre) <= RAID_RADIUS;
}

// A lone Scout brushing past the town edge sent nine villagers into
// shelter. Their first food delivery after the walk back was 89 seconds
// later. Keep watch when the rider closes on a worker or the town.
export function scoutThreatensTown(
  world: GameWorld, owner: number, scout: Position, town: Position,
): boolean {
  if (distanceFromBuildingFootprint(town, buildingFootprint('town-center'), scout) <= 2) return true;
  for (const id of world.queryInRadius(scout.x, scout.y, 2, 'position', 'unit')) {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (unit?.owner !== owner || unit.unitType !== 'villager') continue;
    if (manhattanDistance(world.getComponent<Position>(id, 'position')!, scout) <= 2) return true;
  }
  return false;
}

// A distant unit is still useful for tower placement. It must neither
// replace a recent alarm nor keep that alarm alive by refreshing its tick.
export function rememberBaseSighting(
  state: AiState, home: Position, sighting: Position, tick: number, interval: number, legacyReplay = false,
): void {
  if (!legacyReplay && !inRaidRadius(sighting, home)
    && state.lastEnemySightingTick >= 0 && state.lastEnemySightingPosition
    && inRaidRadius(state.lastEnemySightingPosition, home)
    && tick - state.lastEnemySightingTick <= interval * ALL_CLEAR_INTERVALS) return;
  state.lastEnemySightingTick = tick;
  state.lastEnemySightingPosition = sighting;
}

export function runDefensePhase(deps: AiPhaseDeps, ctx: AiOwnerContext): void {
  const { accessor, pushUnitContextAtEntityIntention, pushBuildingActionIntention } = deps;
  const {
    activeWorld,
    owner,
    state,
    interval,
    currentTick,
    ownerTownCenterId,
    ownerTownCenterPosition,
    unitCommands,
  } = ctx;
  if (ownerTownCenterId === null || !ownerTownCenterPosition) return;

  const sinceSighting = state.lastEnemySightingTick >= 0
    ? currentTick - state.lastEnemySightingTick
    : Number.POSITIVE_INFINITY;
  const sighting = state.lastEnemySightingPosition;
  const nearby = sighting !== null && inRaidRadius(sighting, ownerTownCenterPosition, deps.legacyReplay);
  const raidOnTheBase = sinceSighting <= interval * 2 && nearby;
  // A distant archer can hit a worker without entering the bell radius.
  // Keep the ordinary grace period, but call only the workers under fire.
  const hits = !deps.legacyReplay && state.workerHits
    ? state.workerHits.filter(hit => currentTick - hit.tick <= interval * ALL_CLEAR_INTERVALS
      && activeWorld.isCurrent(hit) && activeWorld.getComponent<UnitComponent>(hit.id, 'unit')?.owner === owner)
    : [];
  if (!deps.legacyReplay && state.workerHits) {
    if (hits.length) state.workerHits = hits;
    else delete state.workerHits;
  }
  const allClear = sinceSighting > interval * ALL_CLEAR_INTERVALS || (!deps.legacyReplay && !nearby);
  const needsCover = (id: number) => hits.some(hit => hit.id === id);

  const sheltering = accessor.get(garrisonedByBuildingCodec).get(ownerTownCenterId) ?? [];

  const townCenter = activeWorld.getComponent<BuildingComponent>(ownerTownCenterId, 'building');
  if (!townCenter) return;
  const civ = deps.legacyReplay ? undefined : accessor.get(playerCivilizationsCodec).get(owner);
  let room = buildingGarrisonCapacity(townCenter.buildingType, civ) - sheltering.length;
  if (!deps.legacyReplay) {
    // A decision interval is often shorter than a villager's walk. Count
    // active orders for this building, including its current generation.
    // Protect those villagers from reassignment by later phases this tick.
    for (const [id, command] of unitCommands) {
      if (command.type !== 'garrison'
        || deps.currentEntityId(activeWorld, command.buildingRef) !== ownerTownCenterId) continue;
      const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
      const position = activeWorld.getComponent<Position>(id, 'position');
      if (unit?.owner !== owner || !position) continue;
      room--;
      if (unit.unitType !== 'villager') continue;
      // Claims last one decision. Renew during grace and for the
      // return order too, so later phases cannot issue a second order.
      ctx.claimedVillagers.add(id);
      if (allClear && !needsCover(id)) deps.submitUnitMoveIntention(id, position);
    }
  }
  if (allClear && sheltering.length > 0) {
    // A hit outside a full shelter cannot hold everyone else inside.
    // An earlier general alarm can also end during one worker's grace.
    const leaving = sheltering.filter(id => !needsCover(id));
    // A wounded responder can come through the door before the
    // command runs next tick. Name today's crew throughout the grace.
    if (hits.length === 0) {
      pushBuildingActionIntention(ownerTownCenterId, 'ungarrison');
    } else if (leaving.length) {
      const units = leaving.map(id => activeWorld.getEntityRef(id)!);
      pushBuildingActionIntention(ownerTownCenterId, 'ungarrison', {
        owner, building: activeWorld.getEntityRef(ownerTownCenterId)!, anchor: units[0]!, units,
      });
    }
  }
  if (room <= 0 || (!raidOnTheBase && !hits.length)) return;

  for (const id of activeWorld.query('position', 'unit', 'gatherer')) {
    if (room <= 0) break;
    if (!raidOnTheBase && !hits.some(hit => hit.id === id && currentTick - hit.tick <= interval * 2)) continue;
    const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
    const position = activeWorld.getComponent<Position>(id, 'position');
    if (!unit || !position || unit.owner !== owner || unit.unitType !== 'villager') continue;
    // A woodcutter fleeing to the perimeter has no place reserved yet.
    // Once inside town, let the alarm take that walk over exactly once.
    const order = unitCommands.get(id);
    if (order && (deps.legacyReplay || order.type !== 'move' || !retreatDestination(order.target, ownerTownCenterPosition))) continue;
    if (deps.legacyReplay ? manhattanDistance(position, ownerTownCenterPosition) > SHELTER_RADIUS
      : !withinTown(position.x, position.y, ownerTownCenterPosition)) continue;
    if (!deps.legacyReplay && !deps.findBuildingApproachPlan(id, ownerTownCenterId, 1, activeWorld, 'alarm')) continue;
    pushUnitContextAtEntityIntention(id, ownerTownCenterId, true);
    if (!deps.legacyReplay) ctx.claimedVillagers.add(id);
    room -= 1;
  }
}
