import type { MarketActionType, PlayerResources } from '../types';
import { isBuyMarketAction, marketCommodityForAction } from '../prototypeEconomyRules';
import { MARKET_MIN_RATE, MARKET_RATE_STEP, MARKET_TRANSACTION_AMOUNT } from './bridgeConstants';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { ownerMarketBuyCost, ownerMarketSaleProceeds } from './ownerCosts';

// The live market and the paused batch quote must round identically,
// including after several earlier trades moved the rate this tick.
export function applyMarketTrade(
  accessor: BridgeStateAccessor, playerId: number, action: MarketActionType,
  resources: PlayerResources, rates: Pick<PlayerResources, 'food' | 'wood' | 'stone'>,
): boolean {
  const item = marketCommodityForAction(action);
  const rate = rates[item];
  if (isBuyMarketAction(action)) {
    const cost = ownerMarketBuyCost(accessor, playerId, item, rate);
    if (resources.gold < cost) return false;
    resources.gold -= cost;
    resources[item] += MARKET_TRANSACTION_AMOUNT;
    rates[item] = rate + MARKET_RATE_STEP;
  } else {
    if (resources[item] < MARKET_TRANSACTION_AMOUNT) return false;
    resources[item] -= MARKET_TRANSACTION_AMOUNT;
    resources.gold += ownerMarketSaleProceeds(accessor, playerId, item, rate);
    rates[item] = Math.max(MARKET_MIN_RATE, rate - MARKET_RATE_STEP);
  }
  return true;
}
