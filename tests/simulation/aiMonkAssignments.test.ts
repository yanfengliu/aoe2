import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { monkTasksCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import type { UnitTransformComponent } from '../../src/game/simulation/types';
import { asSchema2Blob, worldStateOf } from './saveBlobTestUtils';

function dispatch({ active = false, other = false, second = false, legacy = false, wait = 0, gap = 1 } = {}) {
  const seed = 'relic-patrol';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 43, y: 20 }, disableAi: true },
      { owner: 2, townCenter: { x: 6, y: 8 }, startingAge: 'castle-age',
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 43, 20),
      ownedSpawn('town-center', 2, 6, 8),
      ownedSpawn('monastery', 2, 10, 14),
      ownedSpawn('monk', other ? 1 : 2, 18, 16, { vision: 11 }),
      ownedSpawn('missionary', 2, 18, 17, { vision: 11 }),
      ownedSpawn('militia', 2, 18, 18, { startHp: 10 }),
      gaiaSpawn('relic', 24, 16, { amount: 0 }),
      ...(second ? [gaiaSpawn('relic', 27, 17, { amount: 0 })] : []),
    ],
  };
  const map = () => new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const first = createSimulationBridge(seed, {
    savedGame: createWorld(seed, map(), undefined, 'live', { scenario }).saveGame(), renderProjection: 'on-read',
  });
  const { units, resources } = first.getEconomyState();
  const monk = units.find(u => u.unitType === 'monk')!.id;
  const missionary = units.find(u => u.unitType === 'missionary')!.id;
  const wounded = units.find(u => u.unitType === 'militia')!.id;
  const near = resources.find(u => u.x === 24)!.id;
  const far = resources.find(u => u.x === 27)?.id;
  const { world } = first;
  const tick = 1_000;
  if (wait) world.runMaintenance(() => {
    const transform = world.getComponent<UnitTransformComponent>(monk, 'unitTransform')!;
    world.setComponent(monk, 'unitTransform', {
      ...transform, trafficProgressCellX: 18, trafficProgressCellY: 16,
      trafficProgressTick: tick - wait, trafficAttemptTick: tick - gap,
    });
  });
  const saved = first.saveGame();
  const savedGame = { ...saved, worldSnapshot: { ...saved.worldSnapshot, tick } };
  if (active) worldStateOf(savedGame)[monkTasksCodec.slot] = [
    [monk, { kind: 'pickup', targetEntityRef: world.getEntityRef(near)! }],
  ];
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const historical = legacy ? createWorld(seed, map(), asSchema2Blob(savedGame), 'replay') : null;
  if (historical) historical.world.step();
  else game.step(100);
  const orders = (historical ?? game).pendingCommands.filter(c => c.type === 'monk.contextAtEntity').map(c => {
    const data = c.data as { unitId: number; intendedTaskKind: string; targetEntityId: number };
    return [data.unitId, data.intendedTaskKind, data.targetEntityId];
  });
  return { game, orders, monk, missionary, near, far, wounded };
}

describe('AI relic parties', () => {
  it('splits two collectors between two known relics in one decision', () => {
    const { orders, monk, missionary, near, far } = dispatch({ second: true });
    expect(far).toBeDefined();
    expect(orders).toEqual([[monk, 'pickup', near], [missionary, 'pickup', far]]);
  });

  it.each([false, true])('heals while a teammate fetches the only relic (walking %s)', active => {
    const { orders, monk, missionary, near, wounded, game } = dispatch({ active });
    expect(orders).toEqual([...(active ? [] : [[monk, 'pickup', near]]), [missionary, 'heal', wounded]]);
    for (let tick = 0; tick < 100; tick++) game.step(100);
    expect(game.getEntityHealth(wounded)!.currentHp).toBeGreaterThan(10);
  });

  it('never treats the other side’s private orders as a claim', () => {
    const { orders, missionary, near } = dispatch({ active: true, other: true });
    expect(orders).toEqual([[missionary, 'pickup', near]]);
  });

  it.each([[750, 1, false], [751, 1, true], [751, 2, false]] as const)(
    'allows help after a continuous traffic stall (wait %d, gap %d)', (wait, gap, rescue) => {
      const { orders, missionary, near, wounded } = dispatch({ active: true, wait, gap });
      expect(orders).toEqual([[missionary, ...(rescue ? ['pickup', near] : ['heal', wounded])]]);
    });

  it('keeps both orders in historical schema 2 simulations', () => {
    const { orders, monk, missionary, near } = dispatch({ legacy: true });
    expect(orders).toEqual([[monk, 'pickup', near], [missionary, 'pickup', near]]);
  });
});
