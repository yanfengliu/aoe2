import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { garrisonedByBuildingCodec, queuedEntityOrdersCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { codecSlotValue } from './saveBlobTestUtils';

function village() {
  const seed = 'sheltered-crew';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 8, y: 8 }, disableAi: true },
      { owner: 2, townCenter: { x: 27, y: 8 }, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 8, 8, { vision: 15 }),
      ownedSpawn('villager', 1, 7, 8, { vision: 4, startHp: 12 }),
      ownedSpawn('archer', 1, 7, 9, { vision: 4 }),
      ownedSpawn('villager', 1, 7, 10, { vision: 4 }),
      ownedSpawn('town-center', 2, 20, 8, { vision: 7 }),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const b = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const units = b.getEconomyState().units.filter(u => u.owner === 1);
  const town = b.getEconomyState().buildings.find(t => t.owner === 1)!;
  expect(b.selectUnitsByIds(units.map(u => u.id))).toBe(true);
  expect(b.issueContextCommandAtEntity(town.id, { garrison: true })).toBe(true);
  expect(b.issueMoveCommand(16, 10, { queue: true })).toBe(true);
  b.step(100);
  expect(b.selectEntityById(town.id)).toBe(true);
  expect(b.getSelectionState().inventory).toBe('3 / 15 garrisoned');
  const [a, archer, other] = units.map(u => b.world.getEntityRef(u.id)!);
  const building = b.world.getEntityRef(town.id)!;
  const one = { owner: 1, building, anchor: a!, units: [a!] };
  const inside = (game = b) => new Map(codecSlotValue(game.saveGame(), garrisonedByBuildingCodec)).get(town.id) ?? [];
  return { b, one, inside, town, a: a!, archer: archer!, other: other! };
}

describe('the portraits inside a building', () => {
  it('shows the own occupants and hides them on another building', () => {
    const { b, one, a, archer, other } = village();
    expect(b.getSelectionState().garrison).toEqual({
      owner: 1, building: one.building, capacity: 15, occupants: [
        { ref: a, type: 'villager' }, { ref: archer, type: 'archer' }, { ref: other, type: 'villager' },
      ],
    });
    expect(b.getEntityHealth(a.id)?.currentHp).toBeLessThan(25);
    expect(b.selectEntityAtCell(20, 8)).toBe(true);
    expect(b.getSelectionState().garrison).toBeUndefined();
    expect(b.issueAction('ungarrison', one)).toBe(false);
  });

  it('holds a Shift order even when the worker enters immediately on the first click', () => {
    const { b, a, archer, inside } = village();
    expect(b.issueAction('back-to-work')).toBe(true);
    b.step(100);
    expect(inside()).toEqual([archer.id]);
    // Return to the pre-alarm cell first, then take the queued walk.
    const order = () => b.getDebugSnapshot().unitPaths.find(path => path.id === a.id);
    for (let i = 0; i < 100 && order()?.toX !== 16; i++) b.step(100);
    expect(order()).toMatchObject({
      commandType: 'move', toX: 16, toY: 10,
    });
  });

  it('releases just the requested member through a save, keeps other queues and follows the flag', () => {
    const { b, a, archer, other, one, inside } = village();
    expect(b.issueContextCommand(15, 8)).toBe(true);
    b.step(100);
    expect(b.issueAction('ungarrison', one)).toBe(true);
    const savedGame = b.saveGame();
    expect(inside()).toHaveLength(3);
    expect(new Map(codecSlotValue(savedGame, queuedEntityOrdersCodec)).size).toBe(3);
    const resumed = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (const game of [b, resumed]) {
      game.step(100);
      expect(inside(game)).toEqual([archer.id, other.id]);
      const pending = new Map(codecSlotValue(game.saveGame(), queuedEntityOrdersCodec));
      expect(pending.has(a.id)).toBe(false);
      expect(pending.has(other.id)).toBe(true);
      for (let i = 0; i < 160; i++) game.step(100);
      expect(game.world.getComponent(a.id, 'position')).toMatchObject({ x: 15, y: 8 });
      expect(inside(game)).toEqual([archer.id, other.id]);
    }
  });

  it('rejects stale actors, wrong owners and an empty release without falling through to G', () => {
    const { b, a, archer, one, inside } = village();
    const stale = { ...a, generation: a.generation + 1 };
    for (const request of [
      { ...one, units: [] }, { ...one, units: [stale] }, { ...one, owner: 2 },
      { ...one, anchor: stale, units: [archer] }, { ...one, building: { ...one.building, generation: one.building.generation + 1 } },
      { ...one, units: [one.building] },
    ]) expect(b.issueAction('ungarrison', request)).toBe(false);
    expect(b.issueAction('ring-town-bell', one)).toBe(false);
    b.step(100);
    expect(inside()).toHaveLength(3);
  });

  it('rechecks the clicked member when two paused orders apply at once', () => {
    const { b, one, archer, other, inside } = village();
    expect(b.issueAction('ungarrison', one)).toBe(true);
    expect(b.issueAction('ungarrison', { ...one, units: [archer, other] })).toBe(true);
    b.step(100);
    expect(inside()).toEqual([archer.id, other.id]);
    expect(b.issueAction('ungarrison')).toBe(true);
    b.step(100);
    expect(inside()).toHaveLength(0);
  });
});
