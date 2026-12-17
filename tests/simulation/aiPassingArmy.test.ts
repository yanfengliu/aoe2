import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import type { UnitType } from '../../src/game/simulation/types';
import { asSchema2Blob, codecSlotValue, worldStateOf } from './saveBlobTestUtils';

// Two armies crossed the centre of the map in opposite directions. Both
// kept chasing distant workers with a hostile soldier right beside them.
function crossing({
  soldier = 'spearman' as UnitType, distance = 1, sight = 6,
  hostile = true, pursuedX = 32, pursuit = true, legacy = false, imperial = false,
} = {}) {
  const seed = 'crossing-armies';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 43, y: 20 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 6, y: 8 }, team: 2, startingAge: imperial ? 'imperial-age' : 'feudal-age',
        startingResearchedTechnologies: imperial ? ['fletching', 'bodkin-arrow', 'bracer'] : [],
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
      { owner: 3, townCenter: { x: 5, y: 24 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 1, 43, 20),
      ownedSpawn('town-center', 2, 6, 8),
      ownedSpawn('town-center', 3, 5, 24),
      ownedSpawn('villager', 1, pursuedX, 16),
      ownedSpawn('man-at-arms', hostile ? 1 : 3, 20, 16 + distance),
      ownedSpawn(soldier, 2, 20, 16, { vision: sight }),
      ...Array.from({ length: imperial ? 8 : 4 }, (_, i) => ownedSpawn('militia', 2, 6 + i, 14, { vision: 2 })),
    ],
  };
  const map = () => new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const start = createSimulationBridge(seed, {
    savedGame: createWorld(seed, map(), undefined, 'live', { scenario, civilizationsByOwner: new Map([[2, 'Britons']]) }).saveGame(), renderProjection: 'on-read',
  });
  const { units } = start.getEconomyState();
  const worker = units.find(u => u.unitType === 'villager')!.id;
  const enemy = units.find(u => u.unitType === 'man-at-arms')!.id;
  const id = units.find(u => u.x === 20 && u.y === 16)!.id;
  const savedGame = start.saveGame();
  if (pursuit) {
    worldStateOf(savedGame)[unitCommandsCodec.slot] = [[id, {
      type: 'attack', target: { x: pursuedX, y: 16 }, targetEntityKind: 'unit',
      targetEntityRef: start.world.getEntityRef(worker)!,
    }]];
  }
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const historical = legacy ? createWorld(seed, map(), asSchema2Blob(savedGame), 'replay') : null;
  if (historical) historical.world.step();
  else game.step(100);
  const next = (historical ?? game).pendingCommands.filter(c => c.type === 'unit.attack'
    && (c.data as { unitId: number }).unitId === id).map(c => (c.data as { targetEntityId: number }).targetEntityId);
  return { game, id, enemy, worker, next };
}

describe('soldiers on a raid', () => {
  it.each([
    ['spearman', 1], ['archer', 4], ['throwing-axeman', 3],
  ] as const)('%s engages a passing soldier within reach while pursuing a distant worker', (soldier, distance) => {
    const { game, id, enemy, next } = crossing({ soldier, distance });
    expect(next).toEqual([enemy]);
    game.step(100);
    expect(new Map(codecSlotValue(game.saveGame(), unitCommandsCodec)).get(id)?.targetEntityRef?.id).toBe(enemy);
  });

  it.each([false, true])('hits the visible threat when the bow outranges sight (pursuit %s)', pursuit => {
    const { game, enemy, worker, next } = crossing({
      imperial: true, soldier: 'elite-longbowman', sight: 8, distance: 3, pursuit,
    });
    expect(game.isCellVisibleForOwner(2, 20, 19)).toBe(true);
    expect(game.isCellVisibleForOwner(2, 32, 16)).toBe(false);
    const before = game.getEntityHealth(enemy)!.currentHp;
    expect(next).toEqual([enemy]);
    // With a standing order the first arrow is already away when the
    // replacement reaches the handler. Let it land, then check two more
    // reloads. A fresh order must never hit the hidden worker.
    for (let i = 0; i < 70; i++) game.step(100);
    expect(game.getEntityHealth(enemy)!.currentHp).toBeLessThan(before);
    expect(game.getEntityHealth(worker)!.currentHp).toBe(pursuit ? 15 : 25);
  });

  it('checks the immediate fight before beginning a new chase', () => {
    const { next, enemy } = crossing({ pursuit: false });
    expect(next).toEqual([enemy]);
  });

  it.each([
    { distance: 2 }, { soldier: 'archer', distance: 5 }, { hostile: false },
    { soldier: 'archer', distance: 4, sight: 1 }, { soldier: 'battering-ram' },
    { pursuedX: 21 }, { legacy: true },
  ] as const)('keeps the existing order %j', options => {
    const { next } = crossing(options);
    expect(next).toEqual([]);
  });
});
