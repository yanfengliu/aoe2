// AI attack phase: maintains the owner's attack group (prunes dead units, adds
// new military), and — once the group meets the age-scaled threshold — issues
// attack/move intentions, preferring the TARGET enemy's villager, then visible
// enemy units/buildings, then that enemy's Town Center. Rams on a push
// first look for a reachable building (aiRamObjectives).
//
// The target is the owner's nearest enemy (aiSystem.pickAttackTarget), not the
// human player. Looking it up on the human alone meant an AI occupying the
// human slot had nobody to attack, and no AI ever attacked another AI.
//
// No order at a target inside the unit's minimum range (spec §10.4): the attack
// step holds its fire there for as long as the order stands, and the AI kept
// any order whose target lived, so an AI Onager ordered at a house beside it
// never fired again (defect register, 2026-09-26). Every order an AI-owned unit
// carries is the AI's own, so one whose target has come inside is not kept: it
// is replaced as soon as the AI has a target the unit can fire at, and stands
// until then.

import { type Position } from 'civ-engine';
import { getBuildingFootprint } from '../../../content/buildingFootprints';
import type { BuildingComponent, ResourceComponent, UnitComponent, VisionSourceComponent } from '../../types';
import { attackGroupSize } from '../../ai';
import { countsForConquestBuilding } from '../../conquest';
import { RAM_LINE } from '../../aiSiege';
import { sightedApproach } from './aiSightedApproach';
import { searchAfterLastBuilding } from './aiEndgameSearch';
import { isWallLineBuilding } from '../../gates';
import { activeAssaults, ramObjective } from './aiRamObjectives';
import { firesProjectile, isSiegeUnit, unitMinAttackRange } from '../../prototypeUnitRules';
import { combatStatesCodec, wildlifeStatesCodec } from '../bridgeStateSerialize';
import { distanceFromBuildingFootprint, manhattanDistance, type GameWorld } from '../pureHelpers';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

type TargetKind = 'unit' | 'building' | 'resource';

/**
 * Whether a unit at `position` can fire at `targetId` at all: not when the
 * target is nearer than `minimumRange`, measured as the attack step measures it
 * (attackCommandStep.ts): cells to a unit or an animal, and to a building's
 * nearest footprint cell.
 */
function isOutsideMinimumRange(
  activeWorld: GameWorld,
  minimumRange: number,
  position: Position,
  targetId: number,
  targetKind: TargetKind,
): boolean {
  if (minimumRange <= 0) return true;
  const targetPosition = activeWorld.getComponent<Position>(targetId, 'position');
  if (!targetPosition) return true;
  if (targetKind !== 'building') return manhattanDistance(position, targetPosition) >= minimumRange;
  const building = activeWorld.getComponent<BuildingComponent>(targetId, 'building');
  return !building
    || distanceFromBuildingFootprint(targetPosition, getBuildingFootprint(building.buildingType), position) >= minimumRange;
}

// A new objective must have a firing position. Keep the current job
// if no eligible building is reachable, including a last trade partner.
function alternateBuilding(
  deps: AiPhaseDeps, ctx: AiOwnerContext, id: number, position: Position,
  minimum: number, eligible: (target: number) => boolean, limit: number, deploymentDistance?: number,
  visibleOnly = false,
): number | null {
  const range = deps.accessor.get(combatStatesCodec).get(id)?.attackRange;
  if (range === undefined) return null;
  // The old order advances after this decision. A packed trebuchet already
  // in range will start unpacking before the queued replacement arrives.
  const stationary = deps.isTrebuchetStationary(id)
    || (deploymentDistance !== undefined && deploymentDistance >= minimum && deploymentDistance <= range);
  const canApproach = sightedApproach(deps, ctx, id, position, visibleOnly);
  return deps.findPreferredVisibleEnemyBuilding(ctx.owner, position, minimum, (target, distance) =>
    distance <= limit && eligible(target)
      && (distance <= range || (!stationary && canApproach(target, minimum, range))));
}

export function runAttackPhase(
  deps: AiPhaseDeps,
  ctx: AiOwnerContext,
  tradePartners: ReadonlySet<number>,
  landed?: ReadonlySet<number>,
): void {
  const {
    accessor,
    currentEntityId,
    findOwnedUnitOnMap,
    ownerHasConquestUnitOnMap,
    ownedMilitaryUnitIdsOnMap,
    findOwnedMilitaryUnits,
    findPreferredVisibleEnemyUnit,
    findPreferredVisibleEnemyBuilding,
    submitUnitAttackIntention,
    submitUnitMoveIntention,
  } = deps;
  const {
    activeWorld,
    owner,
    state,
    currentAge,
    unitCommands,
    targetOwner,
    targetTownCenterId,
    targetTownCenterPosition,
    lastResortTargetId,
    lastResortTargetPosition,
  } = ctx;

  const liveMilitary = ownedMilitaryUnitIdsOnMap(owner);
  state.attackGroup = state.attackGroup.filter((id) => liveMilitary.has(id));
  const militaryUnits = findOwnedMilitaryUnits(owner);
  for (const { id } of militaryUnits) {
    if (!state.attackGroup.includes(id)) {
      state.attackGroup.push(id);
    }
  }

  const threshold = attackGroupSize(currentAge);
  // An undefended Town Center can be taken before the group forms.
  // Once no enemy Town Center remains, targetOwner is null. Small
  // groups then need a visible objective and a route to it (below).
  const undefendedTown = targetOwner !== null && !ownerHasConquestUnitOnMap(targetOwner);
  const shouldPush = state.attackGroup.length >= threshold || undefendedTown;
  // Don't drain the home guard into an existing siege. An assault in
  // progress has its own reinforcement rules and needs actual contact.
  const canFinish = !shouldPush && targetOwner === null && !deps.legacyMatchRules && !ctx.baseAttackers
    && !state.attackGroup.some(id => unitCommands.get(id)?.type === 'attack');

  const searchParty: number[] = [];
  // On Coastal the army removed its own cart income with more targets
  // in sight, then spent 25 minutes below the price of a ram.
  const notPartner = (target: number) => !tradePartners.has(target);
  const objective = (target: number) => {
    const site = activeWorld.getComponent<BuildingComponent>(target, 'building');
    return !!site && countsForConquestBuilding(site.buildingType);
  };
  // Saving an income source for another target only makes sense if
  // that target can help win. Walls and farms can outlive their owner.
  const spareMarket = (target: number) => notPartner(target) && (deps.legacyMatchRules || objective(target));
  let assaults: Set<number> | undefined;
  for (const id of state.attackGroup) {
    // The ship is still picking up the rest. A land order would block boarding.
    if (landed && !landed.has(id)) continue;
    const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
    const position = activeWorld.getComponent<Position>(id, 'position');
    if (!unit || !position) continue;
    const minimumRange = unitMinAttackRange(unit.unitType);
    const canFireAt = (targetId: number, targetKind: TargetKind): boolean =>
      isOutsideMinimumRange(activeWorld, minimumRange, position, targetId, targetKind);

    // Shared sight from a scout can be a whole map away. A group still
    // forming can answer a local fight, including an enemy in the far
    // edge of this unit's own reach. Filter before ranking so a distant
    // high-priority target cannot conceal a nearby one.
    const limit = shouldPush || deps.legacyReplay ? Infinity : Math.max(
      8, activeWorld.getComponent<VisionSourceComponent>(id, 'visionSource')?.radius ?? 0,
      deps.accessor.get(combatStatesCodec).get(id)?.attackRange ?? 0,
    );
    // A raid once walked straight through the other army as both groups
    // chased distant villagers. Keep a target already in reach, including
    // between strikes. A siege engine stays on its own assignment.
    const intercept = (destination: Position): number | null => {
      if (deps.legacyReplay || isSiegeUnit(unit.unitType)) return null;
      const reach = accessor.get(combatStatesCodec).get(id)?.attackRange;
      if (reach === undefined) return null;
      // A Longbowman can outrange its own sight. Only protect a shot
      // against the raid objective while the army can still see it.
      if (manhattanDistance(position, destination) <= reach
        && deps.visibility.isVisible(owner, destination.x, destination.y)) return null;
      return findPreferredVisibleEnemyUnit(owner, position, minimumRange, reach);
    };
    const currentCommand = unitCommands.get(id);
    if (shouldPush && !deps.legacyReplay && (RAM_LINE as readonly string[]).includes(unit.unitType)) {
      const current = currentCommand?.type === 'attack' && currentCommand.targetEntityKind === 'building'
        ? currentEntityId(activeWorld, currentCommand.targetEntityRef) : null;
      const objective = ramObjective(deps, ctx, id, position, current, tradePartners);
      if (objective !== null) {
        if (objective !== current) submitUnitAttackIntention(id, objective, 'building');
        continue;
      }
    }
    if (currentCommand?.type === 'attack') {
      const targetId = currentEntityId(activeWorld, currentCommand.targetEntityRef);
      if (targetId !== null) {
        const hasUnitTarget =
          currentCommand.targetEntityKind === 'unit'
          && activeWorld.getComponent<UnitComponent>(targetId, 'unit')
          && activeWorld.getComponent<Position>(targetId, 'position');
        if (hasUnitTarget && activeWorld.getComponent<UnitComponent>(targetId, 'unit')?.unitType === 'villager') {
          const closer = intercept(hasUnitTarget);
          if (closer !== null) {
            submitUnitAttackIntention(id, closer, 'unit');
            continue;
          }
        }
        const building = currentCommand.targetEntityKind === 'building'
          ? activeWorld.getComponent<BuildingComponent>(targetId, 'building') : undefined;
        const hasBuildingTarget = building && activeWorld.getComponent<Position>(targetId, 'position');
        let eligible: ((target: number) => boolean) | undefined;
        if (hasBuildingTarget && tradePartners.has(targetId)) {
          eligible = spareMarket;
        } else if (hasBuildingTarget && shouldPush && !deps.legacyReplay
          && unit.unitType !== 'trebuchet' && isWallLineBuilding(building.buildingType)) {
          const support = (assaults ??= activeAssaults(deps, ctx, landed));
          if (support.size) eligible = target => support.has(target);
        }
        if (eligible && hasBuildingTarget) {
          const deploymentDistance = unit.unitType === 'trebuchet'
            ? distanceFromBuildingFootprint(hasBuildingTarget, getBuildingFootprint(building.buildingType), position)
            : undefined;
          const alternate = alternateBuilding(deps, ctx, id, position, minimumRange, eligible, limit,
            deploymentDistance, isWallLineBuilding(building.buildingType));
          if (alternate !== null) {
            submitUnitAttackIntention(id, alternate, 'building');
            continue;
          }
        }
        // A clear shot across a wall costs no approach. Keep siege on
        // the breach and give an active assault first call on its escort.
        if (hasBuildingTarget && !deps.legacyReplay && isWallLineBuilding(building.buildingType)
          && firesProjectile(unit.unitType) && !isSiegeUnit(unit.unitType)) {
          const range = accessor.get(combatStatesCodec).get(id)?.attackRange ?? 0;
          const shot = findPreferredVisibleEnemyUnit(owner, position, minimumRange, range);
          if (shot !== null) {
            submitUnitAttackIntention(id, shot, 'unit');
            continue;
          }
          // A formed group can win from here. First take a clear shot,
          // then look one short advance beyond bow range. Keep firing
          // on the breach when a known wall still closes off that walk.
          if (shouldPush && !deps.legacyMatchRules) {
            const walk = sightedApproach(deps, ctx, id, position, true);
            const nearby = (target: number, distance: number) =>
              distance <= range || (distance <= range + 8 && walk(target, minimumRange, range));
            const site = findPreferredVisibleEnemyBuilding(owner, position, minimumRange,
              (target, distance) => distance <= range && spareMarket(target))
              ?? findPreferredVisibleEnemyBuilding(owner, position, minimumRange,
                (target, distance) => spareMarket(target) && nearby(target, distance))
              ?? (targetOwner === null ? findPreferredVisibleEnemyBuilding(owner, position, minimumRange,
                (target, distance) => objective(target) && nearby(target, distance)) : null);
            if (site !== null) {
              submitUnitAttackIntention(id, site, 'building');
              continue;
            }
          }
        }
        const hasResourceTarget =
          currentCommand.targetEntityKind === 'resource'
          && activeWorld.getComponent<ResourceComponent>(targetId, 'resource')
          && accessor.get(wildlifeStatesCodec).get(targetId)?.isAlive
          && activeWorld.getComponent<Position>(targetId, 'position');
        const keptKind: TargetKind = hasBuildingTarget ? 'building' : hasResourceTarget ? 'resource' : 'unit';
        if ((hasUnitTarget || hasBuildingTarget || hasResourceTarget) && canFireAt(targetId, keptKind)) {
          continue;
        }
      }
    }

    // Phase 1C + iter-1 R2-M2: the `submitUnit*Intention` deps always
    // return true (queue push, handler runs at next tick). The pre-1B
    // `&& submit(...)` early-out idiom relied on the facade returning
    // false when the target was stale; that contract no longer holds,
    // so the chain is split into separate clauses.
    const targetVillagerId =
      targetOwner === null ? null : findOwnedUnitOnMap(targetOwner, 'villager');
    if (shouldPush && targetVillagerId !== null && canFireAt(targetVillagerId, 'unit')) {
      const destination = activeWorld.getComponent<Position>(targetVillagerId, 'position');
      const closer = destination && intercept(destination);
      submitUnitAttackIntention(id, closer ?? targetVillagerId, 'unit');
      continue;
    }

    const visibleTargetId = findPreferredVisibleEnemyUnit(owner, position, minimumRange, limit);
    if (visibleTargetId !== null) {
      submitUnitAttackIntention(id, visibleTargetId, 'unit');
      continue;
    }

    // A nearby wall on the far side of water must not consume every
    // decision while a reachable building remains in allied sight.
    const visibleBuildingId = canFinish
      ? alternateBuilding(deps, ctx, id, position, minimumRange, () => true, limit)
      : findPreferredVisibleEnemyBuilding(owner, position, minimumRange,
        Number.isFinite(limit) ? (_, distance) => distance <= limit : undefined);
    if (visibleBuildingId !== null) {
      const alternate = tradePartners.has(visibleBuildingId)
        ? alternateBuilding(deps, ctx, id, position, minimumRange, spareMarket, limit) : null;
      submitUnitAttackIntention(id, alternate ?? visibleBuildingId, 'building');
      continue;
    }

    // After the enemy Town Centers fall, a smaller group can still
    // reach a building spotted by another unit. Do not use the hidden
    // survivor list or the last-resort location to direct this attack.
    if (canFinish && !currentCommand && !deps.hasPendingUnitCommand(id)) {
      const target = alternateBuilding(deps, ctx, id, position, minimumRange, objective, Infinity);
      if (target !== null) {
        const alternate = tradePartners.has(target)
          ? alternateBuilding(deps, ctx, id, position, minimumRange, t => objective(t) && notPartner(t), Infinity) : null;
        submitUnitAttackIntention(id, alternate ?? target, 'building');
        continue;
      }
    }

    // An Imperial group cut down below nine can still finish a siege.
    // Check home first, keep existing orders and send only idle units
    // with a route to a defended objective already under attack.
    if (!shouldPush && !currentCommand && !deps.legacyReplay && currentAge === 'imperial-age') {
      const support = (assaults ??= activeAssaults(deps, ctx, landed, true));
      if (support.size) {
        const target = alternateBuilding(deps, ctx, id, position, minimumRange, other => support.has(other), Infinity);
        if (target !== null) submitUnitAttackIntention(id, target, 'building');
      }
    }

    if (shouldPush) {
      if (targetTownCenterId !== null) {
        if (canFireAt(targetTownCenterId, 'building')) {
          submitUnitAttackIntention(id, targetTownCenterId, 'building');
        }
        continue;
      }

      if (targetTownCenterPosition) {
        submitUnitMoveIntention(id, targetTownCenterPosition);
        continue;
      }

      // Nothing with a Town Center left to march on. An enemy that still holds
      // a BUILDING is still alive by the conquest rule, so it is still a
      // target — without this the army idles beside a base it cannot finish
      // and the match never ends (`gold-rush`: owner 2 held a blacksmith and a
      // house with zero units from tick 48,000 to the horizon).
      if (lastResortTargetId !== null) {
        if (canFireAt(lastResortTargetId, 'building')) {
          submitUnitAttackIntention(id, lastResortTargetId, 'building');
        }
        continue;
      }
      if (lastResortTargetPosition) {
        submitUnitMoveIntention(id, lastResortTargetPosition);
      } else if (!deps.legacyReplay && targetOwner === null) {
        searchParty.push(id);
      }
    }
  }
  if (searchParty.length) searchAfterLastBuilding(deps, ctx, searchParty);
}
