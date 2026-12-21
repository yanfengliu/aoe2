import { describe, expect, it } from 'vitest';

import { garrisonedUnitToBuildingCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { observeBuilderOrders } from './builderWalkProbe';
import { codecSlotValue } from './saveBlobTestUtils';

const home = { x: 26, y: 12 };
const crew = { x: 8, y: 14 };
const visitor = { x: 8, y: 17 };

function woodLine(mode: 'danger' | 'hidden' | 'civilian' | 'ally' | 'distant' | 'blocked' | 'last') {
  const seed = 'wood-line';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 48, y: 28 }, disableAi: true },
      { owner: 2, townCenter: home, difficulty: 'standard',
        startingResources: { food: 0, wood: mode === 'last' ? 600 : 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 48, 28, { vision: 4 }),
      ownedSpawn('town-center', 2, home.x, home.y, { vision: 9 }),
      ...(mode === 'last' ? [] : [ownedSpawn('villager', 2, 26, 11, { vision: 4 })]),
      ownedSpawn('villager', 2, crew.x, crew.y, { vision: mode === 'hidden' ? 1 : 6 }),
      gaiaSpawn('tree', 7, 14, { amount: 100 }),
      gaiaSpawn('tree', 25, 11, { amount: 100 }),
      ownedSpawn(mode === 'civilian' ? 'villager' : 'militia', 1,
        visitor.x, mode === 'distant' ? 20 : visitor.y, { vision: 4 }),
      ...(mode === 'blocked' ? Array.from({ length: MAP_HEIGHT }, (_, y) =>
        ownedSpawn('stone-wall', 2, 19, y, { vision: 1 })) : []),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', {
    scenario, teamsByOwner: new Map([[1, 1], [2, mode === 'ally' ? 1 : 2]]),
  }).saveGame();
  const b = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const villagers = b.getEconomyState().units.filter(u => u.owner === 2);
  const worker = villagers.find(v => v.x === crew.x)!.id;
  const local = villagers.find(v => v.x === 26)?.id;
  const commands = () => new Map(codecSlotValue(b.saveGame(), unitCommandsCodec));
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) b.step(100);
    return commands();
  };
  return { step, worker, local, b };
}

// An Archer on the west side shoots across the edge of town. The
// target moves toward the other tree and the first shot misses.
function archery() {
  const worker = 22;
  const seed = 'outer-worker';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 48, y: 28 }, disableAi: true },
      { owner: 2, townCenter: { x: 26, y: 12 }, difficulty: 'standard',
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 48, 28, { vision: 4 }),
      ownedSpawn('town-center', 2, 26, 12, { vision: 9 }),
      ownedSpawn('villager', 2, 26, 11, { vision: 4 }),
      ownedSpawn('villager', 2, worker, 14, { vision: 5 }),
      gaiaSpawn('tree', worker, 15, { amount: 100 }),
      gaiaSpawn('tree', 25, 11, { amount: 100 }),
      ownedSpawn('archer', 1, 18, 14, { vision: 9 }),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const b = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const units = b.getEconomyState().units;
  const victim = units.find(u => u.owner === 2 && u.x === worker)!.id;
  const archer = units.find(u => u.owner === 1)!.id;
  const other = units.find(u => u.owner === 2 && u.x === 26)!.id;
  return { b, victim, archer, other };
}

describe('archer fire from beyond the Town Center alarm', () => {
  it('gets the worker through the door when the archer keeps shooting', () => {
    const { b, victim, other, archer } = archery();
    expect(b.selectEntityById(archer)).toBe(true);
    expect(b.issueContextCommandAtEntity(victim)).toBe(true);
    for (let i = 0; i < 120; i++) b.step(100);
    const first = new Map(codecSlotValue(b.saveGame(), garrisonedUnitToBuildingCodec));
    expect(first.has(victim)).toBe(true);
    expect(first.has(other)).toBe(false);
    // The Archer follows the first worker, then shoots the other one.
    for (let i = 120; i < 137; i++) b.step(100);
    expect(b.getRecentPlayerHits().some(hit => hit.targetId === other)).toBe(true);
    for (let i = 137; i < 155; i++) b.step(100);
    const sheltered = new Map(codecSlotValue(b.saveGame(), garrisonedUnitToBuildingCodec));
    expect(sheltered.has(victim)).toBe(true);
    expect(sheltered.has(other)).toBe(true);
    expect(b.getEntityHealth(victim)?.currentHp).toBeGreaterThan(0);
    expect(b.getEntityHealth(other)?.currentHp).toBeGreaterThan(0);
    for (let i = 155; i < 210; i++) b.step(100);
    expect(b.getEntityHealth(archer)).toBeNull();
  });

  it('calls in just the worker who took a hit, even if saved before the next decision', () => {
    const { b, archer, victim, other } = archery();
    expect(b.selectEntityById(archer)).toBe(true);
    expect(b.issueContextCommandAtEntity(victim)).toBe(true);
    const step = (bridge: typeof b, ticks: number) => {
      for (let i = 0; i < ticks; i++) bridge.step(100);
      return new Map(codecSlotValue(bridge.saveGame(), unitCommandsCodec));
    };
    expect(step(b, 62).has(victim)).toBe(false);
    expect(b.getEntityHealth(victim)?.currentHp).toBe(25);
    step(b, 6);
    expect(b.getRecentPlayerHits().some(hit => hit.targetId === victim)).toBe(true);
    expect(b.getEntityHealth(victim)?.currentHp).toBeLessThan(25);
    expect(b.deleteSelectedEntity()).toBe(true);
    const savedGame = b.saveGame();
    const resumed = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (const game of [b, resumed]) {
      const orders = step(game, 25);
      expect.soft(orders.get(victim)?.type).toBe('garrison');
      expect(orders.has(other)).toBe(false);
      expect(game.world.getComponent(other, 'gatherer')).toMatchObject({ task: 'gathering' });
      step(game, 66);
      const inside = () => new Map(codecSlotValue(game.saveGame(), garrisonedUnitToBuildingCodec));
      expect.soft(inside().has(victim)).toBe(true);
      expect(inside().has(other)).toBe(false);
      step(game, 150);
      expect(inside().has(victim)).toBe(false);
      expect(game.getEntityHealth(victim)?.currentHp).toBeGreaterThan(0);
    }
  });
});

describe('computer villagers working far from town', () => {
  it('starts a single walk home for the exposed worker and leaves the rest working', () => {
    const { step, worker, local, b } = woodLine('danger');
    const first = step(2);
    expect(b.isCellVisibleForOwner(2, visitor.x, visitor.y)).toBe(true);
    const order = first.get(worker);
    expect(order?.type).toBe('move');
    expect(order!.target.x).toBeGreaterThanOrEqual(home.x - 1);
    expect(local).toBeDefined();
    expect(first.has(local!)).toBe(false);
    const later = step(32);
    expect(later.get(worker)?.target).toEqual(order!.target);
    expect(b.getEconomyState().units.find(v => v.id === worker)!.x).toBeGreaterThan(crew.x);
  });

  it('takes cover when the militia follows the retreating woodcutter into town', () => {
    const { step, worker, b } = woodLine('danger');
    expect(step(2).get(worker)?.type).toBe('move');
    expect(step(160).get(worker)?.type).toBe('move');
    // The Militia reaches (21,13) on the next decision. The worker
    // still has several cells to walk and can claim a place now.
    const savedGame = b.saveGame();
    const resumed = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (const game of [b, resumed]) {
      for (let i = 0; i < 30; i++) game.step(100);
      expect(new Map(codecSlotValue(game.saveGame(), unitCommandsCodec)).get(worker)?.type).toBe('garrison');
      for (let i = 0; i < 30; i++) game.step(100);
      expect(new Map(codecSlotValue(game.saveGame(), garrisonedUnitToBuildingCodec)).has(worker)).toBe(true);
    }
  });

  it('reserves the only worker until the walk ends, even after losing sight', () => {
    const { step, worker, b } = woodLine('last');
    const orders = observeBuilderOrders(b);
    const retreat = step(2).get(worker);
    expect(retreat?.type).toBe('move');
    const partway = step(104);
    expect(orders).toHaveLength(0);
    expect(b.isCellVisibleForOwner(2, visitor.x, visitor.y)).toBe(false);
    expect(partway.get(worker)?.type).toBe('move');
    expect(partway.get(worker)?.target).toEqual(retreat!.target);
    // At 0.8 cells per second the 17-cell trip needs just over 21 s.
    step(104);
    expect(b.getEconomyState().units.find(v => v.id === worker)).toMatchObject(retreat!.target);
    expect(orders).toHaveLength(0);
    expect(step(8).has(worker)).toBe(false);
    // The militia followed the worker home. Only a sheltered Villager
    // lets the Town Center fire, so the worker must survive that stay
    // and be available to build again after the all-clear.
    const generation = b.world.getEntityGeneration(worker);
    step(80);
    const inside = () => new Map(codecSlotValue(b.saveGame(), garrisonedUnitToBuildingCodec)).has(worker);
    expect(inside()).toBe(true);
    expect(orders).toHaveLength(0);
    step(240);
    expect(inside()).toBe(false);
    expect(b.world.getEntityGeneration(worker)).toBe(generation);
    expect(orders.length).toBeGreaterThan(0);
  });

  it.each(['hidden', 'civilian', 'ally', 'distant', 'blocked'] as const)(
    'keeps working when the sighting or path is %s', mode => {
      const { step, worker, b } = woodLine(mode);
      const orders = step(2);
      if (mode === 'hidden') expect(b.isCellVisibleForOwner(2, visitor.x, visitor.y)).toBe(false);
      expect(orders.has(worker)).toBe(false);
    },
  );
});
