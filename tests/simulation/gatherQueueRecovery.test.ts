import { describe, expect, it } from 'vitest';

import { TIER_3_SLOTS } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import type { GathererComponent, ResourceComponent, UnitTransformComponent } from '../../src/game/simulation/types';
import { worldStateOf } from './saveBlobTestUtils';

// Fixed timeout on a walk east. Another home berry bush east still needs
// that first step. A neutral bush to the south may offer useful work now.
function stalledWalk(options: {
  wait?: number;
  gap?: number;
  explicit?: boolean;
  alternate?: { x: number; y: number };
} = {}) {
  const game = createSimulationBridge('enemy-defence-gather-fixture');
  const { world } = game;
  const { units, resources } = game.getEconomyState();
  const worker = units.find(u => u.unitType === 'villager')!.id;
  const [old, home] = resources.map(r => r.id);
  const tick = 1_000;
  const local = world.runMaintenance(() => {
    const bush = world.getComponent<ResourceComponent>(old!, 'resource')!;
    for (const [id, x] of [[old!, 38], [home!, 36]] as const) {
      world.setPosition(id, { x, y: 14 });
      world.setComponent(id, 'resource', { ...bush, baseOwner: 2 });
    }
    const alternative = world.createEntity();
    world.addComponent(alternative, 'resource', { ...bush, baseOwner: null });
    world.addComponent(alternative, 'position', options.alternate ?? { x: 24, y: 16 });
    const gatherer = world.getComponent<GathererComponent>(worker, 'gatherer')!;
    world.setComponent(worker, 'gatherer', {
      ...gatherer, task: 'to-resource', targetResourceId: old, desiredResource: 'food',
      gatherProgressTicks: 599, hasExplicitGatherOrder: options.explicit ?? false,
    });
    const transform = world.getComponent<UnitTransformComponent>(worker, 'unitTransform')!;
    world.setComponent(worker, 'unitTransform', {
      ...transform, trafficProgressCellX: 24, trafficProgressCellY: 13,
      trafficProgressTick: tick - (options.wait ?? 550), trafficAttemptTick: tick - (options.gap ?? 1),
      trafficDirectionX: 1, trafficDirectionY: 0, trafficIntentKey: `gather:resource:${old}`,
    });
    return alternative;
  });
  const saved = game.saveGame();
  const savedGame = { ...saved, worldSnapshot: { ...saved.worldSnapshot, tick } };
  const live = createSimulationBridge(undefined, { savedGame });
  live.step(100);
  const target = (w: typeof world) => w.getComponent<GathererComponent>(worker, 'gatherer')?.targetResourceId;
  return { live, savedGame, local, home, target, chosen: target(live.world) };
}

describe('automatic workers waiting through a gather timeout', () => {
  it('switches to closer work through a different opening and brings home a load', () => {
    const { live, chosen, local } = stalledWalk();
    expect(local).toBeTypeOf('number');
    expect(chosen).toBe(local);
    const before = live.getEconomyState().playerResources[2]!.food;
    for (let t = 0; t < 450; t++) live.step(100);
    expect(live.getEconomyState().playerResources[2]!.food).toBeGreaterThan(before);
  });

  it.each([
    { wait: 20 }, { gap: 5 }, { explicit: true },
    { alternate: { x: 28, y: 14 } }, // same first step
    { alternate: { x: 24, y: 23 } }, // longer haul
  ])('keeps the usual preference when the alternate is unsuitable or no queue is proven %o', options => {
    const { chosen, home } = stalledWalk(options);
    expect(chosen).toBe(home);
  });

  it('replays the new decision and keeps historical recordings on the old route', () => {
    const { savedGame, target, home, local } = stalledWalk();
    const current = createReplayWorldOnly(savedGame.worldSnapshot);
    current.step();
    expect(target(current)).toBe(local);
    delete worldStateOf(savedGame)[TIER_3_SLOTS.pendingHumanCommands];
    const legacy = createReplayWorldOnly(savedGame.worldSnapshot);
    legacy.step();
    expect(target(legacy)).toBe(home);
  });
});
