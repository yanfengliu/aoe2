// The AI's escrow, run first in the production phase (work 141 M2a; DE's rules
// and their citations are in `aiEscrow.ts`). It gathers what DE's flags read,
// settles the escrow (`settleEscrow`), asks for what it can buy now, and opens
// the decision's budget (`DecisionBudget`, through `AiPurchases`), which keeps
// the held prices whole.

import type { BuildingComponent, PlayerResources, ResourceComponent } from '../../types';
import { trainingCost } from '../../prototypeEconomyRules';
import {
  conscriptionOffered,
  DecisionBudget,
  flaggedPurchases,
  settleEscrow,
  type EscrowPurchase,
} from '../../aiEscrow';
import { canSellWoodForRam, type RamGoalInputs, type RamLineUnit } from '../../aiSiege';
import { AI_SURPLUS_TRADE } from '../../aiMarketPlanning';
import { MARKET_TRANSACTION_AMOUNT } from '../bridgeConstants';
import { inRaidRadius } from './aiSystemDefensePhase';
import { chargedTradeCost } from './aiPurchases';
import { isEnemyOwner } from '../../alliances';
import { ownerResearchCost, ownerTrainingCost } from '../ownerCosts';
import {
  constructionStatesCodec,
  inFlightTechByOwnerCodec,
  monkCarriedRelicCodec,
  playerTeamsCodec,
  researchedTechnologiesCodec,
} from '../bridgeStateSerialize';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

export interface EscrowResult {
  /** Held purchases not bought yet, each as the budget its check used; the Market aims at these. */
  unpaid: Array<Partial<PlayerResources>>;
  bought: Partial<PlayerResources>;
  /** A ram was asked for: DE trains one a pass (units.per 12905-12925), so the army loop asks for none. */
  ramBought: boolean;
  soldForRam: boolean;
}

// Promisory escrow.per 1102–1144, the ranged opening. Buy from the
// surplus after earlier orders. Never hold wood while waiting for food.
function investInWoodcutting(
  deps: AiPhaseDeps, ctx: AiOwnerContext, reserve: Partial<PlayerResources>,
  held: Partial<PlayerResources>, bought: Partial<PlayerResources>,
): boolean {
  const { owner, currentAge, state, currentTick, interval, ownerTownCenterPosition, stockpile } = ctx;
  const technology = 'double-bit-axe';
  const key = owner + ':' + technology;
  if (!stockpile || deps.legacyReplay || ctx.pendingResearchKeys.has(key)
    || deps.accessor.get(researchedTechnologiesCodec).get(owner)?.has(technology)
    || deps.accessor.get(inFlightTechByOwnerCodec).get(owner)?.has(technology)) return false;
  const camp = ctx.findIdleProducerLocal('lumber-camp');
  if (camp === null || !deps.getResearchOptions(owner, 'lumber-camp').includes(technology)) return false;
  const enemy = state.lastEnemySightingPosition;
  if (enemy && ownerTownCenterPosition && currentTick - state.lastEnemySightingTick <= interval * 2
    && inRaidRadius(enemy, ownerTownCenterPosition)) return false;
  const villagers = deps.countOwnedUnits(owner, 'villager');
  const available = ctx.afterConstruction ?? stockpile;
  if (villagers < 10 || (currentAge === 'feudal-age' && villagers < 33 && available.wood < 200
    && deps.findOwnedBuilding(owner, 'blacksmith') === null)) return false;
  const price = ownerResearchCost(ctx.activeWorld, deps.accessor, owner, technology);
  if (!new DecisionBudget(available, held, bought).affords(price, reserve)
    || !ctx.purchases.buy({ kind: 'research', buildingId: camp, technology, price })) return false;
  ctx.pendingResearchByBuilding.set(camp, (ctx.pendingResearchByBuilding.get(camp) ?? 0) + 1);
  ctx.pendingResearchKeys.add(key);
  bought.wood = (bought.wood ?? 0) + (price.wood ?? 0);
  bought.food = (bought.food ?? 0) + (price.food ?? 0);
  return true;
}

export function runEscrowPhase(
  deps: AiPhaseDeps,
  ctx: AiOwnerContext,
  /** What the next age-up needs; DE buys its age-ups ahead of its flags. */
  ageUpReserve: Partial<PlayerResources>,
  /** The age-up latch holds soldiers and research, so it holds these too. */
  savingForAgeUp: boolean,
  /** The requested ram and the army census used to choose it. */
  request: { unit: RamLineUnit; census: RamGoalInputs } | null,
  /** What a soldier leaves behind: the age-up's reserve, the age's prerequisite wood and the next villager. */
  soldierReserve: Partial<PlayerResources> = ageUpReserve,
): EscrowResult | null {
  const { accessor, monksByOwner, countQueuedUnits, getResearchOptions } = deps;
  const {
    activeWorld, owner, currentAge, stockpile, populationBlocked, purchases,
    findIdleProducerLocal, pendingTrainsByBuilding, pendingResearchByBuilding, pendingResearchKeys,
  } = ctx;
  if (!stockpile || savingForAgeUp || currentAge === 'dark-age') return null;
  if (currentAge === 'feudal-age') {
    const bought = {};
    if (!investInWoodcutting(deps, ctx, soldierReserve, {}, bought)) return null;
    purchases.openBudget(new DecisionBudget(ctx.afterConstruction ?? stockpile, {}, bought));
    return { unpaid: [], bought, ramBought: false, soldForRam: false };
  }

  const complete = (id: number): boolean => accessor.get(constructionStatesCodec).get(id)?.isComplete !== false;
  const teams = accessor.get(playerTeamsCodec);
  let monasteryStands = false;
  let castleStands = false;
  let monks = monksByOwner.get(owner)?.size ?? 0;
  let enemyMonks = false;
  for (const [other, ids] of monksByOwner) {
    if (ids.size > 0 && other !== owner && isEnemyOwner(teams, owner, other)) enemyMonks = true;
  }
  for (const id of activeWorld.query('building')) {
    const building = activeWorld.getComponent<BuildingComponent>(id, 'building');
    if (!building) continue;
    if (building.owner !== owner) {
      if (building.buildingType === 'monastery' && isEnemyOwner(teams, owner, building.owner)) enemyMonks = true;
      continue;
    }
    if (building.buildingType === 'monastery') {
      if (complete(id)) monasteryStands = true;
      monks += countQueuedUnits(id, 'monk') + (pendingTrainsByBuilding.get(id) ?? 0);
    } else if (building.buildingType === 'castle' && complete(id)) {
      castleStands = true;
    }
  }
  const carried = new Set<number>(accessor.get(monkCarriedRelicCodec).values());
  let relicsOnMap = 0;
  for (const id of activeWorld.query('resource', 'position')) {
    const resource = activeWorld.getComponent<ResourceComponent>(id, 'resource');
    if (resource?.resourceType === 'relic' && resource.owner === null && !carried.has(id)) relicsOnMap += 1;
  }
  const flagged = flaggedPurchases({
    age: currentAge,
    monastery: monasteryStands,
    monks,
    relicsOnMap,
    housingHeadroom: !populationBlocked,
    enemyMonks,
    castle: castleStands,
    conscriptionOffered: conscriptionOffered({
      castle: castleStands,
      listed: castleStands && getResearchOptions(owner, 'castle').includes('conscription'),
      inFlight: accessor.get(inFlightTechByOwnerCodec).get(owner)?.has('conscription') ?? false,
      asked: pendingResearchKeys.has(`${owner}:conscription`),
    }),
    ram: request?.unit,
  });

  const priceOf = (purchase: EscrowPurchase): Partial<PlayerResources> => (
    purchase.kind === 'train'
      ? trainingCost(purchase.unit)
      : ownerResearchCost(activeWorld, accessor, owner, purchase.technology)
  );
  const settled = settleEscrow(
    stockpile, flagged, priceOf, (purchase) => findIdleProducerLocal(purchase.producer) !== null, ageUpReserve, soldierReserve,
  );
  // Asked for before the budget opens, and so not checked by it: the settlement
  // is their check, and the budget starts with them spent.
  let ramBought = false;
  for (const purchase of settled.buy) {
    const producerId = findIdleProducerLocal(purchase.producer);
    if (producerId === null) continue;
    if (purchase.kind === 'train') {
      purchases.buy({ kind: 'train', buildingId: producerId, unit: purchase.unit, price: priceOf(purchase) });
      if (purchase.producer === 'siege-workshop') ramBought = true;
      pendingTrainsByBuilding.set(producerId, (pendingTrainsByBuilding.get(producerId) ?? 0) + 1);
    } else {
      purchases.buy({ kind: 'research', buildingId: producerId, technology: purchase.technology, price: priceOf(purchase) });
      pendingResearchByBuilding.set(producerId, (pendingResearchByBuilding.get(producerId) ?? 0) + 1);
      pendingResearchKeys.add(`${owner}:${purchase.technology}`);
    }
  }
  // In the stalled attacks, an upgrade repeatedly took the last gold before
  // the Workshop could spend it. Only reserve a ram alongside an actual sale.
  // Earlier claims on the purse keep priority, including an unpaid Monk.
  if (request && !deps.legacyReplay && !populationBlocked && AI_SURPLUS_TRADE.enabled
    && !settled.buy.length && !settled.held.gold) {
    const price = ownerTrainingCost(accessor, owner, request.unit);
    // The handlers will pay for every earlier project before this sale.
    // Use that same purse when deciding what can still be spent this tick.
    const available = ctx.afterConstruction ?? stockpile;
    if (canSellWoodForRam(request.census, available, price, MARKET_TRANSACTION_AMOUNT)
      && findIdleProducerLocal('siege-workshop') !== null
      && chargedTradeCost(deps, owner, 'sell-wood', available)) {
      purchases.openBudget(new DecisionBudget(available, price));
      const soldForRam = purchases.buy({ kind: 'trade', action: 'sell-wood' });
      return { unpaid: settled.unpaid, bought: settled.bought, ramBought, soldForRam };
    }
  }
  const axe = investInWoodcutting(deps, ctx, soldierReserve, settled.held, settled.bought);
  purchases.openBudget(new DecisionBudget(axe ? ctx.afterConstruction ?? stockpile : stockpile, settled.held, settled.bought));
  return { unpaid: settled.unpaid, bought: settled.bought, ramBought, soldForRam: false };
}
