// A Coastal endgame sent all sixty workers after one exhausted food supply
// beside the other town. Count assignments every tick, including deliveries.
import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent } from '../../src/game/simulation/types';

type Bridge = ReturnType<typeof createSimulationBridge>;
const only = 'enemy-defence-gather-only-fixture';

function crew(seed = only, size = 12) {
  const bridge = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const { world } = bridge;
  const [source] = world.query('gatherer');
  const workers = [source];
  const danger = bridge.getEconomyState().resources.find((r) => r.x === 16 && r.y === 9)!.id;
  world.runMaintenance(() => {
    for (let i = 1; i < size; ++i) {
      const id = world.createEntity();
      workers.push(id);
      for (const part of ['unit', 'renderable', 'gatherer', 'visionSource']) {
        world.addComponent(id, part, structuredClone(world.getComponent(source, part)!));
      }
      const x = 21 + (i % 8),
        y = 14 + Math.floor(i / 8);
      world.setPosition(id, { x, y });
      world.addComponent(id, 'unitTransform', {
        fineX: x * 4 + 2,
        fineY: y * 4 + 2,
        occupancySlotX: 0.5,
        occupancySlotY: 0.5,
      });
    }
  });
  return { bridge, workers, danger };
}
const job = (b: Bridge, id: number) => b.world.getComponent<GathererComponent>(id, 'gatherer')!;

describe('computer gathering when only exposed work remains', () => {
  it('keeps one last resort across the whole economy, even if two resources and a large idle crew appear on the same tick', () => {
    const { bridge, workers, danger } = crew(only, 60);
    const { world } = bridge;
    world.runMaintenance(() => {
      const other = world.createEntity();
      world.addComponent(other, 'resource', {
        resourceType: 'tree',
        amount: 100,
        maxAmount: 100,
        owner: null,
        baseOwner: null,
      });
      world.setPosition(other, { x: 15, y: 12 });
    });
    expect(bridge.step(100).ticks).toBe(1);
    const working = workers.filter((id) => job(bridge, id).targetResourceId !== null);
    expect(working).toHaveLength(1);
    expect(job(bridge, working[0]).targetResourceId).toBe(danger);
    for (let t = 0; t < 45; t++) {
      bridge.step(100);
      expect(workers.filter((id) => job(bridge, id).targetResourceId !== null)).toEqual(working);
    }
  });
  it('counts a returning worker through save and reload and releases the trip when it ends', () => {
    const { bridge, workers, danger } = crew();
    const courier = workers.at(-1)!;
    bridge.world.runMaintenance(() => {
      const carrying = structuredClone(job(bridge, courier));
      Object.assign(carrying, {
        task: 'to-dropoff',
        targetResourceId: danger,
        carriedResource: 'food',
        carriedAmount: 10,
      });
      bridge.world.setComponent(courier, 'gatherer', carrying);
    });
    const restored = createSimulationBridge(only, { savedGame: bridge.saveGame(), renderProjection: 'on-read' });
    for (const b of [bridge, restored]) {
      b.step(100);
      expect(workers.filter((id) => job(b, id).targetResourceId === danger)).toEqual([courier]);
      expect(job(b, courier).task).toBe('to-dropoff');
      const stock = b.getEconomyState().playerResources[2]!.food;
      for (let t = 0; t < 140 && b.getEconomyState().playerResources[2]!.food === stock; t++) {
        b.step(100);
        expect(workers.filter((id) => job(b, id).targetResourceId === danger).length).toBeLessThanOrEqual(1);
      }
      expect(b.getEconomyState().playerResources[2]!.food).toBeGreaterThan(stock);
      expect(workers.filter((id) => job(b, id).targetResourceId === danger)).toHaveLength(1);
    }
    expect(restored.saveGame().worldSnapshot).toEqual(bridge.saveGame().worldSnapshot);
  });
  it('does not use another player’s work or a fishing boat to decide whether the computer can take a trip', () => {
    const { bridge, workers, danger } = crew();
    const { world } = bridge;
    const [human, boat] = workers.splice(0, 2);
    world.runMaintenance(() => {
      for (const [id, owner, unitType] of [
        [human, 1, 'villager'],
        [boat, 2, 'fishing-ship'],
      ] as const) {
        world.setComponent(id, 'unit', { owner, unitType, resourceOccupation: null });
        world.setComponent(id, 'gatherer', {
          ...job(bridge, id),
          hasExplicitGatherOrder: true,
          task: 'to-dropoff',
          targetResourceId: danger,
          carriedAmount: 10,
          carriedResource: 'food',
        });
      }
    });
    bridge.step(100);
    expect(workers.filter((id) => job(bridge, id).targetResourceId === danger)).toHaveLength(1);
    expect(job(bridge, human).hasExplicitGatherOrder).toBe(true);
  });

  it('replaces a lost trip without retaining a stale claim from the previous tick', () => {
    const { bridge, workers, danger } = crew();
    bridge.step(100);
    const [first] = workers.filter((id) => job(bridge, id).targetResourceId === danger);
    const w = bridge.world;
    w.runMaintenance(() => w.destroyEntity(first));
    bridge.step(100);
    const remaining = workers.filter((id) => id !== first && job(bridge, id).targetResourceId === danger);
    expect(remaining).toHaveLength(1);
  });
  it('takes safe work of a different kind for the whole crew without using an exposed trip', () => {
    const { bridge, workers } = crew('enemy-defence-gather-fallback-fixture');
    const tree = bridge.getEconomyState().resources.find((r) => r.resourceType === 'tree')!.id;
    bridge.step(100);
    expect(workers.map((id) => job(bridge, id).targetResourceId)).toEqual(workers.map(() => tree));
  });
});
