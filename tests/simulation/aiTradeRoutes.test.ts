import { describe, expect, it } from 'vitest';

import { tradeProfit } from '../../src/game/simulation/tradeRules';
import { unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createCartGround } from '../../src/game/simulation/bridge/systems/aiTradePhase';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { asSchema2Blob, codecSlotValue } from './saveBlobTestUtils';

// The near Market is across column 18. The farther one is on the home side.
// Both can belong to the same opponent. No other producer spends the cart's
// exact price, so checking the purse also catches purchases the orders miss.
function tradeMap(
  divide: 'water' | 'wall' | 'open' | 'corner',
  { cart = false, farther = false, ally = false, gateOwner = 0, extraHome = false, cartBudget = 1, cartX = 14, ambush = false } = {},
) {
  const seed = 'ai-cart-route';
  const terrain = createGrassFixtureTerrain();
  if (divide === 'water') terrain.forEach((row, y) => { row[18] = createTerrainCell(18, y, 'water'); });
  // The partner's only open approach is (23,14), across its 4x4 footprint
  // from the anchor. A search that aims next to the anchor cannot get there.
  if (divide === 'corner') {
    for (let i = 0; i < 4; i++) {
      terrain[9]![20 + i] = createTerrainCell(20 + i, 9, 'water');
      terrain[10 + i]![19] = createTerrainCell(19, 10 + i, 'water');
      terrain[10 + i]![24] = createTerrainCell(24, 10 + i, 'water');
      if (i < 3) terrain[14]![20 + i] = createTerrainCell(20 + i, 14, 'water');
    }
  }
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: 46, y: 26 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 2, y: 2 }, team: 2, startingAge: 'castle-age',
        startingResources: { wood: 100 * cartBudget, gold: 50 * cartBudget, food: 0, stone: 0 } },
      { owner: 3, townCenter: { x: 42, y: 2 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 46, 26),
      ownedSpawn('town-center', 2, 2, 2),
      ownedSpawn('town-center', 3, 42, 2),
      ownedSpawn('market', 2, 10, 10),
      ownedSpawn('market', ally ? 3 : 1, 20, 10),
      ...(farther ? [ownedSpawn('market', 1, 10, 24)] : []),
      ...(extraHome ? [ownedSpawn('market', 2, 19, 24)] : []),
      ...(cart ? [ownedSpawn('trade-cart', 2, cartX, 11, { vision: 7 })] : []),
      ...(ambush ? [ownedSpawn('castle', 1, 18, 14, { vision: 10 }),
        ownedSpawn('trade-cart', 2, 15, 12, { vision: 7 })] : []),
      ...(divide === 'wall' ? Array.from({ length: MAP_HEIGHT }, (_, y) =>
        gateOwner && y === 13 ? ownedSpawn('stone-gate', gateOwner, 18, y) : ownedSpawn('stone-wall', 1, 18, y)) : []),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, buildings } = game.getEconomyState();
  const cartId = units.find(u => u.unitType === 'trade-cart')?.id;
  const near = buildings.find(b => b.buildingType === 'market' && b.x === 20)!.id;
  const far = buildings.find(b => b.buildingType === 'market' && b.y === 24)?.id;
  const orders: number[] = [];
  const step = (n: number) => {
    for (let i = 0; i < n; i++) {
      game.step(100);
      for (const command of game.pendingCommands) {
        if (command.type !== 'unit.contextAtEntity') continue;
        const data = command.data as { unitId: number; targetEntityId: number };
        if (data.unitId === cartId) orders.push(data.targetEntityId);
      }
    }
  };
  const queue = () => game.getEconomyState().buildings
    .find(b => b.owner === 2 && b.buildingType === 'market')!.queue.map(entry => entry.unitType);
  const route = (bridge = game) =>
    new Map(codecSlotValue(bridge.saveGame(), unitCommandsCodec)).get(cartId!)?.tradeFarMarketRef?.id;
  return { seed, game, step, orders, queue, route, near, far };
}

describe('computer land trade requires a walk between Markets', () => {
  it('reuses a failed search until a gate opens, without mixing owners or exits', () => {
    let reads = 0;
    let revision = 0;
    const ground = createCartGround({ width: 5, height: 1 }, (owner, x) => {
      reads++;
      return x !== 2 || owner === 3 || revision > 0;
    }, () => revision);
    const start = { x: 0, y: 0 };
    expect(ground(2, start)(4, 0)).toBe(false);
    const measured = reads;
    expect(measured).toBeGreaterThan(0);
    expect(ground(2, { ...start })(4, 0)).toBe(false);
    expect(reads).toBe(measured);
    expect(ground(3, start)(4, 0)).toBe(true);
    expect(ground(2, { x: 3, y: 0 })(4, 0)).toBe(true);
    const bothExits = reads;
    expect(ground(2, start)(4, 0)).toBe(false);
    expect(reads).toBe(bothExits);
    revision++;
    expect(ground(2, start)(4, 0)).toBe(true);
  });

  it.each([
    { divide: 'water' as const, left: 0, right: 2 },
    { divide: 'open' as const, left: 1, right: 1 },
  ])('spreads two orders over the usable home Markets ($divide)', ({ divide, left, right }) => {
    const { game, step } = tradeMap(divide, { extraHome: true, cartBudget: 4 });
    step(100); // four decision ticks, all before the first cart can leave
    const { buildings, units, playerResources } = game.getEconomyState();
    expect(units.some(u => u.unitType === 'trade-cart')).toBe(false);
    const homes = buildings.filter(b => b.owner === 2 && b.buildingType === 'market');
    expect(homes.map(b => [b.x, b.queue.filter(entry => entry.unitType === 'trade-cart').length]))
      .toEqual([[10, left], [19, right]]);
    expect(playerResources[2]).toMatchObject({ wood: 200, gold: 100 });
  });

  it('lets a raided route cool down for one training interval, including after loading', () => {
    const { game, step, seed } = tradeMap('open', { cart: true, ambush: true, cartBudget: 3 });
    const cartAlive = () => game.getEconomyState().units.some(u => u.unitType === 'trade-cart');
    expect(game.getEconomyState().units.filter(u => u.unitType === 'trade-cart')).toHaveLength(2);
    for (let t = 0; t < 800 && cartAlive(); t++) step(1);
    expect(cartAlive()).toBe(false);
    const saved = game.saveGame();
    for (const b of [game, createSimulationBridge(seed, { savedGame: saved, renderProjection: 'on-read' })]) {
      const carts = () => b.getEconomyState().buildings.find(s => s.owner === 2 && s.buildingType === 'market')!
        .queue.filter(entry => entry.unitType === 'trade-cart');
      for (let t = 0; t < 509; t++) b.step(100);
      expect.soft(carts()).toHaveLength(0);
      const money = b.getEconomyState().playerResources[2]!;
      expect.soft(money.wood).toBe(300);
      expect.soft(money.gold).toBeGreaterThan(150); // surviving cart kept trading until it too fell
      for (let t = 0; t < 35; t++) b.step(100);
      expect(carts().length).toBeGreaterThan(0);
    }
  });

  it('preserves historical commands for schema 2 replays', () => {
    const { seed, game, near } = tradeMap('water', { cart: true });
    const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
    const replay = createWorld(seed, visibility, asSchema2Blob(game.saveGame()), 'replay');
    replay.world.step();
    expect(replay.pendingCommands).toContainEqual(expect.objectContaining({
      type: 'unit.contextAtEntity', data: expect.objectContaining({ targetEntityId: near }),
    }));
    expect(replay.pendingCommands).toContainEqual(expect.objectContaining({
      type: 'queue.train', data: expect.objectContaining({ unitType: 'trade-cart' }),
    }));
  });

  it.each([1, 2, 3])('uses the training player’s rights at a gate owned by player %i, before any cart exists', gateOwner => {
    const { step, queue } = tradeMap('wall', { gateOwner });
    step(3);
    expect(queue()).toEqual(gateOwner === 1 ? [] : ['trade-cart']);
  });

  it.each(['water', 'wall'] as const)('does not spend or retry an impossible order across %s', divide => {
    const { game, orders, step, queue } = tradeMap(divide, { cart: true });
    step(62);
    expect(queue()).toEqual([]);
    expect(game.getEconomyState().playerResources[2]).toMatchObject({ wood: 100, gold: 50 });
    expect(orders).toEqual([]);
  });

  it.each(['water', 'wall'] as const)('passes over the nearest Market behind %s and keeps the working route', divide => {
    const { orders, queue, route, step, far } = tradeMap(divide, { cart: true, farther: true });
    step(62);
    expect(far).toBeDefined();
    expect(orders).toEqual([far]);
    expect(route()).toBe(far);
    expect(queue()).toEqual(['trade-cart']);
  });

  it('brings gold home even if a closer friendly Market stands across water', () => {
    const { game, step, orders, far } = tradeMap('water', { cart: true, farther: true, extraHome: true });
    step(2);
    const before = game.getEconomyState().playerResources[2]!.gold;
    expect(before).toBe(0);
    // The accessible Market is 14 cells from the far end. The other one
    // is just 9 cells away, but has no return path. One full delivery
    // should price the 14-cell leg exactly once and retain the route.
    for (let i = 0; i < 500 && game.getEconomyState().playerResources[2]!.gold === before; i++) step(1);
    expect(orders).toEqual([far]);
    expect(game.getEconomyState().playerResources[2]!.gold).toBe(before + tradeProfit({ x: 10, y: 10 }, { x: 10, y: 24 }));
  });

  it('waits beside the partner when the way home is cut and resumes on reopening', () => {
    const { game, step, route, orders, near } = tradeMap('wall', { cart: true, cartX: 19 });
    step(95); // A cart beside the Market can load, but has nowhere to deliver.
    expect(orders).toEqual([]);
    expect(route()).toBeUndefined();
    const wall = game.getEconomyState().buildings.find(b => b.buildingType === 'stone-wall' && b.y === 11)!;
    expect(game.selectEntityById(wall.id)).toBe(true);
    expect(game.deleteSelectedEntity()).toBe(true);
    step(40);
    expect(orders).toEqual([near]);
    expect(route()).toBe(near);
    const balance = () => game.getEconomyState().playerResources[2]!.gold;
    expect(balance()).toBe(0); // the second cart is now worth buying
    for (let i = 0; i < 300 && !balance(); i++) step(1);
    expect(balance()).toBe(tradeProfit({ x: 20, y: 10 }, { x: 10, y: 10 }));
  });

  it('starts training and routing again when a wall opens', () => {
    const { game, orders, step, queue, route, near } = tradeMap('wall', { cart: true });
    step(32);
    expect(queue()).toEqual([]);
    const wall = game.getEconomyState().buildings.find(b => b.buildingType === 'stone-wall' && b.y === 13)!;
    const ref = game.world.getEntityRef(wall.id)!;
    expect(game.world.isCurrent(ref)).toBe(true);
    expect(game.selectEntityById(wall.id)).toBe(true);
    expect(game.deleteSelectedEntity()).toBe(true);
    step(32);
    expect(game.world.isCurrent(ref)).toBe(false);
    expect(queue()).toEqual(['trade-cart']);
    expect(orders).toEqual([near]);
    expect(route()).toBe(near);
  });

  it('uses the far edge of the footprint and keeps the same partner across a save', () => {
    const { game, seed, step, queue, route, near } = tradeMap('corner', { cart: true });
    step(5);
    expect(queue()).toEqual(['trade-cart']);
    expect(route()).toBe(near);
    const loaded = createSimulationBridge(seed, { savedGame: game.saveGame(), renderProjection: 'on-read' });
    for (let i = 0; i < 32; i++) loaded.step(100);
    expect(route(loaded)).toBe(near);
  });

  it.each([false, true])('still chooses the nearer legal Market (allied %s)', ally => {
    const { orders, step, queue, route, near } = tradeMap('open', { cart: true, farther: true, ally });
    step(32);
    expect(queue()).toEqual(['trade-cart']);
    expect(orders).toEqual([near]);
    expect(route()).toBe(near);
  });
});
