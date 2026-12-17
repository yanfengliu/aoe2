import { BatchedMesh, Color, Matrix4, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { BuildingType, ProjectedEntityView } from '../../src/game/simulation/types';
import { AUTHORITATIVE_BUILDING_FOOTPRINTS } from '../../src/game/content/buildingFootprints';
import { constructionEarnedHp } from '../../src/game/simulation/bridge/constructionHealth';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { buildingHull } from '../../src/rendering/foundry/buildingShape';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

function view(entityType: BuildingType, health: number, progress = 1): ProjectedEntityView {
  const { width, height } = AUTHORITATIVE_BUILDING_FOOTPRINTS[entityType];
  return {
    id: 1,
    generation: 0,
    kind: 'building',
    layer: 'building',
    x: 10,
    y: 15,
    entityType,
    owner: 1,
    architecture: 'western-european',
    footprintWidth: width,
    footprintHeight: height,
    tint: 0x1878d0,
    size: 1,
    currentHp: constructionEarnedHp(1000, progress, 1) * health,
    maxHp: 1000,
    selected: false,
    isMemory: false,
    visualVariant: progress < 1 ? 'construction' : health < 0.4 ? 'damaged' : 'complete',
    ...(progress < 1 ? { buildProgress: progress } : {}),
  };
}

function sceneReader() {
  const scene = new Scene(),
    models = new WorldModels(scene, 'isometric'),
    adapter = new AoeVoxelAdapter({ models: true });
  function read(e: ProjectedEntityView) {
    adapter.createSnapshot([e], 0);
    models.update({ ...adapter.modelFrame()!, sampleTimeMs: 1700 });
    const mesh = scene.getObjectByName(e.isMemory ? 'Foundry memory' : 'Foundry scenery') as BatchedMesh;
    const id = mesh.getGeometryIdAt(0),
      { indexStart, indexCount } = mesh.getGeometryRangeAt(id)!;
    const { position, finish } = mesh.geometry.attributes;
    const indices = mesh.geometry.index!;
    const matrix = new Matrix4(),
      point = new Vector3();
    mesh.getMatrixAt(0, matrix);
    let floor = Infinity;
    let ceiling = -Infinity;
    const original = new Set<string>(),
      rope = new Set<string>(),
      load = new Set<string>();
    const dye = new Color();
    for (let i = indexStart; i < indexStart + indexCount; i++) {
      const j = indices.getX(i);
      point.fromBufferAttribute(position, j).applyMatrix4(matrix);
      floor = Math.min(floor, point.y);
      ceiling = Math.max(ceiling, point.y);
      if (e.buildProgress !== undefined) {
        const tone = dye.fromBufferAttribute(mesh.geometry.getAttribute('color'), j).getHex();
        if (tone === 0xd9b776) rope.add(point.toArray().join(','));
        if (tone === 0xc7bca6 || tone === 0xa39b87) load.add(point.toArray().join(','));
      }
      if (point.y > 0.05 && finish?.getX(j) !== Finish.cloth) original.add(point.toArray().join(','));
    }
    // Global scenery statistics include smoke and flames. Count only the solid pieces on this lot.
    let pieces = 0;
    for (let i = 0; i < mesh.instanceCount; i++) if (mesh.getVisibleAt(i)) pieces++;
    return { id, original, floor, ceiling, pieces, rope, load, ...models.stats() };
  }
  return { read, models };
}
function shared(before: Set<string>, after: Set<string>) {
  let count = 0;
  for (const v of before) if (after.has(v)) count++;
  return count;
}
it('loses progressively more of the actual structure and restores the same undamaged geometry with repair', () => {
  const { read, models } = sceneReader();
  try {
    for (const type of [
      'house',
      'town-center',
      'castle',
      'monastery',
      'watch-tower',
      'stable',
      'mill',
      'barracks',
      'stone-wall',
      'palisade-wall',
      'dock',
      'stone-gate',
    ] as const) {
      const healthy = read(view(type, 1)),
        stages = new Set<number>();
      let remaining = healthy.original.size;
      for (const hp of [0.92, 0.68, 0.51, 0.32, 0.12]) {
        const cut = read(view(type, hp));
        stages.add(cut.id);
        const sharedPoints = shared(healthy.original, cut.original);
        expect(sharedPoints, type + ' ' + hp).toBeLessThan(remaining);
        expect(sharedPoints, type + ' ' + hp).toBeGreaterThan(4);
        remaining = sharedPoints;
        expect(cut.floor, type).toBeCloseTo(healthy.floor, 4);
        expect(cut.fires > 0, type).toBe(hp < 0.4);
      }
      expect(stages.size).toBe(5);
      expect(remaining).toBeLessThan(healthy.original.size * 0.7);
      expect(read(view(type, 0.4)).fires).toBe(0);
      expect(read(view(type, 0.399)).fires).toBeGreaterThan(0);
      const restored = read(view(type, 1));
      expect(restored.id).toEqual(healthy.id);
      expect(restored.original).toEqual(healthy.original);
    }
  } finally {
    models.dispose();
  }
});
it('casts fallback shadows from the surviving structure and restores them on repair', () => {
  const { read, models } = sceneReader();
  const shape = (e: ProjectedEntityView) => {
    const parts = buildingHull(e, 'lot', 0)!;
    const shadows = parts.filter((p) => p.surface === 'shadow');
    const solid = parts.filter((p) => p.surface !== 'shadow');
    const peak = Math.max(...solid.map((p) => p.centerY + p.height / 2));
    if (e.isMemory) expect(shadows).toHaveLength(0);
    else expect(shadows.length).toBeGreaterThan(0);
    return { shadows, peak };
  };
  try {
    for (const type of ['town-center', 'mill', 'castle', 'house', 'barracks', 'stone-wall'] as const) {
      const intact = shape(view(type, 1));
      for (const progress of [1, 0.74]) {
        const after = view(type, 0.05, progress);
        const broken = shape(after);
        expect(broken.shadows, type).not.toEqual(shape(view(type, 1, progress)).shadows);
        const drawn = read(after);
        expect(broken.peak, type).toBeCloseTo(drawn.ceiling - drawn.floor, 3);
      }
      expect(shape(view(type, 1))).toEqual(intact);
      expect(shape({ ...view(type, 0.05), isMemory: true })).toEqual(shape({ ...view(type, 1), isMemory: true }));
    }
  } finally {
    models.dispose();
  }
});

it('keeps raised stone attached to the working crane when the wall behind it is hit', () => {
  const { read, models } = sceneReader();
  try {
    for (const type of ['castle', 'town-center', 'wonder', 'monastery'] as const) {
      const healthy = read(view(type, 1, 0.79));
      expect(healthy.rope.size, type).toBeGreaterThan(32);
      // A two-cell plot fits the staging and ladder, with no room for the crane.
      if (type === 'monastery') expect(healthy.load.size, type).toBe(0);
      else expect(healthy.load.size, type).toBeGreaterThan(4);
      for (const condition of [0.82, 0.52, 0.13]) {
        const damaged = read(view(type, condition, 0.79));
        expect(damaged.load.size, type).toBe(healthy.load.size);
        expect(damaged.rope.size, type).toBe(healthy.rope.size);
        expect(damaged.rope, type).toEqual(healthy.rope);
        expect(damaged.load, type).toEqual(healthy.load);
      }
    }
  } finally {
    models.dispose();
  }
});
it('measures site damage against work earned without confusing an early roof with a burned one', () => {
  const { read, models } = sceneReader();
  try {
    for (const work of [0.18, 0.34, 0.56, 0.78, 0.94]) {
      const clean = read(view('house', 1, work)),
        undamaged = read(view('house', 0.9999999, work));
      expect(undamaged.id).toEqual(clean.id);
      const hit = read(view('house', 0.28, work));
      expect(hit.id).not.toEqual(clean.id);
      expect(hit.fires).toBe(0);
      const sharedPoints = shared(clean.original, hit.original);
      expect(sharedPoints).toBeGreaterThan(20);
      expect(sharedPoints).toBeLessThan(clean.original.size);
      expect(read(view('house', 1, work)).original).toEqual(clean.original);
    }
    const seen = read({ ...view('house', 1), isMemory: true });
    const hidden = read({ ...view('house', 0.14), isMemory: true });
    expect(hidden.original).toEqual(seen.original);
    expect(hidden.fires).toBe(0);
    expect(read(view('mill', 1)).pieces).toBe(2);
    expect(read(view('mill', 0.15)).pieces).toBe(1);
    expect(read(view('mill', 1)).pieces).toBe(2);
    expect(read(view('stable', 1)).actors).toBe(1);
    expect(read(view('stable', 0.15)).actors).toBe(0);
  } finally {
    models.dispose();
  }
});
