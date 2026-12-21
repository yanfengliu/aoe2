import { describe, expect, it } from 'vitest';

import { garrisonedUnitToBuildingCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import type { GathererComponent } from '../../src/game/simulation/types';
import { codecSlotValue } from './saveBlobTestUtils';

const town = { x: 20, y: 14 };

function village(computer: boolean, layout: 'detour' | 'tower' | 'corner' | 'open', job?: 'help' | 'repair') {
  const seed = 'shelter-walk';
  const home = job === 'help' ? { x: 7, y: 8 } : town;
  const owner = computer ? 2 : 1;
  const rival = 3 - owner;
  const far = { x: 48, y: 28 };
  const fence = layout === 'open' ? [] : layout === 'corner'
    ? [...Array.from({ length: 6 }, (_, i) => [18, 11 + i]), [19, 16]]
    : Array.from({ length: 23 }, (_, i) => [18, 4 + i]);
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: computer ? far : home, disableAi: true,
        ...(job && { startingResources: { wood: 300, stone: 200, gold: 100, food: 100 } }) },
      { owner: 2, townCenter: computer ? town : far, difficulty: 'standard', disableAi: !computer,
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
    ],
    spawns: [
      ownedSpawn('town-center', rival, far.x, far.y, { vision: 4 }),
      ownedSpawn('town-center', owner, home.x, home.y, { vision: 10, ...(job === 'repair' && { startHp: 1000 }) }),
      ownedSpawn('villager', owner, 17, 15, { vision: 4 }),
      job === 'help'
        ? ownedSpawn('villager', owner, 23, 15, { vision: 7 })
        : gaiaSpawn('tree', 16, 15, { amount: 100 }),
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

  it('sends the selected worker to the closer tower on foot even when the Town Center looks nearer', () => {
    const { b, worker, tower, step, shelter } = village(false, 'tower');
    b.selectUnitsByIds([worker]);
    expect(b.issueSeekShelter()).toBe(true);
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


describe('working around the same corner', () => {
  it('carries a partial load to the short side of the chosen Town Center', () => {
    const { b, worker, tc, step } = village(false, 'corner');
    const wood = b.getHudState().playerResources.wood;
    b.selectUnitsByIds([worker]);
    expect(b.issueContextCommand(16, 15)).toBe(true);
    for (let t = 0; t < 200 && !b.world.getComponent<GathererComponent>(worker, 'gatherer')?.carriedAmount; t++) b.step(100);
    expect(b.world.getComponent<GathererComponent>(worker, 'gatherer')?.carriedAmount).toBe(1);
    expect(b.issueContextCommandAtEntity(tc)).toBe(true);
    step(56);
    expect(b.getHudState().playerResources.wood).toBe(wood + 1);
  });

  it('walks four steps to repair the near side of a damaged Town Center', () => {
    const { b, worker, tc, step } = village(false, 'corner', 'repair');
    b.selectUnitsByIds([worker]);
    const hp = b.getEntityHealth(tc)!.currentHp;
    expect(b.issueContextCommandAtEntity(tc)).toBe(true);
    step(56);
    expect(b.getEntityHealth(tc)!.currentHp).toBeGreaterThan(hp);
  });

  it('takes the short route when another builder needs help, even after a reload', () => {
    const { b, worker, step } = village(false, 'corner', 'help');
    const other = b.getEconomyState().units.find(u => u.x === 23)!.id;
    b.selectUnitsByIds([other]);
    expect(b.beginBuildingPlacement('barracks')).toBe(true);
    expect(b.confirmBuildingPlacement(20, 15)).toBe(true);
    b.selectUnitsByIds([worker]);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(15, 15)).toBe(true);
    step(1);
    const house = () => b.getEconomyState().buildings.find(v => v.buildingType === 'house');
    for (let t = 0; t < 300 && !house()?.isComplete; t++) b.step(100);
    expect(house()?.isComplete).toBe(true);
    step(12);
    const savedGame = b.saveGame();
    const resumed = createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' });
    for (let t = 12; t < 56; t++) resumed.step(100);
    const site = resumed.getEconomyState().buildings.find(v => v.buildingType === 'barracks')!;
    expect(site.isComplete).toBe(false);
    expect(resumed.getRenderState().entities.find(e => e.id === worker)?.workTarget?.id).toBe(site.id);
    expect(resumed.getEconomyState().units.find(u => u.id === worker)).toMatchObject({ x: 19, y: 17 });
    // A helper earns more than the original builder's twelve ticks of work.
    for (let i = 0; i < 12; i++) resumed.step(100);
    const later = resumed.getEconomyState().buildings.find(v => v.id === site.id)!;
    expect(later.buildProgressTicks - site.buildProgressTicks).toBeGreaterThan(12);
  });
});
