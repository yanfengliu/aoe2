import type { Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent, ResourceComponent } from '../../src/game/simulation/types';

// One visit, drop-off and recovery in the unmodified starting economy. The
// game runs at 10 Hz. At Fast (2x) even 30 Hz samples every single tick.
// The ore credit is one unit per 26 ticks, the nearest whole tick to the
// 0.38 gold/s base rate in §6.3. Travel time changes with the chosen seam.
function trace(hz: number, x = 5, returnAt?: number) {
  const game = createSimulationBridge('aoe2-prototype', { renderProjection: 'on-read' });
  const opening = game.getEconomyState();
  const miner = opening.units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  const ore = opening.resources.find(r => r.x === x && r.y === 12)!;
  expect(ore.resourceType).toBe('gold-mine');
  expect(game.selectEntityById(miner.id)).toBe(true);
  expect(game.issueContextCommandAtEntity(ore.id)).toBe(true);
  const events = [];
  const totals = new Set<number>();
  const world = game.world;
  let previous = 0;
  let last = '';
  for (let frame = 1; frame <= hz * 21 && world.tick < 412; frame++) {
    const elapsed = Math.round(frame * 2000 / hz);
    const { ticks } = game.step(elapsed - previous);
    previous = elapsed;
    if (!ticks) continue;
    const position = world.getComponent<Position>(miner.id, 'position')!;
    const job = world.getComponent<GathererComponent>(miner.id, 'gatherer')!;
    const amount = world.getComponent<ResourceComponent>(ore.id, 'resource')!.amount;
    // A HUD read rebuilds the visible map and does unnecessary graphics
    // work per sample. Check the authoritative stockpile beside the load.
    const balances = world.getState('aoe2.playerResources') as Array<[number, { gold: number }]>;
    const gold = balances.find(([id]) => id === 1)![1].gold;
    totals.add(job.carriedAmount + gold + amount);
    const state = {
      x: position.x, y: position.y, task: job.task,
      cargo: job.carriedAmount, gold, remaining: amount,
    };
    const key = JSON.stringify(state);
    if (key !== last) events.push({ tick: world.tick, ...state });
    last = key;
    if (world.tick === returnAt) {
      game.setPaused(true);
      expect(game.step(1000).ticks).toBe(0);
      expect(world.tick).toBe(returnAt);
      expect(game.issueDropOffResources()).toBe(true);
      game.setPaused(false);
    }
  }
  expect(world.tick).toBe(412);
  expect([...totals]).toEqual([900]);
  return events;
}

describe('one gold trip at the opening town', () => {
  it('pays only at the door and replays the same trajectory at three refresh rates', () => {
    const normal = trace(60);
    expect(trace(30)).toEqual(normal);
    expect(trace(120)).toEqual(normal);
    expect(normal.find(e => e.task === 'gathering')).toMatchObject({ x: 5, y: 11, tick: 83 });
    for (let cargo = 1; cargo <= 10; cargo++) {
      expect(normal.find(e => e.cargo === cargo)).toMatchObject({
        tick: 108 + (cargo - 1) * 26, remaining: 800 - cargo, gold: 100,
      });
    }
    expect(normal.find(e => e.gold > 100)).toEqual({
      x: 7, y: 11, tick: 373, cargo: 0, gold: 110, remaining: 790, task: 'to-resource',
    });
    expect(normal.at(-1)).toMatchObject({ tick: 405, task: 'gathering', cargo: 0 });
  });

  it('shows each change at the next sampled tick when only ten frames are available per second', () => {
    // Two simulation ticks per frame. An odd event is visible one tick late.
    const expected = trace(60).map(event => ({ ...event, tick: 2 * Math.ceil(event.tick / 2) }));
    expect(trace(10)).toEqual(expected);
  });

  it('shortens the walk to the adjacent seam while keeping the same extraction cadence', () => {
    const adjacent = trace(60, 6);
    expect(adjacent.find(e => e.task === 'gathering')?.tick).toBe(70);
    expect(adjacent.find(e => e.cargo === 1)?.tick).toBe(95);
    expect(adjacent.find(e => e.cargo === 10)?.tick).toBe(95 + 9 * 26);
    expect(adjacent.find(e => e.gold > 100)).toMatchObject({ tick: 348, gold: 110, remaining: 790 });
  });

  it('honours a paused early return and automatically resumes at the original seam', () => {
    const early = trace(60, 5, 215);
    expect(early.find(e => e.task === 'to-dropoff')).toMatchObject({ tick: 216, cargo: 5 });
    expect(early.find(e => e.gold > 100)).toMatchObject({ tick: 247, gold: 105, remaining: 795 });
    expect(early.find(e => e.tick > 247 && e.task === 'gathering')).toMatchObject({
      tick: 279, x: 5, y: 11, cargo: 0,
    });
    expect(early.at(-1)).toMatchObject({ tick: 408, cargo: 5, gold: 105, remaining: 790 });
  });
});
