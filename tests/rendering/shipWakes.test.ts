import { type BatchedMesh, Matrix4, type InstancedBufferGeometry, type Mesh, Scene } from 'three';
import { describe, expect, it } from 'vitest';

import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelHull, resourceFit } from '../../src/rendering/foundry/modelShape';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { ISO_TILE_HEIGHT, ISO_TILE_WIDTH } from '../../src/rendering/isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../../src/rendering/voxel/aoeVoxelGeometry';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';

const water = (x: number, y: number): ProjectedEntityView => ({
  id: y * 5 + x, generation: 0, kind: 'tile', layer: 'terrain', entityType: 'water',
  owner: null, x, y, elevation: 0, tint: 0x39788a, size: 1, footprintWidth: 1, footprintHeight: 1,
  visualVariant: 'default', selected: false, currentHp: null, maxHp: null, isMemory: false,
});

const ship = (id: number, x = 2, y = 2): ProjectedEntityView => ({
  ...water(x, y), id, kind: 'unit', layer: 'unit', entityType: 'trade-cog',
  owner: 1, visualVariant: 'complete', currentHp: 40, maxHp: 40,
});

const all = Array.from({ length: 25 }, (_, i) => i);
const sea = all.map(i => water(i % 5, Math.floor(i / 5)));

function harbor() {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  function show(
    vessels: ProjectedEntityView[], tick: number, visibleCells = all, tiles: ProjectedEntityView[] = sea, exploredCells = all,
  ) {
    adapter.createSnapshot([...tiles, ...vessels], tick * 100, {
      frame: {
        tick, playerId: 1, seed: 'harbor', mapWidth: 5, mapHeight: 5,
        visibleCells, exploredCells, recentUnitDeaths: [], projectiles: [],
      },
      placementPreview: null, selectionPreviewEntityIds: [],
    });
    models.update(adapter.modelFrame());
    return scene.getObjectByName('Foundry wakes') as Mesh<InstancedBufferGeometry>;
  }
  return { scene, models, adapter, show };
}

// Each bit represents one cell of the 5x5 neighbourhood in world order.
// Two exact integers fit comfortably in floating point vertex attributes.
function mask(mesh: Mesh<InstancedBufferGeometry>, i = 0) {
  const attr = mesh.geometry.getAttribute('water');
  return attr.getX(i) + 65536 * attr.getY(i);
}

describe('wakes on visible water', () => {
  it('draws a ripple in sight, with no solid projected fish shadow or movement in memory', () => {
    const { show, models } = harbor();
    const fish: ProjectedEntityView = {
      ...water(2, 2), id: 99, layer: 'resource', kind: 'resource', entityType: 'fish',
    };
    const hull = modelHull(fish, 'shoal', 0)!;
    expect(hull.length).toBeGreaterThan(0);
    expect(hull.some(part => part.surface === 'shadow')).toBe(false);
    const surface = show([fish], 0);
    expect(surface.visible).toBe(true);
    expect(surface.geometry.instanceCount).toBe(1);
    expect(mask(surface)).toBe(2 ** 25 - 1);
    const a = surface.geometry.getAttribute('anchor');
    const initial = a.getW(0);
    const first = surface.geometry.getAttribute('portRow');
    const next = surface.geometry.getAttribute('starboardRow');
    const tails = () => [
      [first.getX(0), first.getY(0)], [first.getZ(0), first.getW(0)], [next.getX(0), next.getY(0)],
    ];
    const before = tails();
    for (const [x, z] of before) {
      expect(Math.abs(x)).toBeLessThan(.42);
      expect(z).toBeLessThan(-.06);
      expect(z).toBeGreaterThan(-.48);
    }
    expect(new Set(before.map(([x]) => x)).size).toBe(3);
    show([fish], 3);
    for (let i = 0; i < before.length; i++) expect(tails()[i]).not.toEqual(before[i]);
    expect(a.getW(0)).not.toBe(initial);
    show([fish], 0);
    expect(tails()).toEqual(before);
    expect(a.getW(0)).toBe(initial);
    expect(show([{ ...fish, isMemory: true }], 4).visible).toBe(false);
    expect(show([fish], 5, [7]).visible).toBe(false);
    models.dispose();
  });

  it('keeps the same tail, fins and snout at a distance with less than half the geometry', () => {
    const a = decodeArtwork(artwork.fish).geometry;
    const b = decodeArtwork(artwork.fish, 'field').geometry;
    try {
      a.computeBoundingBox();
      b.computeBoundingBox();
      expect(a.index!.count / 3).toBeLessThan(2200);
      expect(b.index!.count).toBeLessThan(.5 * a.index!.count);
      for (const end of ['min', 'max'] as const)
        expect(a.boundingBox![end].distanceTo(b.boundingBox![end])).toBeLessThan(.012);
    } finally {
      a.dispose();
      b.dispose();
    }
  });

  it('keeps three swimming bodies on the water, selectable, independently moving and shadow-free', () => {
    const { scene, show, adapter, models } = harbor();
    const fish: ProjectedEntityView = {
      ...water(2, 2), id: 99, layer: 'resource', kind: 'resource', entityType: 'fish',
    };
    function sample(tick: number) {
      show([fish], tick);
      const surface = scene.getObjectByName('Foundry shoal') as BatchedMesh;
      expect(surface?.visible).toBe(true);
      expect(surface.castShadow).toBe(false);
      expect(surface.instanceCount).toBe(3);
      const index = adapter.modelFrame()!.entities.findIndex(item => item.entity.id === fish.id);
      return [0, 1, 2].map(i => {
        const m = surface.getMatrixAt(i, new Matrix4());
        const x = m.elements[12], z = m.elements[14], y = m.elements[13];
        expect(Math.hypot(x - 2.5, z - 2.5)).toBeLessThan(.35);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(.04);
        const u = (x - z) * ISO_TILE_WIDTH / 2;
        const v = (x + z) * ISO_TILE_HEIGHT / 2;
        const hit = models.surfaces.height(index, fish, u, v - (y + .03) * rise);
        expect(hit).toBeGreaterThan(0);
        return m.elements;
      });
    }
    try {
      const pose = sample(0);
      const next = sample(9);
      const bearings = pose.map((m, i) =>
        Math.atan2(m[8], m[10]) - Math.atan2(next[i][8], next[i][10]));
      expect(new Set(bearings.map(r => r.toFixed(3))).size).toBe(3);
      for (let t = 1; t < 61; t++) sample(t);
      expect(sample(0)).toEqual(pose);
      show([{ ...fish, isMemory: true }], 4);
      expect(scene.getObjectByName('Foundry shoal')!.visible).toBe(false);
      expect(models.stats().memory).toBe(3);
    } finally {
      models.dispose();
    }
  });

  it('keeps the lead fish over the selection point while the school turns', () => {
    const { models, adapter, show } = harbor();
    const tiles = all.map(id => ({
      ...water(id % 5, Math.floor(id / 5)), id: id + 100, layer: 'resource', kind: 'resource', entityType: 'fish',
    } as ProjectedEntityView));
    try {
      for (const time of [0, 11, 27, 40, 55, 206]) {
        show(tiles, time);
        for (const [index, item] of adapter.modelFrame()!.entities.entries()) {
          const fish = item.entity;
          if (fish.entityType !== 'fish') continue;
          const u = (fish.x - fish.y) * ISO_TILE_WIDTH / 2;
          const v = (fish.x + fish.y + 1) * ISO_TILE_HEIGHT / 2;
          const height = artwork.fish.size[1] * resourceFit('fish', fish).sy;
          expect(models.surfaces.height(index, fish, u, v)).toBeGreaterThan(0);
          expect(models.surfaces.height(index, fish, u, v - height * .46 * rise)).toBeGreaterThan(0);
        }
      }
    } finally {
      models.dispose();
    }
  });

  it('clips each ship to water in current sight', () => {
    const { models, show } = harbor();
    const boat = ship(72);
    const tiles = sea.slice();
    tiles[7] = { ...water(2, 1), entityType: 'grass' };
    const seen = [0, 7, 11, 12, 15, 16, 24];
    const wake = show([boat], 0, seen, tiles);
    expect(wake?.visible).toBe(true);
    expect(mask(wake)).toBe(1 + 2 ** 11 + 2 ** 12 + 2 ** 15 + 2 ** 16 + 2 ** 24);
    seen.splice(0, seen.length, 12);
    expect(mask(show([boat], 1, seen, tiles))).toBe(2 ** 12);
    expect(show([boat], 2, [], tiles).visible).toBe(false);
    expect(mask(show([boat], 3))).toBe(2 ** 25 - 1);
    // The northwest corner cannot wrap into the preceding row.
    expect(mask(show([ship(72, 0, 0)], 4))).toBe(28 * (2 ** 10 + 2 ** 15 + 2 ** 20));
    expect(show([{ ...boat, isMemory: true }], 5).visible).toBe(false);
    expect(show([], 6).visible).toBe(false);
    models.dispose();
  });

  it('dims foam by unexplored water, retaining the last lit tile in explored fog', () => {
    const { models, show } = harbor();
    const boat = ship(103);
    const fadeMask = (tick: number, explored: number[]) => {
      const layer = show([boat], tick, [12], sea, explored);
      expect(mask(layer)).toBe(2 ** 12);
      const fog = layer.geometry.getAttribute('shroud');
      expect(fog).toBeDefined();
      return [fog.getX(0), fog.getY(0), fog.getZ(0), fog.getW(0)];
    };
    const noFade = [0, 0, 0, 0];
    expect(fadeMask(0, all)).toEqual(noFade);
    // A single unknown tile immediately east. It belongs to row 3,
    // column 4 in the 7x7 neighbourhood centred on this hull.
    expect(fadeMask(1, all.filter(i => i !== 13))).toEqual([0, 2 ** 11, 0, 0]);
    expect(fadeMask(2, all)).toEqual(noFade);
    models.dispose();
  });

  it.each(['x', 'z', 'both'])('indexes a near-integer %s anchor in the same precision as the vertex shader', axis => {
    const { show, models } = harbor();
    const x = axis === 'z' ? 1 : 1.5 - 1e-8;
    const z = axis === 'x' ? 1 : 1.5 - 1e-8;
    const column = axis === 'z' ? 1 : 2;
    const row = axis === 'x' ? 1 : 2;
    const at = column + 5 * row;
    const layer = show([ship(72, x, z)], 0, [at], sea, all.filter(i => i !== at + 1));
    expect(layer.visible).toBe(true);
    expect(mask(layer)).toBe(2 ** 12);
    expect(layer.geometry.getAttribute('shroud').getY(0)).toBe(2 ** 11);
    models.dispose();
  });

  it('follows motion, holds still at a paused tick, clears on rewind and releases the batch', () => {
    const { scene, models, adapter, show } = harbor();
    show([ship(72, 1)], 0);
    const boat = ship(72, 1.14);
    const layer = show([boat], 1);
    expect(layer?.visible).toBe(true);
    const attrs = () => layer.geometry.attributes;
    const speed = () => attrs().water.getZ(0);
    expect(speed()).toBeGreaterThan(0);
    const moving = speed();
    const phase = attrs().anchor.getW(0);
    // After one tick the model is still turning toward the new course.
    // Match the actual hull, including the renderer's damped turn.
    const body = models.inspectMatrix(adapter.modelFrame()!.entities[0].identity, 'model-body')!;
    const heading = Math.atan2(body[8]!, body[10]!);
    expect(heading).toBeGreaterThan(0);
    expect(heading).toBeLessThan(Math.PI / 2);
    expect(attrs().anchor.getZ(0)).toBeCloseTo(heading, 5);
    show([boat], 1);
    expect(speed()).toBe(moving);
    expect(attrs().anchor.getW(0)).toBe(phase);
    for (let i = 2; i <= 22; i++) show([boat], i);
    expect(speed()).toBeLessThan(.01);
    expect(attrs().anchor.getW(0)).not.toBe(phase);
    show([ship(72, 1)], 0);
    expect(speed()).toBe(0);
    show(Array.from({ length: 137 }, (_, i) => ship(100 + i)), 1);
    expect(scene.children.filter(c => c.name === layer.name)).toHaveLength(1);
    expect(layer.geometry.instanceCount).toBe(137);
    expect(mask(layer, 0)).toBe(2 ** 25 - 1);
    expect(mask(layer, 136)).toBe(2 ** 25 - 1);
    models.update(null);
    expect(layer.visible).toBe(false);
    models.dispose();
    expect(scene.getObjectByName('Foundry wakes')).toBeUndefined();
  });
});

describe('reflections on visible water', () => {
  it('takes only live coastal models, clears stale images and disables the pass on software', () => {
    const { models, adapter, show, scene } = harbor();
    const dock: ProjectedEntityView = {
      ...ship(51, 0, 0), layer: 'building', kind: 'building', entityType: 'dock',
      footprintWidth: 2, footprintHeight: 2,
    };
    const trap: ProjectedEntityView = { ...dock, id: 52, x: 3, y: 3, entityType: 'fish-trap' };
    const galley: ProjectedEntityView = { ...ship(53), entityType: 'galley' };
    const tree: ProjectedEntityView = {
      ...water(4, 1), id: 54, entityType: 'tree', kind: 'resource', layer: 'resource',
    };
    try {
      show([dock, trap, galley, tree], 1);
      const frame = adapter.modelFrame()!;
      expect(models.stats().reflected).toBe(0);
      models.update(frame, true);
      expect(models.stats().reflected).toBe(6); // hull, both banks, two piers and a tree
      expect(models.stats().reflectionTriangles).toBeGreaterThan(1_000);
      expect(scene.getObjectByName('Foundry reflections')).toBeUndefined();
      models.update({ ...frame, visibleTerrain: [] }, true);
      expect(models.stats().reflected).toBe(0);
      models.update({ ...frame, entities: frame.entities.map(item =>
        ({ ...item, entity: { ...item.entity, isMemory: true } })) }, true);
      expect(models.stats().reflected).toBe(0);
      models.update({ ...frame, entities: [], preview: {
        active: true, isValid: true, cellX: 1, cellY: 1, width: 2, height: 2, buildingType: 'dock',
      } }, true);
      expect(models.stats().reflected).toBe(0);
      models.update(frame, true);
      expect(models.stats().reflected).toBe(6);
      models.update(null);
      expect(models.stats().reflectionTriangles).toBe(0);
    } finally { models.dispose(); }
  });
});
