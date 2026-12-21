import type { Position } from 'civ-engine';
// AI building phase: reacts to fresh enemy sightings with a watch tower, then
// pursues a wonder or the next macro build target, honoring the concurrent-build
// cap and pending-intention gates.

import { ownerConstructionCost } from '../ownerCosts';
import type { BuildableBuildingType, BuildingComponent } from '../../types';
import { buildingFootprint } from '../pureHelpers';
import { canAfford, spendResources } from '../../prototypeEconomyRules';
import { blockedBuildTarget, pickNextBuildTarget, shouldPursueWonder } from '../../ai';
import { MINIMUM_FARMS, needsMoreCastleFarms } from '../../aiEconomyPlan';
import { ageUpResourceBuffer, canAffordWithReserve, QUALIFYING_FEUDAL_BUILDINGS } from '../../aiResourceReserve';
import { houseWanted } from '../../aiHousing';
import { deDarkAgeFarmsWanted } from '../../aiDarkAgeBoom';
import { effectiveResearchCost } from '../../civBonusEffects';
import { civDenies } from '../../civTechTree';
import { darkAgeFoodSituation, seatFarmWork } from './aiDarkAgeFarms';
import {
  constructionStatesCodec,
  inFlightTechByOwnerCodec,
  matchSettingsCodec,
  playerCivilizationsCodec,
  playerResourcesCodec,
  populationCodec,
} from '../bridgeStateSerialize';
import { ownerHardPopCap } from '../ownerPopCap';
import { dropOffAnchorFor } from './dropOffAnchor';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

export function runBuildingPhase(deps: AiPhaseDeps, ctx: AiOwnerContext, housingOnly = false): void {
  const {
    accessor,
    currentEntityId,
    findOwnedBuilding,
    isConstructingBuilding,
    pickWatchTowerPlacement,
    findBuildPlacementNear,
    countOwnedUnits,
    hasOwnedWonder,
  } = deps;
  const {
    activeWorld,
    owner,
    state,
    interval,
    currentTick,
    ownerTownCenterPosition,
    currentAge,
    stockpile,
    populationBlocked,
    claimedVillagers,
    findAvailableVillagerForBuild,
    pendingBuildsByOwner,
    unitCommands,
    ownerTownCenterId,
    purchases,
  } = ctx;

  // The build order can still name something the seat is saving for.
  // Check the price and availability before paying for a site search.
  // Work 152: search within the first villager's reach, then take the
  // shortest walk to the chosen site. Reserve that villager immediately
  // so a crew order in this decision cannot take the same builder.
  const tryPlace = (
    building: BuildableBuildingType,
    findSite: (firstBuilder: number) => Position | null,
  ): void => {
    const price = ownerConstructionCost(accessor, owner, building);
    if (!stockpile || !canAfford(stockpile, price)) return;
    const first = findAvailableVillagerForBuild(owner);
    if (first === null) return;
    const anchor = findSite(first);
    if (!anchor) return;
    const site = { ...anchor, ...buildingFootprint(building), toBePlaced: true };
    const builderId = findAvailableVillagerForBuild(owner, site) ?? first;
    if (!purchases.buy({ kind: 'place', builderId, building, anchor, price })) return;
    // The ferry already includes its urgent House in the wood it sets
    // aside. Ordinary builds can include both a tower and another site.
    if (!housingOnly && !deps.legacyReplay) {
      ctx.afterConstruction ??= { ...stockpile };
      spendResources(ctx.afterConstruction, price);
    }
    claimedVillagers.add(builderId);
    pendingBuildsByOwner.set(owner, (pendingBuildsByOwner.get(owner) ?? 0) + 1);
  };

  const woodlineOwner = deps.legacyReplay ? undefined : owner;

  // Nomad (§5.4), or rebuilding after losing the last Town Center in
  // Castle or Imperial Age. While saving its 275 wood, a seat without
  // a wood drop-off needs a Lumber Camp to make any progress.
  const townCenterPlaceable = Boolean(accessor.get(matchSettingsCodec).nomadStart)
    || currentAge === 'castle-age' || currentAge === 'imperial-age';
  if (ownerTownCenterId === null && townCenterPlaceable) {
    if (!stockpile || (pendingBuildsByOwner.get(owner) ?? 0) > 0) return;
    const building = canAfford(stockpile, ownerConstructionCost(accessor, owner, 'town-center'))
      ? 'town-center'
      : 'lumber-camp';
    if (building === 'lumber-camp' && (
      findOwnedBuilding(owner, building) !== null || isConstructingBuilding(owner, building)
    )) return;
    tryPlace(building, (first) => {
      const start = activeWorld.getComponent<Position>(first, 'position');
      if (!start) return null;
      const woodline = building === 'lumber-camp' && ownerTownCenterPosition
        ? dropOffAnchorFor(activeWorld, building, ownerTownCenterPosition, woodlineOwner)
        : null;
      return findBuildPlacementNear(woodline ?? start, building, [first]);
    });
    return;
  }

  if (ownerTownCenterPosition) {
    const sightingFresh =
      state.lastEnemySightingTick >= 0
      && currentTick - state.lastEnemySightingTick <= interval * 2;
    // Keep the scout out of the alarm record. It can guide a tower only
    // while visible and only if no fresher threat has priority.
    const sighting = sightingFresh ? state.lastEnemySightingPosition : ctx.passingScout;
    if (!housingOnly && sighting && !findOwnedBuilding(owner, 'watch-tower')) {
      tryPlace('watch-tower', (first) => pickWatchTowerPlacement(ownerTownCenterPosition, sighting, [first]));
    }

    // Houses AHEAD of need, by DE's headroom rule (`aiHousing.ts`, work 141):
    // before it, a House was wanted only once the population had reached the
    // cap, so every House was an emergency the Town Center waited out.
    let housesPending = 0;
    let farmsPlaced = 0;
    let farmsComplete = 0;
    for (const id of activeWorld.query('building')) {
      const building = activeWorld.getComponent<BuildingComponent>(id, 'building');
      if (building?.owner !== owner) continue;
      if (building.buildingType !== 'house' && building.buildingType !== 'farm') continue;
      const pending = accessor.get(constructionStatesCodec).get(id)?.isComplete === false;
      if (building.buildingType === 'house') {
        if (pending) housesPending += 1;
      } else {
        farmsPlaced += 1;
        if (!pending) farmsComplete += 1;
      }
    }
    const population = accessor.get(populationCodec).get(owner);
    const hardCap = ownerHardPopCap(accessor, owner);
    const housing = population && {
      age: currentAge,
      popCurrent: population.current,
      popCap: population.cap,
      hardCap,
      housesPending,
      // Any Blacksmith placed: interim, as DE's 6/8 rule counts a standing one (aiHousing.ts).
      ownsBlacksmith: findOwnedBuilding(owner, 'blacksmith') !== null,
    };
    const wantHouse = housing !== undefined && houseWanted(housing);
    // The House rule decides the housed path too (work 141 review round 0):
    // that path asked only whether a House was already going up, so at the
    // hard population limit it built Houses that could add nothing. And full
    // at the limit is not housed: no House helps, so the build order carries
    // on with everything else instead of waiting on one.
    // Exclude buildings the civilization can never unlock from both the
    // purchase order and the Market's savings target. A permanently denied
    // Stable otherwise wins every decision ahead of an available Market.
    const civilization = accessor.get(playerCivilizationsCodec).get(owner);
    const missing = (buildingType: BuildableBuildingType): boolean => (
      buildingType === 'house' ? wantHouse
        : !civDenies(civilization, buildingType) && findOwnedBuilding(owner, buildingType) === null
    );
    const housed = populationBlocked && population !== undefined && population.cap < hardCap;

    let ongoingBuilds = 0;
    for (const [, cmd] of unitCommands.entries()) {
      if (cmd.type !== 'build') continue;
      const buildingRef = cmd.buildingRef;
      if (!buildingRef) continue;
      const bid = currentEntityId(activeWorld, buildingRef);
      if (bid === null) continue;
      const b = activeWorld.getComponent<BuildingComponent>(bid, 'building');
      if (b && b.owner === owner) ongoingBuilds += 1;
    }
    // Phase 1C: include pending building.placeConfirm intentions —
    // unitCommands.build only flips after the handler runs.
    ongoingBuilds += pendingBuildsByOwner.get(owner) ?? 0;
    const totalVillagers = countOwnedUnits(owner, 'villager');
    const maxConcurrentBuilds = Math.max(1, totalVillagers - 1);

    const aiResources = accessor.get(playerResourcesCodec).get(owner);
    const wonderPursuit =
      !housingOnly && ownerTownCenterPosition !== null
      && aiResources !== undefined
      && shouldPursueWonder(
        currentAge,
        hasOwnedWonder(owner),
        countOwnedUnits(owner, 'villager'),
        aiResources,
      );
    if (wonderPursuit && ongoingBuilds < maxConcurrentBuilds) {
      tryPlace('wonder', (first) => findBuildPlacementNear(ownerTownCenterPosition, 'wonder', [first]));
    }

    // DE's Dark Age farm rule (work 144 M2, `aiDarkAgeBoom.ts`).
    const darkAgeFarmsWanted = currentAge === 'dark-age'
      ? deDarkAgeFarmsWanted(
        darkAgeFoodSituation(activeWorld, accessor, owner, ctx.ownerTownCenterPosition),
        stockpile,
        effectiveResearchCost(civilization, currentAge, 'feudal-age').food ?? 0,
      )
      : 0;
    const farmState = {
      darkAgeFarmsWanted,
      owned: farmsPlaced,
      villagerCount: totalVillagers,
      // Farms outrank the rest of the build order only while the food is
      // actually short; a well-fed AI that keeps replacing depleted soil never
      // reaches the halls it has the resources for.
      food: stockpile?.food ?? 0,
    };
    // The order is a priority list, not a queue: the AI's OWN discounted
    // price decides what it can start now, so a Castle it can pay for in
    // stone beats a Siege Workshop it has no wood for. The gate below still
    // re-prices and re-checks what comes back.
    const affordable = (buildingType: BuildableBuildingType): boolean =>
      stockpile !== undefined
      && canAfford(stockpile, ownerConstructionCost(accessor, owner, buildingType));
    let nextBuild = pickNextBuildTarget(
      currentAge, missing, housed, farmState, affordable, wantHouse,
    );
    // …and what it is STUCK on, which is a different building whenever a cheap
    // entry is affordable and a dear one above it is not. The production phase
    // reads this to aim the Market at the plan rather than at the unit queue;
    // without it a 60-wood farm is the only thing the build order ever names
    // while the 200 wood for a Siege Workshop never forms (v0.3.222).
    const blocked = blockedBuildTarget(
      currentAge, missing, housed, farmState, affordable, wantHouse,
    );
    ctx.blockedBuildCost = blocked === null
      ? null
      : ownerConstructionCost(accessor, owner, blocked);

    // The last optional Dark Age project must leave wood for a House
    // when Villagers already in training will use up the spare room.
    // The construction threshold itself still counts only living units.
    if (!deps.legacyReplay && nextBuild === 'mining-camp' && currentAge === 'dark-age'
      && ownerTownCenterId !== null && housing && stockpile) {
      const queued = deps.countQueuedUnits(ownerTownCenterId, 'villager');
      if (queued > 0 && houseWanted({ ...housing, popCurrent: housing.popCurrent + queued })
        && !canAffordWithReserve(stockpile, ownerConstructionCost(accessor, owner, nextBuild),
          ownerConstructionCost(accessor, owner, 'house'))) return;
    }

    // A cheap farm can keep emptying the wood pile before a required
    // building is affordable. Wait only when the research and its usual
    // buffer are paid for, and the village already has working farmland.
    // Keep the Market's target above. Automatic reseeding is independent.
    if (nextBuild === 'farm' && currentAge === 'feudal-age' && !deps.legacyReplay
      && farmsComplete >= MINIMUM_FARMS && blocked && QUALIFYING_FEUDAL_BUILDINGS.includes(blocked)
      && stockpile && canAffordWithReserve(
        stockpile,
        effectiveResearchCost(civilization, currentAge, 'castle-age'),
        ageUpResourceBuffer(currentAge),
      )
      && !deps.canAdvanceToCastleAge(owner)) return;

    // Only use wood left over after the rest of the building plan. The
    // ordinary farm cap still protects the Hall and Workshop on the way up.
    if (!nextBuild && !deps.legacyReplay && currentAge === 'castle-age' && stockpile
      && !accessor.get(inFlightTechByOwnerCodec).get(owner)?.has('imperial-age')
      && stockpile.food < (effectiveResearchCost(civilization, currentAge, 'imperial-age').food ?? 0)
      && deps.canAdvanceToImperialAge(owner) && needsMoreCastleFarms(
        seatFarmWork(activeWorld, accessor, owner), (ctx.afterConstruction ?? stockpile).wood,
        ownerConstructionCost(accessor, owner, 'farm').wood ?? 0,
      )) nextBuild = 'farm';

    if (nextBuild && ongoingBuilds < maxConcurrentBuilds && !wonderPursuit) {
      // A drop-off belongs beside its resource when one is close enough.
      tryPlace(nextBuild, (first) => findBuildPlacementNear(
        dropOffAnchorFor(activeWorld, nextBuild, ownerTownCenterPosition, woodlineOwner) ?? ownerTownCenterPosition,
        nextBuild,
        [first],
      ));
    }
  }
}
