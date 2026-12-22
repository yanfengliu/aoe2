import { expect, it } from 'vitest';
import { Scene } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { resourceFit } from '../../src/rendering/foundry/modelShape';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { projectVoxelPointToIso } from '../../src/rendering/voxel/aoeVoxelGeometry';

function tree(x: number, y: number): ProjectedEntityView {
  return {
    id: 1 + 60 * y + x, entityType: 'tree', x, y, generation: 0, owner: null, kind: 'resource', layer: 'resource',
    size: .8, tint: 0x365f1a, footprintWidth: 1, footprintHeight: 1, visualVariant: 'default',
    isMemory: false, selected: false, currentHp: null, maxHp: null,
  };
}

const grove = Array.from({ length: 1024 }, (_, i) => tree(i % 32, i >> 5));
const forms = new Set<ArtworkId>(grove.map(view => modelFor(view)!));

it('mixes eight distinct tree profiles by cell, with no change under selection, memory or replacement', () => {
  for (const view of grove) {
    const key = modelFor(view)!;
    const memory = { ...view, id: view.id + 2000, generation: 1, selected: true, isMemory: true };
    expect(modelFor(memory)).toBe(key);
    expect(resourceFit(key, memory)).toEqual(resourceFit(key, view));
  }
  expect(new Set([...forms].map(key => artwork[key].points)).size).toBeGreaterThanOrEqual(8);
});

it('mixes young and full-grown conifers without leaving gaps in most of the wood', () => {
  const heights: number[] = [];
  for (const view of grove) {
    const key = modelFor(view)!;
    if (key === 'pine' || key === 'fir') heights.push(resourceFit(key, view).sy * artwork[key].size[1]);
  }
  expect(heights.filter(h => h < 1.5).length).toBeGreaterThan(heights.length / 10);
  expect(heights.filter(h => h > 1.8).length).toBeGreaterThan(heights.length / 2);
  expect(Math.min(...heights)).toBeGreaterThan(1.19);
  expect(Math.max(...heights)).toBeLessThan(2.31);
});

it('roots every trunk near its tile center and gives at least two canopies a marked lean', () => {
  let swept = 0;
  let spires = 0;
  const cost = new Map<ArtworkId, number>();
  for (const id of forms) {
    const model = artwork[id];
    const [width, height, depth] = model.size;
    const { geometry } = decodeArtwork(model);
    try {
      const { position, heraldry } = geometry.attributes;
      const center = (include: (y: number) => boolean) => {
        let x = 0, z = 0, count = 0;
        for (let i = 0; i < position.count; i++) {
          if (!include(position.getY(i) / height)) continue;
          x += position.getX(i);
          z += position.getZ(i);
          count++;
        }
        expect(count, id).toBeGreaterThan(0);
        return [x / count / height, z / count / height];
      };
      const [x, z] = center(y => y < .015);
      const [u, v] = center(y => y > .88);
      expect(Math.hypot(x, z), id).toBeLessThan(.07);
      if (Math.hypot(u - x, v - z) > .1) swept++;
      if (Math.max(width, depth) < height / 2) spires++;
      expect(heraldry.array.every(value => !value), id).toBe(true);
      cost.set(id, geometry.index!.count / 3);
    } finally { geometry.dispose(); }
  }
  expect(swept).toBeGreaterThanOrEqual(2);
  expect(spires).toBeGreaterThanOrEqual(2);
  const triangles = grove.reduce((sum, view) => sum + cost.get(modelFor(view)!)!, 0);
  expect(triangles / grove.length).toBeLessThan(635);
});

it.each([0.7, 1.2, 2.4])('keeps the branches selectable at zoom %d without crowding the neighboring cell center', zoom => {
  const adapter = new AoeVoxelAdapter({ models: true });
  const world = new WorldModels(new Scene());
  try {
    const sample = grove;
    adapter.createSnapshot(sample);
    const frame = adapter.modelFrame()!;
    world.update(frame, false, zoom);
    expect(world.stats().scenery).toBe(sample.length);
    const hits = new Set<ArtworkId>();
    for (const [i, item] of frame.entities.entries()) {
      const view = item.entity;
      const key = modelFor(view)!;
      const { sx, sy, sz } = resourceFit(key, view);
      const [w, h, d] = artwork[key].size;
      expect(Math.max(sx * w, sz * d), key).toBeLessThan(1.57);
      const point = projectVoxelPointToIso({ x: view.x + .5, z: view.y + .5, y: h * sy * .72 });
      expect(world.surfaces.height(i, view, point.x, point.y), key).toBeGreaterThan(0);
      hits.add(key);
    }
    expect(hits).toEqual(forms);
  } finally { world.dispose(); }
});
