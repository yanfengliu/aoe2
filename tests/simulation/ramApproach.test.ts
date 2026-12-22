import { SessionRecorder, SessionReplayer, type SessionBundle } from 'civ-engine';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge, type SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import type { GameEvents, GameCommands } from '../../src/game/simulation/bridge/pureHelpers';
import type { UnitType } from '../../src/game/simulation/types';

const seed = 'approach-positions';
const line: UnitType[] = ['battering-ram', 'capped-ram', 'siege-ram'];
function prepare(entrance: 'open' | 'single' | 'corridor' | 'hook', lineup = line) {
  const scenario: PrototypeScenario = {
    seed,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 4, y: 21 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 27, y: 22 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 4, 21),
      ownedSpawn('town-center', 2, 27, 22),
      ownedSpawn('watch-tower', 2, 10, 5),
      ownedSpawn('barracks', 2, 9, 2),
      ...(entrance === 'hook' ? [ownedSpawn('stone-wall', 2, 9, 7), ownedSpawn('stone-wall', 2, 11, 5)] : []),
      ...[9, 11].flatMap((x) =>
        Array.from({ length: entrance === 'open' || entrance === 'hook' ? 0 : entrance === 'single' ? 1 : 7 }, (_, i) =>
          ownedSpawn('stone-wall', 2, x, 5 + i),
        ),
      ),
      ...lineup.map((type, i) => ownedSpawn(type, 1, 10, entrance === 'hook' && !i ? 6 : 7 + i, { vision: 8 })),
    ],
  };
  const map = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  return createSimulationBridge(seed, {
    savedGame: createWorld(seed, map, undefined, 'live', { scenario }).saveGame(),
    renderProjection: 'on-read',
  });
}

function order(game: SimulationBridge) {
  const state = game.getEconomyState();
  const target = state.buildings.find((b) => b.buildingType === 'watch-tower')!.id;
  const units = state.units.map((u) => u.id);
  for (const id of units) {
    expect(game.selectEntityById(id)).toBe(true);
    expect(game.issueContextCommandAtEntity(target)).toBe(true);
  }
  return { units, target };
}

function contacts(game: SimulationBridge, { units, target }: ReturnType<typeof order>) {
  const strikes = new Map<number, string>();
  for (let t = 0; t < 450 && strikes.size < units.length; t++) {
    expect(game.step(100).ticks).toBe(1);
    for (const hit of game.getRecentPlayerHits()) {
      if (hit.tick !== game.world.tick || hit.targetId !== target || strikes.has(hit.attackerId)) continue;
      const at = game.getEconomyState().units.find((u) => u.id === hit.attackerId)!;
      strikes.set(hit.attackerId, at.x + ',' + at.y);
    }
  }
  expect([...strikes.keys()].sort()).toEqual([...units].sort());
  return strikes;
}

describe('short approaches to an occupied contact position', () => {
  it('uses all three free sides of the tower from a column of mixed ram tiers', () => {
    const game = prepare('open');
    const ids = order(game);
    const hits = contacts(game, ids);
    expect(hits.get(ids.units[0])).toBe('10,6');
    expect([...hits.values()].sort()).toEqual(['10,6', '11,5', '9,5']);
  });

  it('splits equal paths at the first fork without crossing back behind the first arrival', () => {
    const game = prepare('open');
    const { units, target } = order(game);
    const sides = new Map<number, Set<number>>();
    const hit = new Set<number>();
    for (let t = 0; t < 100 && hit.size < units.length; t++) {
      expect(game.step(100).ticks).toBe(1);
      for (const u of game.getEconomyState().units) {
        if (u.x === 10) continue;
        if (!sides.has(u.id)) sides.set(u.id, new Set());
        sides.get(u.id)!.add(Math.sign(u.x - 10));
      }
      for (const h of game.getRecentPlayerHits()) if (h.targetId === target) hit.add(h.attackerId);
    }
    expect([...sides.values()].map((s) => s.size)).toEqual([1, 1]);
    expect(new Set([...sides.values()].flatMap((s) => [...s]))).toEqual(new Set([-1, 1]));
    expect(hit).toEqual(new Set(units));
  });

  it('takes a free side when another melee soldier has already reached the building', () => {
    const game = prepare('open', ['knight', 'man-at-arms', 'knight']);
    const ids = order(game);
    const hits = contacts(game, ids);
    expect([...hits.values()].sort()).toEqual(['10,6', '11,5', '9,5']);
  });

  it('finishes a six-step walk around the occupied corner without turning back', () => {
    const game = prepare('hook', ['knight', 'knight']);
    const ids = order(game);
    const hits = contacts(game, ids);
    expect([...hits.values()]).toEqual(['10,6', '9,5']);
  });

  it('keeps landing hits from the only free face in open ground', () => {
    const game = prepare('single');
    expect([...contacts(game, order(game)).values()]).toEqual(['10,6', '10,6', '10,6']);
  });

  it('queues in a one-cell lane and lets all three reach the tower in turn', () => {
    const game = prepare('corridor');
    const { units, target } = order(game);
    const served: number[] = [];
    for (let t = 0; t < 450 && served.length < units.length; t++) {
      expect(game.step(100).ticks).toBe(1);
      for (const hit of game.getRecentPlayerHits()) {
        if (hit.tick !== game.world.tick || hit.targetId !== target) continue;
        const queue = game.getEconomyState().units;
        expect(queue.find((u) => u.id === hit.attackerId)).toMatchObject({ x: 10, y: 6 });
        expect(queue.filter((u) => u.id !== hit.attackerId).every((u) => u.x === 10 && u.y > 6)).toBe(true);
        served.push(hit.attackerId);
        // Spec §12 requires following units to wait. Clear the lead unit
        // through the public command so each follower has a turn.
        expect(game.selectEntityById(hit.attackerId)).toBe(true);
        expect(game.deleteSelectedEntity()).toBe(true);
      }
    }
    expect(served).toEqual(units);
  });

  it('sustains the original attack when the whole column must wait in line', () => {
    const game = prepare('corridor');
    const { units, target } = order(game);
    const ticks: number[] = [];
    for (let t = 0; t < 450 && ticks.length < 3; t++) {
      expect(game.step(100).ticks).toBe(1);
      for (const hit of game.getRecentPlayerHits()) {
        if (hit.tick !== game.world.tick || hit.targetId !== target) continue;
        expect(hit.attackerId).toBe(units[0]);
        ticks.push(hit.tick);
      }
    }
    expect(ticks).toHaveLength(3);
    expect(ticks[2] - ticks[1]).toBe(ticks[1] - ticks[0]);
  });

  it('does not divert an ordinary escort following the first ram', () => {
    const game = prepare('open', ['battering-ram', 'pikeman']);
    expect([...contacts(game, order(game)).values()]).toEqual(['10,6', '10,6']);
  });

  it('preserves movement and hits through a save and a checked replay', () => {
    const game = prepare('open');
    const recorder = new SessionRecorder({ world: game.world, snapshotInterval: 19, terminalSnapshot: true });
    recorder.connect();
    try {
      const ids = order(game);
      for (let t = 0; t < 15; t++) game.step(100);
      const loaded = createSimulationBridge(seed, {
        savedGame: structuredClone(game.saveGame()),
        renderProjection: 'on-read',
      });
      const hits = contacts(game, ids);
      expect(contacts(loaded, ids)).toEqual(hits);
      expect(loaded.world.tick).toBe(game.world.tick);
      expect(loaded.getEntityHealth(ids.target)).toEqual(game.getEntityHealth(ids.target));
    } finally {
      recorder.disconnect();
    }
    const bundle = recorder.toBundle() as unknown as SessionBundle<GameEvents, GameCommands>;
    const replay = SessionReplayer.fromBundle(bundle, {
      worldFactory: (snapshot) => createReplayWorldOnly(snapshot),
      skipRegistrationCheck: true,
    });
    const checked = replay.selfCheck();
    expect(checked.ok).toBe(true);
    expect(checked.checkedSegments).toBe(replay.snapshotTicks().length - 1);
    expect(checked.checkedSegments).toBeGreaterThan(0);
    expect(checked.skippedSegments).toEqual([]);
    expect(replay.snapshotTicks().at(-1)).toBe(game.world.tick);
  });
});
