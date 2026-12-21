import { describe, expect, it } from 'vitest';

import { garrisonedUnitToBuildingCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { codecSlotValue } from './saveBlobTestUtils';

const town = { x: 20, y: 14 };

function village(computer: boolean, layout: 'detour' | 'tower' | 'corner' | 'open') {
  const seed = 'shelter-walk';
  const owner = computer ? 2 : 1;
  const rival = 3 - owner;
  const far = { x: 48, y: 28 };
  const fence = layout === 'open' ? [] : layout === 'corner'
    ? [...Array.from({ length: 6 }, (_, i) => [18, 11 + i]), [19, 16]]
    : Array.from({ length: 23 }, (_, i) => [18, 4 + i]);
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: computer ? far : town, disableAi: true },
      { owner: 2, townCenter: computer ? town : far, difficulty: 'standard', disableAi: !computer,
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', rival, far.x, far.y, { vision: 4 }),
      ownedSpawn('town-center', owner, town.x, town.y, { vision: 10 }),
      ownedSpawn('villager', owner, 17, 15, { vision: 4 }),
      gaiaSpawn('tree', 16, 15, { amount: 100 }),
      ...fence.map(([x, y]) => ownedSpawn('stone-wall', owner, x!, y!, { vision: 1 })),
      ...(layout === 'tower' ? [ownedSpawn('watch-tower', owner, 12, 15, { vision: 5 })] : []),
      ...(computer ? [
        ownedSpawn('villager', owner, 22, 19, { vision: 4 }),
        ownedSpawn('militia', rival, 27, 14, { vision: 4 }),
      ] : []),
    ],
  };
  const visibility = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const b = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const { units, buildings } = b.getEconomyState();
  const worker = units.find(v => v.x === 17)!.id;
  const local = units.find(v => v.x === 22)?.id;
  const tc = buildings.find(b => b.owner === owner && b.buildingType === 'town-center')!.id;
  const tower = buildings.find(b => b.buildingType === 'watch-tower')?.id;
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) b.step(100);
    return new Map(codecSlotValue(b.saveGame(), unitCommandsCodec));
  };
  const shelter = () => new Map(codecSlotValue(b.saveGame(), garrisonedUnitToBuildingCodec)).get(worker);
  return { b, worker, local, tc, tower, step, shelter };
}

describe('taking shelter on a raid', () => {
  it('calls nearby workers without sending a crew on a long march around a wall', () => {
    const { step, worker, local, b } = village(true, 'detour');
    const orders = step(2);
    expect(orders.get(local!)?.type).toBe('garrison');
    expect(orders.get(worker)?.type).not.toBe('garrison');
    step(90);
    expect(b.getEconomyState().units.find(u => u.id === worker)?.y).toBe(15);
  });

  it('calls the same crew on open ground', () => {
    const { step, worker } = village(true, 'open');
    expect(step(2).get(worker)?.type).toBe('garrison');
  });

  it('rings the bell for a closer tower on foot even though the Town Center is nearer on the map', () => {
    const { b, tc, tower, step, shelter } = village(false, 'tower');
    b.selectEntityById(tc);
    expect(b.issueAction('ring-town-bell')).toBe(true);
    step(75);
    expect(tower).toBeDefined();
    expect(shelter()).toBe(tower);
  });

  it('keeps a long direct order from a player even after a save', () => {
    const { b, tc, worker, step } = village(false, 'detour');
    b.selectUnitsByIds([worker]);
    expect(b.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
    const orders = step(16);
    expect(orders.get(worker)?.type).toBe('garrison');
    const savedGame = b.saveGame();
    const resumed = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (let i = 0; i < 420; i++) resumed.step(100);
    expect(new Map(codecSlotValue(resumed.saveGame(), garrisonedUnitToBuildingCodec)).get(worker)).toBe(tc);
  });

  it('takes the short way around a corner even for a direct garrison order', () => {
    const { b, tc, worker, step, shelter } = village(false, 'corner');
    b.selectUnitsByIds([worker]);
    expect(b.issueContextCommandAtEntity(tc, { garrison: true })).toBe(true);
    step(56);
    expect(shelter()).toBe(tc);
  });
});
