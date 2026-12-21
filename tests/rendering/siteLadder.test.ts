import { Scene } from 'three';
import { expect, it } from 'vitest';

import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { unit } from './helpers/voxelUnitAnimationFixtures';

it('shows the helper through the Barracks ladder only while it covers the torso', () => {
  // The displayed positions at tick 311 of the corner walk in shelterWalk.test.ts.
  // The ladder sits outside the stonework. Both rails and several rungs hide the helper.
  const workTarget = { id: 2171, generation: 0 };
  const site = unit({
    ...workTarget, kind: 'building', layer: 'building', entityType: 'barracks',
    x: 20, y: 15, footprintWidth: 3, footprintHeight: 3, architecture: 'western-european',
    currentHp: 800, maxHp: 1200, visualVariant: 'construction', buildProgress: .63,
  });
  const actor = unit({
    id: 2162, generation: 0, x: 19.37, y: 16.87, size: .45, selected: true,
    activeVerb: 'building', workTarget,
  });
  const adapter = new AoeVoxelAdapter({ models: true });
  const models = new WorldModels(new Scene());
  try {
    const cover = (building = site, worker = actor) => {
      adapter.createSnapshot([worker, building], 31100);
      models.update(adapter.modelFrame()!, false, 1.85);
      return models.stats().silhouettes;
    };
    expect(cover({ ...site, buildProgress: .12 })).toBe(0);
    expect(cover({ ...site, isMemory: true })).toBe(0);
    expect(cover(site, { ...actor, isMemory: true })).toBe(0);
    expect(cover(site, { ...actor, x: 19.1 })).toBe(0);
    expect(cover(site, { ...actor, x: 20.37, y: 17.87 })).toBe(0);
    expect(cover()).toBe(1);
    expect(cover(site, { ...actor, selected: false })).toBe(1);
    expect(cover({ ...site, visualVariant: 'complete', buildProgress: 1, currentHp: 1200 })).toBe(0);
  } finally { models.dispose(); }
  const classic = new AoeVoxelAdapter();
  classic.createSnapshot([actor, site], 31100);
  expect(classic.latestOccludedUnits()).toHaveLength(0);
});
