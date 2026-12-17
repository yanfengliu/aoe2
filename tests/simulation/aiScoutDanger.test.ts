import type { Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { worldStateOf } from './saveBlobTestUtils';

function patrol({ townX = 16, busy = false, hurt = false, soldier = false, natural = true, sentry = false, ambush = false } = {}) {
  const seed = 'scout-watch';
  const town = ambush ? { x: 20, y: 3 } : sentry ? { x: 9, y: 15 } : { x: 2, y: 24 };
  const townY = ambush ? 2 : 12;
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: townX, y: townY }, team: 1, disableAi: true },
      { owner: 2, townCenter: town, team: 2 },
    ],
    spawns: [
      ownedSpawn('town-center', 1, townX, townY, { vision: 8 }),
      ownedSpawn('town-center', 2, town.x, town.y, { vision: 8 }),
      ownedSpawn('scout', 2, 13, 13, {
        vision: 6, ...(hurt ? { startHp: 12 } : {}), ...(natural ? { velocity: { dx: 1, dy: 1 },
          wanderBounds: sentry ? { minX: 12, maxX: 14, minY: 12, maxY: 14 } : { minX: 3, maxX: 23, minY: 5, maxY: 21 } } : {}),
      }),
      ...(soldier || ambush ? [ownedSpawn('spearman', 1, 16, ambush ? 11 : 13, { vision: 6 })] : []),
    ],
  };
  const start = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), undefined, 'live', { scenario });
  const snapshot = start.saveGame();
  const [id] = start.world.query('unit', 'position');
  if (busy) worldStateOf(snapshot)[unitCommandsCodec.slot] = [[id, {
    type: 'move', target: ambush ? { x: 12, y: 10 } : { x: 15, y: 13 },
  }]];
  const game = createSimulationBridge(seed, { savedGame: snapshot, renderProjection: 'on-read' });
  function orders() {
    return game.pendingCommands.filter(c => (c.data as { unitId: number }).unitId === id);
  }
  return { game, id, orders };
}

describe('a scout keeps watch instead of joining a distant fight', () => {
  it.each([false, true])('gets clear of a visible town even in mid-leg (moving=%s)', busy => {
    const { game, id, orders } = patrol({ busy });
    game.step(100);
    expect(orders().map(c => c.type)).toEqual(['unit.move']);
    for (let t = 0; t < 80; t++) {
      expect(orders().some(c => c.type === 'unit.attack')).toBe(false);
      game.step(100);
    }
    const p = game.world.getComponent<Position>(id, 'position')!;
    expect(Math.max(0, 16 - p.x) + Math.max(0, 12 - p.y, p.y - 15)).toBeGreaterThan(6);
  });

  it.each([false, true])('avoids a dangerous shortcut to a safe endpoint on the way home (moving=%s)', busy => {
    const { game, id, orders } = patrol({ hurt: true, townX: 38, ambush: true, busy });
    const spearman = [...game.world.query('unit', 'position')].find(unit => unit !== id)!;
    game.selectEntityById(spearman);
    expect(game.setSelectionStance('stand-ground')).toBe(true);
    const walked = new Set<string>();
    for (let tick = 0; tick < 31; tick++) {
      game.step(100);
      if (tick === 0) expect(orders().map(order => order.type)).toEqual(['unit.move']);
      const { x, y } = game.world.getComponent<Position>(id, 'position')!;
      const guard = game.world.getComponent<Position>(spearman, 'position')!;
      expect(guard).toMatchObject({ x: 16, y: 11 });
      expect(Math.abs(x - 16) + Math.abs(y - 11), 'walked to ' + x + ',' + y).toBeGreaterThan(4);
      walked.add(x + ',' + y);
    }
    expect(walked.size).toBeGreaterThan(1);
  });

  it('does not chase a nearby defender in the pause between legs', () => {
    const { game, orders } = patrol({ soldier: true, townX: 35 });
    for (let t = 0; t < 210; t++) {
      game.step(100);
      expect(orders().some(c => c.type === 'unit.attack')).toBe(false);
    }
  });

  it('leaves the usual guard reaction alone on a regular unit', () => {
    const { game, orders } = patrol({ soldier: true, natural: false, townX: 35 });
    game.step(100);
    expect(orders().map(c => c.type)).toEqual(['unit.attack']);
  });

  it('heads for home after taking damage even after the cause has left sight', () => {
    const { game, orders } = patrol({ hurt: true, townX: 43 });
    game.step(100);
    const [first] = orders();
    expect(first?.type).toBe('unit.move');
    const { target } = first.data as { target: Position };
    expect(Math.abs(target.x - 2) + Math.abs(target.y - 24)).toBeLessThan(22);
  });

  it('keeps a lookout near home once wounded, even when it can no longer see any enemy', () => {
    const { game, id, orders } = patrol({ hurt: true, townX: 43, sentry: true });
    const stops = new Set<string>();
    for (let t = 0; t < 600; t++) {
      game.step(100);
      if (t < 210) continue;
      for (const order of orders()) {
        if (order.type === 'unit.move') stops.add(JSON.stringify((order.data as { target: Position }).target));
      }
    }
    expect(stops.size).toBeGreaterThanOrEqual(3);
    const p = game.world.getComponent<Position>(id, 'position')!;
    expect(Math.abs(p.x - 11) + Math.abs(p.y - 17)).toBeLessThan(13);
  });

  it('makes the same choice when a town outside its sight moves', () => {
    const actions = [20, 43].map(townX => {
      const { game, orders } = patrol({ townX });
      game.step(100);
      return orders();
    });
    expect(actions[0]).toHaveLength(1);
    expect(actions[1]).toEqual(actions[0]);
  });
});
