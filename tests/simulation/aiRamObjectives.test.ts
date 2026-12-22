import { describe, expect, it } from 'vitest';
import { RAM_LINE, type RamLineUnit } from '../../src/game/simulation/aiSiege';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { asSchema2Blob, codecSlotValue } from './saveBlobTestUtils';

function approach({
  model = 'battering-ram' as RamLineUnit,
  blocked = false,
  hiddenGap = false,
  wonder = false,
  house = true,
  workers = true,
  vision = 11,
  startX = 21,
  escort = 6,
} = {}) {
  const seed = 'ram-objectives';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 26, y: 12 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 43, y: 25 }, team: 2, startingAge: 'castle-age' },
      { owner: 3, townCenter: { x: 8, y: 23 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 26, 12),
      ownedSpawn('town-center', 2, 43, 25),
      ownedSpawn('town-center', 3, 8, 23),
      // A closer ally and distractors at the edge of a live enemy town.
      ownedSpawn('castle', 3, 16, 9),
      ...(house ? [ownedSpawn('house', 1, 21, 10)] : []),
      ...(workers ? [ownedSpawn('villager', 1, 22, 19)] : []),
      ...(wonder ? [ownedSpawn('wonder', 1, 29, 18)] : []),
      ...(blocked ? Array.from({ length: MAP_HEIGHT - Number(hiddenGap) }, (_, y) => ownedSpawn('stone-wall', 1, 24, y)) : []),
      ownedSpawn(model, 2, startX, 14, { vision }),
      ...Array.from({ length: escort }, (_, i) => ownedSpawn('militia', 2, 16 + i, 24)),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const snapshot = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { savedGame: snapshot, renderProjection: 'on-read' });
  const { units, buildings } = game.getEconomyState();
  const ram = units.find(u => u.unitType === model)!.id;
  const civilian = units.find(u => u.owner === 1)?.id;
  const soldier = units.find(u => u.unitType === 'militia')?.id;
  const center = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!.id;
  const dwelling = buildings.find(b => b.buildingType === 'house')?.id;
  const monument = buildings.find(b => b.buildingType === 'wonder')?.id;
  const orders = (id: number, source = game.pendingCommands) => source
    .filter(c => c.type === 'unit.attack' && (c.data as { unitId: number }).unitId === id)
    .map(c => (c.data as { targetEntityId: number }).targetEntityId);
  return { game, seed, snapshot, ram, center, soldier, civilian, dwelling, monument, orders };
}

describe('the computer gives rams a building objective during a push', () => {
  it.each(RAM_LINE)('%s chooses the visible enemy Town Center over a house, an ally and a villager', model => {
    const { game, ram, center, soldier, civilian, orders } = approach({ model });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 26, 12)).toBe(true);
    expect(orders(soldier!)).toEqual([civilian]);
    expect(orders(ram)).toEqual([center]);
    for (let i = 0; i < 62; i++) {
      game.step(100);
      expect(orders(ram)).toEqual([]);
    }
    const command = new Map(codecSlotValue(game.saveGame(), unitCommandsCodec)).get(ram);
    expect(command?.targetEntityRef?.id).toBe(center);
  });

  it('gives a visible Wonder priority even over a nearer Town Center', () => {
    const { game, ram, monument, orders } = approach({ wonder: true });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 29, 18)).toBe(true);
    expect(orders(ram)).toEqual([monument]);
  });

  it('ignores a hidden Wonder and can see the far edge of the Town Center', () => {
    const { game, ram, center, orders } = approach({ wonder: true, vision: 5 });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 26, 12)).toBe(false);
    expect(game.isCellVisibleForOwner(2, 26, 14)).toBe(true);
    expect(game.isCellVisibleForOwner(2, 29, 18)).toBe(false);
    expect(orders(ram)).toEqual([center]);
  });

  it('picks a reachable fallback when the visible Town Center is sealed off', () => {
    const { game, ram, dwelling, orders } = approach({ blocked: true });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 26, 12)).toBe(true);
    expect(orders(ram)).toEqual([dwelling]);
  });

  it('switches from a lesser job as the town comes into view without resetting the order every decision', () => {
    const { game, ram, dwelling, center, orders } = approach({ vision: 6, startX: 18 });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 26, 14)).toBe(false);
    expect(orders(ram)).toEqual([dwelling]);
    const next: number[] = [];
    for (let i = 0; i < 140; i++) {
      game.step(100);
      next.push(...orders(ram));
    }
    expect(game.isCellVisibleForOwner(2, 26, 14)).toBe(true);
    expect(next).toEqual([center]);
    expect(game.getEconomyState().buildings.some(b => b.id === dwelling && b.buildingType === 'house')).toBe(true);
  });

  it.each([true, false])('breaches the visible line without detecting a gap in fog (%s)', hiddenGap => {
    const { game, ram, orders } = approach({ blocked: true, house: false, hiddenGap });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 24, MAP_HEIGHT - 1)).toBe(false);
    const wall = game.getEconomyState().buildings.find(b => b.x === 24 && b.y === 14)!;
    expect(orders(ram)).toEqual([wall.id]);
  });

  it('uses a reachable part of the wall when no building behind it is accessible', () => {
    const { game, ram, orders } = approach({ blocked: true, house: false });
    game.step(100);
    const wall = game.getEconomyState().buildings.find(b => b.x === 24 && b.y === 14)!;
    expect(wall.buildingType).toBe('stone-wall');
    expect(orders(ram)).toEqual([wall.id]);
  });

  it('keeps the group threshold while the other owner has units and no building is in sight', () => {
    const { game, ram, orders } = approach({ escort: 0, house: false, vision: 2 });
    game.step(100);
    expect(orders(ram)).toEqual([]);
  });

  it('still finishes a town with no units, below the normal group threshold', () => {
    const { game, ram, center, orders } = approach({ escort: 0, workers: false });
    game.step(100);
    expect(orders(ram)).toEqual([center]);
  });

  it('preserves the recorded priority for historical replay', () => {
    const { seed, snapshot, ram, civilian, orders } = approach();
    const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
    const replay = createWorld(seed, visibility, asSchema2Blob(snapshot), 'replay');
    replay.world.step();
    expect(orders(ram, replay.pendingCommands)).toEqual([civilian]);
  });
});
