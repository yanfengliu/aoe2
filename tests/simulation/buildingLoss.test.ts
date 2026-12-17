import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { constructionStatesCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { makeReplayBridge } from '../../src/game/simulation/replay/makeReplayBridge';
import { codecSlotValue, worldStateOf } from './saveBlobTestUtils';

function breach({ owner = 1, ally = false, ranged = false, site = false, vision = 1, armed = true, health = 1, last = false } = {}) {
  const seed = 'the-last-blow';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 4, y: 4 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 40, y: 4 }, team: ally ? 1 : 2, disableAi: true },
      { owner: 3, townCenter: { x: 42, y: 27 }, team: 3, disableAi: true },
    ],
    spawns: [
      ...(last ? [] : [ownedSpawn('town-center', 1, 4, 4)]),
      ownedSpawn('town-center', 2, 40, 4),
      ownedSpawn('town-center', 3, 42, 27),
      ownedSpawn('barracks', owner, 20, 16, { startHp: health, unstartedFoundation: site, vision }),
      ownedSpawn(ranged ? 'crossbowman' : 'siege-ram', 2, ranged ? 15 : 19, 16, { vision: 8 }),
    ],
  };
  const setup = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), undefined, 'live', {
    scenario, civilizationsByOwner: new Map([[owner, 'Goths']]),
  });
  const building = setup.getEconomyState().buildings.find(b => b.buildingType === 'barracks')!;
  const id = building.id;
  const savedGame = setup.saveGame();
  const state = worldStateOf(savedGame);
  if (site) {
    const sites = constructionStatesCodec.deserialize(codecSlotValue(savedGame, constructionStatesCodec));
    const place = sites.get(id)!;
    place.buildProgressTicks = Math.round(place.totalBuildTicks * 0.61);
    state[constructionStatesCodec.slot] = constructionStatesCodec.serialize(sites);
  }
  if (armed) {
    state[unitCommandsCodec.slot] = [[setup.getEconomyState().units[0]!.id, {
      type: 'attack', target: { x: 20, y: 16 }, targetEntityKind: 'building', targetEntityRef: setup.world.getEntityRef(id),
    }]];
  }
  const bridge = createSimulationBridge(seed, { savedGame: structuredClone(savedGame), renderProjection: 'on-read' });
  const losses = () => bridge.getRenderState().frame?.recentBuildingLosses ?? [];
  return { id, bridge, losses, savedGame };
}

describe('a witnessed building loss', () => {
  it.each([false, true])('keeps only the structure standing before a fatal ram hit (site %s)', site => {
    const { bridge, id, losses } = breach({ site, health: 47 });
    const before = bridge.getRenderState().entities.find(e => e.id === id)!;
    expect(before.currentHp).toBe(47);
    if (site) expect(before.buildProgress).toBeCloseTo(0.61, 1);
    expect(losses()).toEqual([]);
    bridge.step(100);
    expect(bridge.getEntityHealth(id)).toBeNull();
    expect(bridge.getRenderState().entities.some(e => e.id === id)).toBe(false);
    expect(losses()).toHaveLength(1);
    const record = losses()[0]!;
    expect(record.tick).toBe(bridge.world.tick);
    expect(record.building).toMatchObject({
      id, generation: before.generation, x: 20, y: 16, entityType: 'barracks',
      footprintWidth: before.footprintWidth, footprintHeight: before.footprintHeight,
      currentHp: 47, maxHp: before.maxHp, architecture: before.architecture, tint: before.tint,
      visualVariant: before.visualVariant, selected: false, isMemory: false,
    });
    expect(record.building.buildProgress).toBe(before.buildProgress);
    const restored = createSimulationBridge(undefined, { savedGame: bridge.saveGame() });
    expect(restored.getRenderState().frame?.recentBuildingLosses).toBeUndefined();
    bridge.step(500);
    expect(losses()[0]).toEqual(record);
    while (bridge.world.tick < record.tick + 17) bridge.step(100);
    expect(losses()).toEqual([record]);
    bridge.step(100);
    expect(losses()).toEqual([]);
  });

  it('reports the terminal refusal separately from pausing after the fatal blow', () => {
    const { bridge, losses } = breach({ last: true });
    expect(bridge.step(100).ticks).toBe(1);
    expect(bridge.getMatchState().outcome).toBe('defeat');
    expect(losses()).toHaveLength(1);
    const frozen = bridge.getRenderState();
    bridge.setPaused(true);
    expect(bridge.step(250).refusedBecause).toBe('paused');
    bridge.setPaused(false);
    expect(bridge.step(250)).toEqual({ refusedBecause: 'match-over', ticks: 0 });
    expect(bridge.getRenderState()).toEqual(frozen);
  });

  it('waits for impact, then reproduces the loss when replay crosses it', () => {
    const { id, bridge, losses, savedGame } = breach({ ranged: true });
    const replayWorld = createReplayWorldOnly(savedGame.worldSnapshot);
    const replay = makeReplayBridge(replayWorld);
    try {
      for (let i = 1; i <= 80; i++) {
        bridge.step(100);
        replayWorld.step();
        const exists = bridge.world.getComponent(id, 'building') !== undefined;
        expect(replay.getRenderState().frame?.recentBuildingLosses ?? []).toEqual(losses());
        if (!exists) {
          expect(i).toBeGreaterThan(1);
          expect(losses()).toMatchObject([{ tick: i, building: { id, currentHp: 1 } }]);
          return;
        }
        expect(losses()).toEqual([]);
      }
      throw new Error('The shot did not land');
    } finally {
      replay.disposeReplayRenderAdapter();
    }
  });

  it('shows an ally’s witnessed hit and keeps an unwitnessed fight out of the same camera', () => {
    for (const ally of [false, true]) {
      const { id, bridge, losses } = breach({ ally, owner: 3 });
      bridge.step(100);
      expect(bridge.getEntityHealth(id)).toBeNull();
      expect(losses()).toHaveLength(ally ? 1 : 0);
      if (ally) {
        expect(losses()[0]?.push).toEqual({ x: 1, y: 0 });
        expect(Object.keys(losses()[0]!).sort()).toEqual(['building', 'push', 'tick']);
      }
    }
  });

  it('gives a hidden archer no direction cue and isolates the scene from consumer writes', () => {
    const { bridge, id, losses } = breach({ ranged: true, vision: 0 });
    expect(bridge.getRenderState().entities.some(e => e.entityType === 'crossbowman')).toBe(false);
    for (let i = 0; i < 80 && bridge.getEntityHealth(id); i++) bridge.step(100);
    expect(bridge.getEntityHealth(id)).toBeNull();
    expect(losses()).toHaveLength(1);
    expect(losses()[0]).not.toHaveProperty('push');
    losses()[0]!.building.x += 4;
    bridge.step(100);
    expect(losses()[0]?.building).toMatchObject({ id, x: 20, y: 16 });
    expect(losses()[0]).not.toHaveProperty('push');
  });

  it('keeps nonlethal blows and deliberate deletion out of the feed', () => {
    const standing = breach({ health: 1000 });
    standing.bridge.step(100);
    expect(standing.bridge.getEntityHealth(standing.id)!.currentHp).toBeLessThan(1000);
    expect(standing.losses()).toEqual([]);
    const deleted = breach({ armed: false });
    expect(deleted.bridge.selectEntityById(deleted.id)).toBe(true);
    expect(deleted.bridge.deleteSelectedEntity()).toBe(true);
    deleted.bridge.step(100);
    expect(deleted.bridge.getEntityHealth(deleted.id)).toBeNull();
    expect(deleted.losses()).toEqual([]);
  });
});
