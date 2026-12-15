import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { sharedKindSeed, SHARED_KIND_LAYOUT } from '../../src/game/simulation/fixtures/economyBasics/sharedGathering';
import type { GathererComponent } from '../../src/game/simulation/types';
import { stepBridgeUntil } from './createSimulationBridge.helpers';

it.each([
  ['tree', 'wood'],
  ['berry-bush', 'food'],
  ['stone-mine', 'stone'],
  ['gold-mine', 'gold'],
] as const)('shows a %s load from the last stroke until the delivery', (source, product) => {
  const seed = sharedKindSeed(source);
  const bridge = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const worker = bridge.getEconomyState().units.find(u => u.unitType === 'villager' && u.owner === 1)!;
  const task = (b = bridge) => b.world.getComponent<GathererComponent>(worker.id, 'gatherer')!;
  const view = (b = bridge) => b.getRenderState().entities.find(e => e.id === worker.id)!;
  const { x, y } = SHARED_KIND_LAYOUT.N;
  expect(bridge.selectEntityAtCell(worker.x, worker.y)).toBe(true);
  expect(bridge.issueContextCommand(x, y)).toBe(true);
  expect(stepBridgeUntil(bridge, () => task().carriedAmount > 0)).toBe(true);
  expect(view().activeVerb).toBeDefined();
  expect(view().haul).toBeUndefined();
  expect(stepBridgeUntil(bridge, () => task().task === 'to-dropoff')).toBe(true);
  expect(task().carriedResource).toBe(product);
  expect(view().haul).toBe(product);
  expect(view().activeVerb).toBeUndefined();
  expect(view().workTarget).toBeUndefined();

  const loaded = createSimulationBridge(seed, { savedGame: bridge.saveGame() });
  expect(view(loaded).haul).toBe(product);
  const before = loaded.getEconomyState().playerResources[1]![product];
  const carried = task(loaded).carriedAmount;
  expect(stepBridgeUntil(loaded, () => task(loaded).carriedAmount === 0)).toBe(true);
  expect(loaded.getEconomyState().playerResources[1]![product]).toBe(before + carried);
  expect(view(loaded).haul).toBeUndefined();
});

it('keeps private cargo out of shared vision, even for a visible ally', () => {
  const bridge = createSimulationBridge('aoe2-prototype', {
    playerCount: 3, teamsByOwner: new Map([[1, 1], [2, 1], [3, 2]]),
    renderProjection: 'on-read',
  });
  const haulers = () => bridge.getEconomyState().units.filter(u => u.unitType === 'villager' && u.owner === 2
    && bridge.world.getComponent<GathererComponent>(u.id, 'gatherer')?.task === 'to-dropoff');
  expect(stepBridgeUntil(bridge, () => haulers().length > 0)).toBe(true);
  const ally = bridge.getRenderState().entities.find(e => e.id === haulers()[0].id)!;
  expect(ally.owner).toBe(2);
  expect(ally.haul).toBeUndefined();
});
