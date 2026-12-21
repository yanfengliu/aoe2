import { expect, it } from 'vitest';

import { createDisplayedPositionSmoother, MAX_COALESCED_TICKS } from '../../src/rendering/displayedPositionSmoother';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { unit } from './helpers/voxelUnitAnimationFixtures';

const workers = [unit({ id: 2165, x: 7.25, y: 14.25 }), unit({ id: 2166, x: 7.5, y: 14.25 })];

it.each([
  ['striking', 'sheep', 43],
  ['butchering', 'sheep', 62],
  ['chopping', 'tree', 64],
  ['mining', 'stone-mine', 86],
  ['foraging', 'berry-bush', 90],
] as const)('arrives at the %s pose when a seek crosses the entire approach', (activeVerb, entityType, tick) => {
  const target = unit({
    entityType, id: 2170, generation: 1, kind: 'resource', layer: 'resource',
    x: 5, y: 16.5, wildlifeAlive: entityType === 'sheep' ? activeVerb === 'striking' : undefined,
  });
  const work = { activeVerb, strikeTick: activeVerb === 'striking' ? 47 : undefined, workTarget: { id: target.id, generation: 1 } };
  const working = [
    { ...workers[0]!, x: 6.25, y: 16.25, ...work },
    { ...workers[1]!, x: 5.5, y: 15.25, ...work },
    target,
  ];
  const smoother = createDisplayedPositionSmoother();
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.createSnapshot(smoother.apply([...workers, target], 1, 0), 100);
  const paused = smoother.apply(working, tick, 0);
  const fresh = createDisplayedPositionSmoother().apply(working, tick, 0);
  expect(paused).toEqual(fresh);
  // The animation also remembers walking. At the same point in the same
  // job it should turn the hands and the tool just as a fresh load does.
  function poses(draw: AoeVoxelAdapter, views: typeof paused) {
    draw.createSnapshot(views, tick * 100);
    return workers.map(w => draw.modelFrame()!.entities.find(e => e.entity.id === w.id)!.animationState!);
  }
  const expected = poses(new AoeVoxelAdapter({ models: true }), fresh);
  for (const pose of expected) {
    expect(pose.workWeight).toBe(1);
    expect(pose.locomotionWeight).toBe(0);
  }
  expect(poses(adapter, paused)).toEqual(expected);
  expect(poses(adapter, paused)).toEqual(expected);
  expect(smoother.apply(working, tick, 0)).toEqual(fresh);
  expect(smoother.apply(working, tick + 1, .5)).toEqual(fresh);
});

it('keeps the last walking step smooth through a normal frame and a builder still walking on a long seek', () => {
  const target = unit({ id: 32, generation: 1, kind: 'resource', layer: 'resource', entityType: 'tree', x: 4, y: 6 });
  for (const [elapsed, activeVerb] of [[MAX_COALESCED_TICKS, 'chopping'], [40, 'building']] as const) {
    const smoother = createDisplayedPositionSmoother();
    const start = unit({ x: 2.75, y: 6 });
    smoother.apply([start, target], 1, 0);
    const at = { ...start, x: 3, activeVerb, workTarget: { id: target.id, generation: 1 } };
    const [moving] = smoother.apply([at, target], 1 + elapsed, 0);
    expect(moving!.x).toBeGreaterThan(start.x);
    expect(moving!.x).toBeLessThan(at.x);
  }
});
