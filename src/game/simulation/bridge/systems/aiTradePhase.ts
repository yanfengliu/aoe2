// The AI's trade line (spec §6.7 "AI ally trading" — and enemy trading, as in
// AoE2, since a free-for-all has no allies to trade with). Once a Market
// can reach another player's completed Market, the AI keeps a small pool of
// Trade Carts running: train up to the cap when affordable, and route
// every idle cart to the nearest reachable other-player Market through the same
// right-click channel a human uses — recorded, validated, replayed.

import type { Position } from 'civ-engine';
import type { BuildingComponent, UnitComponent } from '../../types';
import { canAfford, trainingCost, trainingTimeTicks } from '../../prototypeEconomyRules';
import { reachableGroundFrom } from '../aiWalkableGround';
import { constructionStatesCodec, unitCommandsCodec } from '../bridgeStateSerialize';
import { openFootprintBorder } from '../placementSearch';
import { buildingFootprint } from '../pureHelpers';
import type { AiOwnerContext, AiPhaseDeps } from './aiSystemTypes';

// Two carts keep a route visibly alive without starving military spending —
// the same "presence over optimum" scale as the monk cap.
export const AI_TRADE_CART_CAP = 2;

export type CartGround = (owner: number, start: Position) => ReturnType<typeof reachableGroundFrom>;

/** One flood from the training Market's actual exit covers every partner,
 *  including ones on the far side of a wall or water. Keep separate exits
 *  until a structural change so two isolated Markets do not evict each other. */
export function createCartGround(
  grid: { width: number; height: number },
  canEnter: (owner: number, x: number, y: number) => boolean,
  structuralRevision: () => number,
): CartGround {
  const cache = new Map<string, ReturnType<typeof reachableGroundFrom>>();
  let lastRevision: number | undefined;
  return (owner, start) => {
    const revision = structuralRevision();
    if (revision !== lastRevision) {
      cache.clear();
      lastRevision = revision;
    }
    const key = `${owner}:${start.x},${start.y}`;
    const known = cache.get(key);
    if (known) return known;
    const reached = reachableGroundFrom(start, grid, (x, y) => canEnter(owner, x, y));
    cache.set(key, reached);
    return reached;
  };
}

/** Return just this seat's partners for the attack phase. Orders entered on
 * this decision are still in the dispatcher, so account for them here too. */
export function runTradePhase(deps: AiPhaseDeps, ctx: AiOwnerContext): ReadonlySet<number> {
  const { world, accessor, pushUnitContextAtEntityIntention } = deps;
  const { owner } = ctx;
  const partners = new Set<number>();

  // The far end must exist before anything is worth training.
  const constructions = accessor.get(constructionStatesCodec);
  const otherMarkets: Array<{ id: number; position: Position }> = [];
  const homes: number[] = [];
  for (const id of world.query('building', 'position')) {
    const building = world.getComponent<BuildingComponent>(id, 'building');
    if (!building || building.buildingType !== 'market') continue;
    const construction = constructions.get(id);
    if (construction && !construction.isComplete) continue;
    if (building.owner === owner) {
      homes.push(id);
      continue;
    }
    const position = world.getComponent<Position>(id, 'position');
    if (position) otherMarkets.push({ id, position });
  }
  if (homes.length === 0 || otherMarkets.length === 0) return partners;

  // Route every idle cart before training more: an unrouted cart is the
  // cheaper fix. A cart is idle when it carries no unit command at all.
  const unitCommands = accessor.get(unitCommandsCodec);
  let cartCount = 0;
  for (const id of world.query('unit', 'position')) {
    const unit = world.getComponent<UnitComponent>(id, 'unit');
    if (!unit || unit.owner !== owner || unit.unitType !== 'trade-cart') continue;
    cartCount += 1;
    const command = unitCommands.get(id);
    if (command) {
      if (!deps.legacyReplay && command.type === 'trade') {
        // buildingRef points home on the return leg. A destroyed Market's
        // entity id can already have been reused before the cart unloads.
        const far = deps.currentEntityId(world, command.tradeFarMarketRef);
        if (far !== null && otherMarkets.some(m => m.id === far)) partners.add(far);
      }
      continue;
    }
    // Loading clears the order if no home can accept the goods. A cart
    // stranded on the far bank would otherwise restart the route forever.
    if (!deps.legacyReplay && !homes.some(home => deps.findBuildingApproachPlan(id, home, 1, world) !== null)) continue;
    const position = world.getComponent<Position>(id, 'position')!;
    // Use the same approach as the command step. It caches failures by
    // cell and structural revision. Sort a copy to preserve entity-order ties.
    const distance = (p: Position) => Math.hypot(p.x - position.x, p.y - position.y);
    const nearest = [...otherMarkets]
      .sort((a, b) => distance(a.position) - distance(b.position))
      .find(market => deps.legacyReplay || deps.findBuildingApproachPlan(id, market.id, 1, world) !== null);
    if (nearest) {
      pushUnitContextAtEntityIntention(id, nearest.id, false);
      if (!deps.legacyReplay) partners.add(nearest.id);
    }
  }
  if (!deps.legacyReplay && cartCount < AI_TRADE_CART_CAP) {
    for (const id of homes) cartCount += deps.countQueuedUnits(id, 'trade-cart');
  }
  if (cartCount < AI_TRADE_CART_CAP) trainCart(deps, ctx, cartCount, otherMarkets);
  return partners;
}

function trainCart(
  deps: AiPhaseDeps, ctx: AiOwnerContext, cartCount: number,
  otherMarkets: ReadonlyArray<{ position: Position }>,
): void {
  const { world, getTrainOptions, countQueuedUnits } = deps;
  const { owner, stockpile, findIdleProducerLocal, purchases } = ctx;
  // While DE's escrow holds or has bought anything, the cart goes through the
  // decision's budget like every purchase before it, so it cannot spend the
  // gold held for a Monk or Conscription (work 141 review round 6).
  // Keep carts already on the road or in training. After a raid,
  // give other purchases one cart's training interval before replacing it.
  const lost = ctx.state.lastCartLossTick;
  if (!deps.legacyReplay && lost !== undefined && ctx.currentTick - lost < trainingTimeTicks('trade-cart')) return;
  const cost = trainingCost('trade-cart');
  if (!stockpile || !canAfford(stockpile, cost)) return;
  if (!getTrainOptions(owner, 'market').includes('trade-cart')) return;
  const marketId = findIdleProducerLocal('market', deps.legacyReplay ? undefined : id => {
    const home = world.getComponent<Position>(id, 'position');
    const exit = home && deps.findBuildingSpawnPosition(home, 'market', { domain: 'land' });
    if (!exit) return false;
    const reached = deps.cartGround(owner, exit);
    const { width, height } = world.grid;
    const footprint = buildingFootprint('market');
    return otherMarkets.some(({ position }) =>
      openFootprintBorder({ ...position, ...footprint }, width, height, reached).length > 0);
  });
  if (marketId === null) return;
  if (deps.legacyReplay && cartCount + countQueuedUnits(marketId, 'trade-cart') >= AI_TRADE_CART_CAP) return;
  purchases.buy({ kind: 'train', buildingId: marketId, unit: 'trade-cart', price: cost });
}
