import { currentHumanGesture } from '../commandTransfer';
import { PRODUCTION_QUEUE_LIMIT } from '../productionProgress';
import { canAfford, spendResources } from '../prototypeEconomyRules';
import { tributeCost, tributeFeeRateFor } from '../tributeRules';
import type { ProductionReservation, ResearchableTechnologyType } from '../types';
import {
  marketExchangeRatesCodec, playerResourcesCodec, productionQueuesCodec, researchedTechnologiesCodec, TIER_3_SLOTS,
} from './bridgeStateSerialize';
import { isHumanCommand } from './humanCommandCodec';
import type { HumanInputOpsDeps } from './humanInputOps';
import { applyMarketTrade } from './marketTrade';
import { ownerConstructionCost, ownerResearchCost, ownerTrainingCost } from './ownerCosts';
import { buildingFootprint } from './pureHelpers';

type ProductionInput = Pick<HumanInputOpsDeps, 'world' | 'accessor' | 'humanPlayerId'> & { legacyMatchRules?: boolean };

// Project earlier requests onto private copies. A restored actor may be gone,
// an older queue overfull, or a pending purchase no longer affordable.
// Orders still resolve against the actual world and wallet in their handlers.
export function productionQuote(deps: ProductionInput, id: number, orders = currentHumanGesture(deps.world)) {
  const { accessor, world, humanPlayerId: owner } = deps;
  const slots = new Map<number, number>();
  const reserved: ProductionReservation[] = [];
  const places = (buildingId: number) => slots.get(buildingId)
    ?? (deps.legacyMatchRules ? Infinity
      : PRODUCTION_QUEUE_LIMIT - (accessor.get(productionQueuesCodec).get(buildingId)?.length ?? 0));
  const stockpile = accessor.get(playerResourcesCodec).get(owner);
  if (!stockpile) return { slots: places(id), remaining: null, reserved };
  const remaining = { ...stockpile };
  const rates = { ...accessor.get(marketExchangeRatesCodec) };
  const technologies = new Set<ResearchableTechnologyType>();
  const sites: { left: number; top: number; right: number; bottom: number }[] = [];
  let wonder = false;
  for (const order of orders) {
    switch (order.type) {
      case 'queue.train':
      case 'queue.research': {
        const building = order.data.buildingId;
        if (places(building) <= 0 || !world.precheckCommand(order.type, order.data).accepted) break;
        if (order.type === 'queue.research' && technologies.has(order.data.technologyType)) break;
        const cost = order.type === 'queue.train'
          ? ownerTrainingCost(accessor, owner, order.data.unitType)
          : ownerResearchCost(world, accessor, owner, order.data.technologyType);
        if (!canAfford(remaining, cost)) break;
        if (order.type === 'queue.research') technologies.add(order.data.technologyType);
        spendResources(remaining, cost);
        slots.set(building, places(building) - 1);
        if (building === id) reserved.push(order.type === 'queue.train'
          ? { kind: 'unit', type: order.data.unitType }
          : { kind: 'technology', type: order.data.technologyType });
        break;
      }
      case 'market.action':
        if (world.precheckCommand(order.type, order.data).accepted) {
          applyMarketTrade(accessor, owner, order.data.actionType, remaining, rates);
        }
        break;
      case 'building.placeConfirm': {
        if (!world.precheckCommand(order.type, order.data).accepted) break;
        const { buildingType, position: { x, y } } = order.data;
        if (wonder && buildingType === 'wonder') break;
        const cost = ownerConstructionCost(accessor, owner, buildingType);
        if (!canAfford(remaining, cost)) break;
        // Both placements can pass the pre-step check, but only the first
        // valid foundation can occupy a shared tile when the orders run.
        const { width, height } = buildingFootprint(buildingType);
        const right = x + width;
        const bottom = y + height;
        if (sites.some(s => s.left < right && x < s.right && s.top < bottom && y < s.bottom)) break;
        sites.push({ left: x, top: y, right, bottom });
        if (buildingType === 'wonder') wonder = true;
        spendResources(remaining, cost);
        break;
      }
      case 'tribute.send': {
        if (!world.precheckCommand(order.type, order.data).accepted) break;
        const { resource, amount } = order.data;
        const fee = tributeFeeRateFor(accessor.get(researchedTechnologiesCodec).get(owner) ?? new Set());
        const cost = tributeCost(amount, fee);
        if (remaining[resource] >= cost) remaining[resource] -= cost;
        break;
      }
    }
  }
  return { slots: places(id), remaining, reserved };
}

// Refresh the preview on publication, never on a per-frame timer. Each
// selected producer gets only its own orders from the shared forecast.
export function createPendingProduction(deps: ProductionInput) {
  let previous: unknown;
  let building: number | undefined;
  let reserved: ProductionReservation[] = [];
  return (id: number): ProductionReservation[] => {
    const published = deps.world.getState(TIER_3_SLOTS.pendingHumanCommands);
    if (previous !== published || building !== id) {
      previous = published;
      building = id;
      reserved = [];
      if (Array.isArray(published) && published.length) {
        const orders = published.filter(isHumanCommand);
        if (orders.some(o => (o.type === 'queue.train' || o.type === 'queue.research') && o.data.buildingId === id)) {
          reserved = productionQuote(deps, id, orders).reserved;
        }
      }
    }
    return reserved.map(order => ({ ...order }));
  };
}
