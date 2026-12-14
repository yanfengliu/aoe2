import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { TreeDetail } from '../../src/rendering/foundry/treeDetail';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';

function tree(x: number, y: number): ProjectedEntityView {
  return {
    id: 1 + 60 * y + x, entityType: 'tree', x, y, generation: 0, owner: null, kind: 'resource', layer: 'resource',
    size: .8, tint: 0x365f1a, footprintWidth: 1, footprintHeight: 1, visualVariant: 'default',
    isMemory: false, selected: false, currentHp: null, maxHp: null,
  };
}

const grove = Array.from({ length: 256 }, (_, i) => tree(i % 16, i >> 4));
const species = new Set<ArtworkId>(grove.map(view => modelFor(view)!));

describe('tree crowns at working and close zoom', () => {
  it.each([...species])('adds sprays to the same rooted %s without changing the original branches', (id) => {
    const data = artwork[id];
    expect(data.canopy, id).toBeDefined();
    const [outline, full] = data.canopy!;
    const coarse = decodeArtwork(data).geometry;
    const close = decodeArtwork(data, full).geometry;
    try {
      expect(coarse.index!.count).toBe(outline);
      expect(full).toBeGreaterThan(outline + 3 * 150);
      expect(full / 3).toBeLessThan(2200);
      expect(close.index!.count).toBe(full);
      expect(close.index!.array.slice(0, outline)).toEqual(coarse.index!.array);
      const { position, color, heraldry } = close.attributes;
      expect(heraldry.array.every(v => !v)).toBe(true);
      expect(position.array.every(Number.isFinite)).toBe(true);
      expect(new Set(color.array).size).toBeGreaterThan(30);
      // Tiny leaf tips may project beyond the base. The shape and size
      // people use to click the tree stay stable as they zoom.
      coarse.computeBoundingBox();
      close.computeBoundingBox();
      expect(coarse.boundingBox!.expandByScalar(data.size[1] * .075).containsBox(close.boundingBox!)).toBe(true);
      expect(close.boundingBox!.min.y).toBe(0);
      for (let i = 0; i < coarse.attributes.position.array.length; i++) {
        if (position.array[i] !== coarse.attributes.position.array[i]) throw new Error(id + ' moved at ' + i);
      }
    } finally {
      coarse.dispose();
      close.dispose();
    }
  });

  it('introduces leaf detail in stages without a new tick, extra draws or stale detail on zoom out', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    adapter.createSnapshot(grove);
    const frame = adapter.modelFrame()!;
    const scene = new Scene();
    const world = new WorldModels(scene);
    const draws = () => scene.children.filter(child => child.visible).length;
    const measure = (zoom: number) => {
      world.update(frame, false, zoom);
      const stats = world.stats();
      expect(stats.scenery).toBe(grove.length);
      return stats.triangles;
    };
    try {
      const initial = measure(1.2);
      const count = draws();
      const half = measure(1.72);
      const near = measure(2.4);
      expect(draws()).toBe(count);
      expect(half).toBeGreaterThan(initial);
      expect(near).toBeGreaterThan(half);
      expect(measure(1.72)).toBe(half);
      expect(measure(1.2)).toBe(initial);
      const far = measure(0.7);
      expect(far).toBeLessThan(initial);
      expect(measure(2.4)).toBe(near);
      expect(measure(0.7)).toBe(far);
    } finally { world.dispose(); }
  });

  it('never loses detail during small wheel steps through the working zoom', () => {
    const detail = new TreeDetail();
    const sprays = 1800;
    const phases = [1.2, 1.24, 1.26, 1.28, 1.46].map(zoom => {
      const changed = detail.update(zoom);
      return [changed, detail.select(4, 0, 4, .1, false, sprays), detail.select(4, 0, 4, .1, true, sprays)];
    });
    expect(phases).toEqual([
      [true, sprays, undefined],
      [false, sprays, undefined],
      [false, sprays, undefined],
      [false, sprays, undefined],
      [true, 'close', sprays],
    ]);
    for (const memory of [false, true]) {
      for (const seed of [0, .249, .25, .499, .5, .749, .75, .999]) {
        let previous = -1;
        for (let step = 60; step <= 250; ++step) {
          detail.update(step / 100);
          const shape = detail.select(4, 0, 4, seed, memory, sprays);
          const rank = shape === 'close' ? 2 : shape === sprays ? 1 : 0;
          if (rank < previous) throw Error('detail fell at zoom ' + step / 100);
          previous = rank;
        }
        expect(previous).toBe(memory ? 1 : 2);
      }
    }
  });

  it('upgrades the visible grove on zoom, pan and resize while a game is paused', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const models = new WorldModels(new Scene());
    const local = tree(4, 4), distant = tree(32, 4);
    adapter.createSnapshot([local, distant]);
    const frame = adapter.modelFrame()!;
    const measure = (x: number, z: number, zoom = 2.4, width = 800, height = 500) => {
      models.update(frame, true, { center: { x, y: 0, z }, width, height, zoom });
      return models.stats().triangles;
    };
    try {
      const low = measure(4, 4, 0.7);
      const ordinary = measure(4, 4, 1.2);
      const near = measure(4, 4);
      expect(ordinary).toBeGreaterThan(low);
      expect(near).toBeGreaterThan(ordinary);
      expect(measure(4, 32)).toBe(low);
      expect(measure(32, 4)).toBeGreaterThan(ordinary);
      expect(measure(18, 4, 2.4, 2400, 1600)).toBeGreaterThan(near);
      expect(measure(4, 4)).toBe(near);
      expect(measure(4, 4, 1.2)).toBe(ordinary);
      expect(measure(4, 4, 0.7)).toBe(low);
    } finally { models.dispose(); }
  });
});
