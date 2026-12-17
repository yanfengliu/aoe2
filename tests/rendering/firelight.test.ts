import { BatchedMesh, Matrix4, Scene, Vector4 } from 'three';
import { expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';

const house: ProjectedEntityView = {
  id: 27,
  generation: 0,
  layer: 'building',
  kind: 'building',
  entityType: 'house',
  owner: 1,
  x: 11,
  y: 14,
  tint: 0x658ac4,
  footprintWidth: 2,
  footprintHeight: 2,
  size: 1,
  currentHp: 90,
  maxHp: 900,
  visualVariant: 'damaged',
  isMemory: false,
  selected: false,
};

it('lets light pass through the moving tongues without occluding each other or writing depth', () => {
  const scene = new Scene(),
    adapter = new AoeVoxelAdapter({ models: true }),
    models = new WorldModels(scene);
  try {
    adapter.createSnapshot([house], 0);
    models.update(adapter.modelFrame());
    const fire = scene.getObjectByName('Foundry flames') as BatchedMesh;
    expect(fire.visible).toBe(true);
    expect(fire.material).toMatchObject({ transparent: true, depthWrite: false, depthTest: true });
    // The hearth bed is low and each connected flame has its own phase,
    // root and tapered tip. A single translated object cannot pass.
    const flow = fire.geometry.getAttribute('flow');
    const { vertexStart, vertexCount } = fire.getGeometryRangeAt(fire.getGeometryIdAt(0))!;
    const lobes = new Map<number, number[]>();
    let bed = 0;
    for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
      const t = flow.getZ(i),
        phase = flow.getW(i);
      if (t < 0) {
        bed++;
        continue;
      }
      const row = lobes.get(phase) ?? [];
      row.push(t);
      lobes.set(phase, row);
    }
    expect(bed).toBeGreaterThan(0);
    expect(lobes.size).toBeGreaterThanOrEqual(5);
    for (const heights of lobes.values()) {
      expect(Math.min(...heights)).toBeCloseTo(0);
      expect(Math.max(...heights)).toBeCloseTo(1);
      expect(heights.some((v) => v > 0.3 && v < 0.7)).toBe(true);
    }
  } finally {
    models.dispose();
  }
});

it('seeks back to the same fire with distinct timing at each source and no flame in fog', () => {
  const scene = new Scene(),
    adapter = new AoeVoxelAdapter({ models: true }),
    models = new WorldModels(scene);
  const fire = scene.getObjectByName('Foundry flames') as BatchedMesh;
  const sample = (at: number, view = house) => {
    adapter.createSnapshot([view], at);
    models.update({ ...adapter.modelFrame()!, sampleTimeMs: at });
    return Array.from({ length: models.stats().fires }, (_, index) => {
      const matrix = new Matrix4(),
        shade = new Vector4();
      fire.getMatrixAt(index, matrix);
      fire.getColorAt(index, shade);
      return { phase: shade.w, at: matrix.elements.slice(12, 15) };
    });
  };
  try {
    const first = sample(3100),
      next = sample(3400);
    expect(first.length).toBe(2);
    expect(first[0].phase).not.toBe(first[1].phase);
    for (const [i, f] of first.entries()) {
      expect(next[i].phase).not.toBe(f.phase);
      expect(next[i].at).toEqual(f.at);
    }
    expect(sample(3100)).toEqual(first);
    expect(sample(3100, { ...house, isMemory: true })).toEqual([]);
    expect(fire.visible).toBe(false);
  } finally {
    models.dispose();
  }
});

it('limits reflected firelight to the damaged area and extinguishes it on repair', () => {
  const scene = new Scene(),
    adapter = new AoeVoxelAdapter({ models: true }),
    models = new WorldModels(scene);
  const heat = (v: ProjectedEntityView) => {
    adapter.createSnapshot([v], 700);
    models.update(adapter.modelFrame());
    const body = scene.getObjectByName('Foundry scenery') as BatchedMesh;
    const { vertexStart, vertexCount } = body.getGeometryRangeAt(body.getGeometryIdAt(0))!;
    const marks = body.geometry.getAttribute('weather');
    let lit = 0,
      brightest = 0;
    for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
      const glow = Math.floor(marks.getW(i) / 4);
      if (glow > 0) lit++;
      brightest = Math.max(brightest, glow);
    }
    return { lit, brightest, total: vertexCount };
  };
  try {
    const burning = heat(house);
    expect(burning.lit).toBeGreaterThan(12);
    expect(burning.lit).toBeLessThan(burning.total * 0.5);
    expect(burning.brightest).toBeGreaterThan(40);
    expect(heat({ ...house, visualVariant: 'complete', currentHp: 360 }).lit).toBe(0);
    expect(heat({ ...house, visualVariant: 'complete', currentHp: 900 }).lit).toBe(0);
    expect(heat(house)).toEqual(burning);
  } finally {
    models.dispose();
  }
});
