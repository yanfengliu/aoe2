// AI planner driver. Runs once per decision interval for each AI owner:
// macro plan, production/research intentions, monk tasks, and attack pushes.

import { type Position, type VisibilityMap } from 'civ-engine';
import type { BuildingComponent, UnitComponent } from '../../types';
import { footprintVisionSources } from '../../buildingVisionSources';
import { effectiveResearchCost } from '../../civBonusEffects';
import { darkAgeFoodSituation } from './aiDarkAgeFarms';
import { buildingFootprint, type GameWorld } from '../pureHelpers';
import {
  AI_BASE_VISION_RADIUS,
  decisionIntervalTicks,
  planForAge,
  villagerTargetsEqual,
  villagerTargetsForAge,
} from '../../ai';
import {
  aiStatesCodec,
  inFlightTechByOwnerCodec,
  playerCivilizationsCodec,
  playerResourcesCodec,
  populationCodec,
  playerTeamsCodec,
  townCenterRefsCodec,
  unitCommandsCodec,
} from '../bridgeStateSerialize';
import type { AiOwnerContext, AiSystemDeps } from './aiSystemTypes';
import { AiPurchases, type FerryBudget, splitPurchaseCommands } from './aiPurchases';
import { buildPendingIntentionMaps, createOwnerProducerHelpers } from './aiSystemGating';
import { runBuildCrewPhase } from './aiBuildCrewPhase';
import { runBuildingPhase } from './aiSystemBuildingPhase';
import { inRaidRadius, rememberBaseSighting, runDefensePhase, scoutThreatensTown } from './aiSystemDefensePhase';
import { withdrawExposedWorkers } from './aiWorkerDanger';
import { runProductionPhase } from './aiSystemProductionPhase';
import { runTradePhase } from './aiTradePhase';
import { runTributePhase } from './aiTributePhase';
import { createFerryRoutes, runFerryPhase } from './aiFerryPhase';
import { runAttackPhase } from './aiSystemAttackPhase';
import { runScoutPhase } from './aiScoutPhase';
import { runHuntPhase } from './aiSystemHuntPhase';
import { unitCanAttack } from '../../prototypeUnitRules';
import { countsForConquestBuilding } from '../../conquest';
import { isEnemyOwner } from '../../alliances';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import { isUnstartedFoundation } from '../unstartedFoundations';

export type { AiSystemDeps } from './aiSystemTypes';

export function registerAiSystem(bridgeDeps: AiSystemDeps): void {
  // The phases never hold a purchase command or the pending queue: each
  // decision buys through its own `AiPurchases` (work 141 M2a-2a).
  const { commands, pendingCommands, deps } = splitPurchaseCommands(bridgeDeps);
  const {
    world,
    humanPlayerId,
    visibility,
    accessor,
    currentEntityId,
    getPlayerAge,
    villagerRebalance,
    countOwnedUnits,
  } = deps;

  const ferryRoutes = createFerryRoutes(world);
  world.registerSystem({
    name: 'prototypeAi',
    phase: 'update',
    execute(activeWorld) {
      // Every owner's Town Center, resolved once per tick. The AI attacks its
      // NEAREST enemy, which for the ordinary two-player match is the human and
      // so is byte-identical to the old humanPlayerId lookup — but gives an AI
      // in the human slot, or a skirmish with several AI players, somebody to
      // fight. Without it two AIs build up forever and never meet.
      const townCentersByOwner = new Map<number, { id: number; position: Position | undefined }>();
      // The Town Centers an ENEMY may know of. The reference names an owner's
      // NEWEST Town Center, which may be a foundation nobody has started
      // building and so hidden from every enemy (unstartedFoundations.ts): an
      // AI marched on the empty site the moment a second one went down. An
      // enemy takes the owner's lowest-id started Town Center instead, or
      // none; the owner's own reference point is left as it is.
      const knownTownCentersByOwner = new Map<number, { id: number; position: Position | undefined }>();
      for (const [refOwner, ref] of accessor.get(townCenterRefsCodec)) {
        const id = currentEntityId(activeWorld, ref);
        if (id === null) continue;
        townCentersByOwner.set(refOwner, {
          id,
          position: activeWorld.getComponent<Position>(id, 'position'),
        });
        const knownId = isUnstartedFoundation(accessor, id)
          ? lowestIdStartedTownCenter(activeWorld, accessor, refOwner)
          : id;
        if (knownId === null) continue;
        knownTownCentersByOwner.set(refOwner, knownId === id
          ? townCentersByOwner.get(refOwner)!
          : { id: knownId, position: activeWorld.getComponent<Position>(knownId, 'position') });
      }
      // The nearest surviving building of an enemy that has NO Town Center —
      // the only thing left to march on once one is razed. Deterministic:
      // owners and ids both sorted, so a replay picks the same building.
      const buildingsOfTownCenterlessOwners = new Map<number, { id: number; position: Position | undefined }>();
      for (const id of [...activeWorld.query('building')].sort((a, b) => a - b)) {
        const building = activeWorld.getComponent<BuildingComponent>(id, 'building');
        if (!building) continue;
        if (knownTownCentersByOwner.has(building.owner)) continue;
        if (buildingsOfTownCenterlessOwners.has(building.owner)) continue;
        // Walls, farms and fish traps must not derail the search for
        // survivors. Troops can still attack visible obstacles on the way.
        if (!countsForConquestBuilding(building.buildingType, deps.legacyMatchRules)
          || isUnstartedFoundation(accessor, id)) continue;
        buildingsOfTownCenterlessOwners.set(building.owner, {
          id,
          position: activeWorld.getComponent<Position>(id, 'position'),
        });
      }
      void humanPlayerId;

      const currentTick = activeWorld.tick;
      const unitCommands = accessor.get(unitCommandsCodec);
      const teams = accessor.get(playerTeamsCodec);

      // Phase 1C — fold pending intentions into the gates aiSystem uses to
      // decide whether to push more (built once per tick, shared across owners).
      const {
        pendingTrainsByBuilding,
        pendingResearchByBuilding,
        pendingResearchKeys,
        pendingBuildsByOwner,
      } = buildPendingIntentionMaps(activeWorld, pendingCommands);

      for (const [owner, state] of accessor.get(aiStatesCodec).entries()) {
        const interval = decisionIntervalTicks(state.difficulty);
        if (state.lastDecisionTick >= 0 && currentTick - state.lastDecisionTick < interval) {
          continue;
        }
        state.lastDecisionTick = currentTick;
        accessor.markDirty(aiStatesCodec);

        const { targetOwner, targetTownCenterId, targetTownCenterPosition } =
          pickAttackTarget(owner, knownTownCentersByOwner, teams, townCentersByOwner.get(owner));
        const ownerTownCenterId = currentEntityId(activeWorld, accessor.get(townCenterRefsCodec).get(owner));
        const ownerTownCenterPosition =
          ownerTownCenterId === null
            ? null
            : activeWorld.getComponent<Position>(ownerTownCenterId, 'position');

        const currentAge = getPlayerAge(owner);
        const nextPlan = planForAge(currentAge);
        if (state.plan !== 'defend' && state.plan !== nextPlan) {
          state.plan = nextPlan;
        }

        // DE's Dark Age split reads the villagers held and the Feudal click (work 144 M2).
        const feudalFood = effectiveResearchCost(accessor.get(playerCivilizationsCodec).get(owner), currentAge, 'feudal-age').food ?? 0;
        const food = currentAge === 'dark-age' ? darkAgeFoodSituation(activeWorld, accessor, owner, ownerTownCenterPosition) : null;
        const farmsOnly = food !== null && food.farms > 0 && food.naturalFoodGatherers === 0 && food.ownSheep === 0 && !food.naturalFoodNearby
          ? food.farms : null;
        const desiredTargets = villagerTargetsForAge(currentAge, {
          farmsOnly,
          villagers: countOwnedUnits(owner, 'villager'),
          feudalClicked: accessor.get(inFlightTechByOwnerCodec).get(owner)?.has('feudal-age') ?? false,
          foodBanked: (accessor.get(playerResourcesCodec).get(owner)?.food ?? 0) >= feudalFood,
        });
        if (!villagerTargetsEqual(state.villagerTargets, desiredTargets)) {
          state.villagerTargets = { ...desiredTargets };
        }
        villagerRebalance(owner, state.villagerTargets);

        // Phase 1C: gates use the raw stockpile directly. DESIGN v17 §6.4 B1/B2
        // make validators best-effort + handlers do the authoritative spend with
        // silent-no-op fallback, so over-acceptance within one decision tick is
        // intentional (the handler picks the affordable subset); the queue-length
        // / pendingResearchKeys / pendingBuildsByOwner gates prevent duplicate spam.
        const stockpile = accessor.get(playerResourcesCodec).get(owner);

        let baseAttackers = 0;
        let passingScout: Position | null = null;
        if (ownerTownCenterId !== null && ownerTownCenterPosition) {
          const { sighting, attackers, scout } = scanBase(
            activeWorld, visibility, owner, ownerTownCenterId, ownerTownCenterPosition, teams, deps.legacyReplay,
          );
          baseAttackers = attackers;
          passingScout = scout ?? null;
          if (sighting) {
            rememberBaseSighting(state, ownerTownCenterPosition, sighting, currentTick, interval, deps.legacyReplay);
          }
        }

        const populationState = accessor.get(populationCodec).get(owner);
        const populationBlocked = Boolean(
          populationState && populationState.current >= populationState.cap,
        );

        const { claimedVillagers, findAvailableVillagerForBuild, findIdleProducerLocal } =
          createOwnerProducerHelpers(
            activeWorld,
            accessor,
            owner,
            unitCommands,
            pendingTrainsByBuilding,
            pendingResearchByBuilding,
            deps.nearestSiteBuilder,
          );

        const ferryBudget: FerryBudget = {};
        const ctx: AiOwnerContext = {
          activeWorld,
          owner,
          state,
          interval,
          currentTick,
          ownerTownCenterId,
          ownerTownCenterPosition,
          baseAttackers, passingScout,
          targetOwner,
          targetTownCenterId,
          targetTownCenterPosition,
          ...lastResortTargetFor(
            owner,
            ownerTownCenterPosition,
            buildingsOfTownCenterlessOwners,
            teams,
          ),
          currentAge,
          stockpile,
          populationBlocked,
          unitCommands,
          claimedVillagers,
          findAvailableVillagerForBuild,
          findIdleProducerLocal,
          pendingTrainsByBuilding,
          pendingResearchByBuilding,
          pendingResearchKeys,
          pendingBuildsByOwner,
          blockedBuildCost: null,
          purchases: new AiPurchases(commands, deps, owner, stockpile, ferryBudget),
        };

        // The ferry directs troops waiting to board while landed units
        // march. Reserve wood until the Dock and ship are funded. A full
        // population still needs a House to release the ship from its queue.
        // Re-crew existing foundations even when holding wood for a ship.
        // Reserve responders before ANY builder is chosen, including
        // the Dock builder. Preserve historical command order on replay.
        if (!deps.legacyReplay) {
          runDefensePhase(deps, ctx);
          withdrawExposedWorkers(deps, ctx);
        }
        const ferry = deps.attacksDisabled ? null : runFerryPhase(deps, ctx, ferryRoutes);
        if (deps.legacyReplay) runDefensePhase(deps, ctx);
        if (!ferry?.reservedWood) {
          runBuildingPhase(deps, ctx);
        } else if (stockpile) {
          if (ferry.houseFirst) runBuildingPhase(deps, ctx, true);
          // Let planners choose other purchases with the surplus. The
          // purchase point counts it only once across all later phases.
          ferryBudget.availableWood = Math.max(0, stockpile.wood - ferry.reservedWood);
          ctx.stockpile = { ...stockpile, wood: ferryBudget.availableWood };
        }
        runBuildCrewPhase(deps, ctx);
        runProductionPhase(deps, ctx);
        const tradePartners = runTradePhase(deps, ctx);
        runTributePhase(deps, ctx);
        // After production, because a villager trained this tick is not idle yet,
        // and before the attack phase, which is about military rather than food.
        runHuntPhase(deps, ctx);
        // The coverage lab turns the attack phase off wholesale: the match
        // then runs to its horizon and the census reads the tech tree.
        if (!deps.attacksDisabled && (!ferry || ferry.landed.size > 0)) {
          runAttackPhase(deps, ctx, tradePartners, ferry?.landed);
        }
        if (!deps.legacyReplay && !deps.attacksDisabled) runScoutPhase(deps, ctx);
      }
    },
  });
}


/** The owner's lowest-id Town Center somebody has started building, or null. */
function lowestIdStartedTownCenter(world: GameWorld, accessor: BridgeStateAccessor, owner: number): number | null {
  let lowest: number | null = null;
  for (const id of world.query('building')) {
    const building = world.getComponent<BuildingComponent>(id, 'building');
    if (building?.owner !== owner || building.buildingType !== 'town-center') continue;
    if (isUnstartedFoundation(accessor, id)) continue;
    if (lowest === null || id < lowest) lowest = id;
  }
  return lowest;
}

/**
 * Prefer a visible enemy close enough to sound the bell. Within each
 * group keep the lowest ID, so tower placement stays deterministic.
 * Scan AI_BASE_VISION_RADIUS from the MIDDLE of the footprint. As in
 * buildingVisionSources.ts, the union of the circles on the footprint's
 * central cells is exactly the cells whose centres lie within the radius of the
 * footprint's centre. Until work 117 (2026-10-11) it was one circle around the
 * top-left cell, which missed what the Town Center saw past its south-east
 * corner and took in ground past its north-west corner that it did not.
 */
export function findBaseSighting(...args: Parameters<typeof scanBase>): Position | null {
  return scanBase(...args).sighting;
}

function scanBase(
  world: GameWorld,
  visibility: Pick<VisibilityMap, 'isVisible'>,
  owner: number,
  townCenterId: number,
  townCenterPosition: Position,
  teams: ReadonlyMap<number, number> = new Map(),
  legacyReplay = false,
): { sighting: Position | null; attackers: number; scout?: Position | null } {
  const building = world.getComponent<BuildingComponent>(townCenterId, 'building');
  if (!building) return { sighting: null, attackers: 0 };
  const scan = footprintVisionSources(
    townCenterPosition,
    buildingFootprint(building.buildingType),
    AI_BASE_VISION_RADIUS,
    world.grid,
  );
  const candidates = new Set<number>();
  for (const cell of scan.cells) {
    for (const id of world.queryInRadius(cell.x, cell.y, scan.radius, 'position', 'unit')) candidates.add(id);
  }
  let raid: Position | null = null;
  let attackers = 0;
  let outer: Position | null = null;
  let passingScout: Position | null = null;
  for (const id of [...candidates].sort((a, b) => a - b)) {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (!unit || !isEnemyOwner(teams, owner, unit.owner)) continue;
    const position = world.getComponent<Position>(id, 'position');
    if (!position || !visibility.isVisible(owner, position.x, position.y)) continue;
    if (legacyReplay) return { sighting: { x: position.x, y: position.y }, attackers: 0 };
    // Keep counting troops after finding the first alarm. A passing cart
    // or woodcutter is a sighting but never a reason to enlarge the guard.
    if (unit.unitType !== 'villager' && unitCanAttack(unit.unitType)) attackers++;
    if (raid) continue;
    if (inRaidRadius(position, townCenterPosition)) {
      // A second visible intruder makes this a raid. Keep the first id.
      const here = { x: position.x, y: position.y };
      if (passingScout) raid = passingScout;
      else if (unit.unitType !== 'scout' || scoutThreatensTown(world, owner, position, townCenterPosition)) raid = here;
      else passingScout = here;
      continue;
    }
    outer ??= { x: position.x, y: position.y };
  }
  return { sighting: raid ?? outer, attackers, scout: passingScout };
}

/**
 * The enemy an AI attacks: the one whose Town Center is NEAREST its own, or —
 * when it has no Town Center left to measure from — any enemy that still has
 * one. Returns nulls when no enemy has a Town Center at all, which is the
 * caller's signal that there is nothing to march at.
 *
 * Nearest-enemy is what makes a multi-player skirmish behave: with two owners
 * it always picks the other one, so the ordinary human-versus-AI match is
 * unchanged.
 */
/**
 * The nearest surviving building of an enemy with no Town Center left, or
 * nulls. Only the attack phase reads this — see `AiOwnerContext`.
 */
export function lastResortTargetFor(
  owner: number,
  ownerPosition: Position | null | undefined,
  buildingsOfTownCenterlessOwners: ReadonlyMap<number, { id: number; position: Position | undefined }>,
  teams: ReadonlyMap<number, number>,
): { lastResortTargetId: number | null; lastResortTargetPosition: Position | null | undefined } {
  let best: { id: number; position: Position | undefined } | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidateOwner of [...buildingsOfTownCenterlessOwners.keys()].sort((a, b) => a - b)) {
    if (!isEnemyOwner(teams, owner, candidateOwner)) continue;
    const building = buildingsOfTownCenterlessOwners.get(candidateOwner)!;
    const distance =
      ownerPosition && building.position
        ? Math.abs(ownerPosition.x - building.position.x)
          + Math.abs(ownerPosition.y - building.position.y)
        : Number.POSITIVE_INFINITY;
    if (best === null || distance < bestDistance) {
      best = building;
      bestDistance = distance;
    }
  }
  return {
    lastResortTargetId: best?.id ?? null,
    lastResortTargetPosition: best?.position ?? null,
  };
}

export function pickAttackTarget(
  owner: number,
  townCentersByOwner: ReadonlyMap<number, { id: number; position: Position | undefined }>,
  teams: ReadonlyMap<number, number> = new Map(),
  // Where the AI measures from: its own Town Center as its reference names
  // it, which the map of what enemies may know need not hold (work 121).
  own: { id: number; position: Position | undefined } | undefined = townCentersByOwner.get(owner),
): {
  targetOwner: number | null;
  targetTownCenterId: number | null;
  targetTownCenterPosition: Position | null | undefined;
} {
  let best: { owner: number; id: number; position: Position | undefined } | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  // Sorted by owner id rather than map order, so the tie-break below is a
  // property of the game state and not of insertion order — a replay must pick
  // the same enemy every time it is played.
  const candidates = [...townCentersByOwner.keys()].sort((a, b) => a - b);
  for (const candidateOwner of candidates) {
    const townCenter = townCentersByOwner.get(candidateOwner)!;
    // An ally is not a target. With no teams recorded every owner is its own
    // side, so a free-for-all is unchanged.
    if (!isEnemyOwner(teams, owner, candidateOwner)) continue;
    const distance =
      own?.position && townCenter.position
        ? Math.abs(own.position.x - townCenter.position.x)
          + Math.abs(own.position.y - townCenter.position.y)
        : Number.POSITIVE_INFINITY;
    // Strictly-less keeps the FIRST of equal distances, which after the sort
    // above is the lowest owner id.
    if (best === null || distance < bestDistance) {
      best = { owner: candidateOwner, ...townCenter };
      bestDistance = distance;
    }
  }
  if (best === null) {
    return { targetOwner: null, targetTownCenterId: null, targetTownCenterPosition: null };
  }
  return {
    targetOwner: best.owner,
    targetTownCenterId: best.id,
    targetTownCenterPosition: best.position,
  };
}
