import { BatchedMesh, Matrix4, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { BuildingType, ProjectedEntityView } from '../../src/game/simulation/types';
import { AUTHORITATIVE_BUILDING_FOOTPRINTS } from '../../src/game/content/buildingFootprints';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { constructionStage, siteModel } from '../../src/rendering/foundry/constructionStage';
import { builtSurface, dressBuilding } from '../../src/rendering/foundry/dressedBuilding';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { raiseSite } from '../../src/rendering/foundry/raiseSite';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

function view(
  type: BuildingType,
  work = 1,
  architecture: ProjectedEntityView['architecture'] = 'western-european',
): ProjectedEntityView {
  const { width, height } = AUTHORITATIVE_BUILDING_FOOTPRINTS[type];
  return {
    id: 1,
    kind: 'building',
    layer: 'building',
    x: 10,
    y: 15,
    entityType: type,
    owner: 1,
    architecture,
    footprintWidth: width,
    footprintHeight: height,
    generation: 0,
    tint: 0x1878d0,
    size: 1,
    currentHp: 100 + 900 * work,
    maxHp: 1000,
    selected: false,
    isMemory: false,
    visualVariant: work < 1 ? 'construction' : 'complete',
    ...(work < 1 ? { buildProgress: work } : {}),
  };
}

function yard(fixed = false) {
  const scene = new Scene(),
    models = new WorldModels(scene, fixed ? 'isometric' : undefined),
    adapter = new AoeVoxelAdapter({ models: true });
  const mesh = scene.getObjectByName('Foundry scenery') as BatchedMesh;
  function inspect(e: ProjectedEntityView) {
    adapter.createSnapshot([e], 0);
    models.update({ ...adapter.modelFrame()!, sampleTimeMs: 1700 });
    const id = mesh.getGeometryIdAt(0);
    const { indexStart, indexCount, vertexCount } = mesh.getGeometryRangeAt(id)!;
    const { position, finish, heraldry } = mesh.geometry.attributes;
    const indices = mesh.geometry.index!;
    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    let top = -Infinity,
      ground = Infinity,
      beam = 0,
      roof = 0,
      team = 0,
      slack = 0;
    const points = new Set<number>(),
      v = new Vector3(),
      visited = new Set<number>();
    const x = e.x + e.footprintWidth / 2,
      z = e.y + e.footprintHeight / 2;
    for (let i = indexStart; i < indexStart + indexCount; i++) {
      const j = indices.getX(i);
      if (visited.has(j)) continue;
      visited.add(j);
      v.fromBufferAttribute(position, j).applyMatrix4(matrix);
      top = Math.max(top, v.y);
      ground = Math.min(ground, v.y);
      slack = Math.max(slack, Math.abs(v.x - x) - e.footprintWidth / 2, Math.abs(v.z - z) - e.footprintHeight / 2);
      if (finish.getX(j) === Finish.wood) beam++;
      if (finish.getX(j) === Finish.roof) roof++;
      if (heraldry.getX(j) > 0) team++;
      points.add((Math.round(v.x * 1024) * 65536 + Math.round(v.z * 1024)) * 65536 + Math.round(v.y * 1024));
    }
    let broadCap = 0,
      ties = 0;
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3();
    const key = siteModel(e),
      stage = constructionStage(e);
    const course = key && stage ? Math.fround(artwork[key].size[1] * stage.course) : Infinity;
    let interiorFrame = 0;
    const yardPoints = new Set<number>();
    for (const j of visited) {
      v.fromBufferAttribute(position, j).applyMatrix4(matrix);
      const bare =
        e.entityType === 'house'
          ? v.x - x > 0.455 && v.z - z > 0.664 && v.y < 0.308
          : v.z - z > 0.44 && Math.abs(v.x - x) < 1.14 && v.y > 0.17;
      if (bare)
        yardPoints.add((Math.round(v.x * 1024) * 65536 + Math.round(v.z * 1024)) * 65536 + Math.round(v.y * 1024));
      if (
        Math.abs(v.x - x) < 0.32 &&
        Math.abs(v.z - z) < 0.42 &&
        position.getY(j) > course + 0.12 &&
        finish.getX(j) === Finish.wood
      )
        interiorFrame++;
    }
    if (e.buildProgress === 0.45)
      for (let i = indexStart; i < indexStart + indexCount; i += 3) {
        const u = indices.getX(i),
          v = indices.getX(i + 1),
          w = indices.getX(i + 2);
        a.fromBufferAttribute(position, u).applyMatrix4(matrix);
        b.fromBufferAttribute(position, v).applyMatrix4(matrix);
        c.fromBufferAttribute(position, w).applyMatrix4(matrix);
        const y = position.getY(u);
        if (y !== position.getY(v) || y !== position.getY(w)) continue;
        const run = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
        if (y > course && y < course + 0.16 && finish.getX(u) === Finish.wood && run > 0.29) ties++;
        if (y === course) broadCap = Math.max(broadCap, Math.abs(b.sub(a).cross(c.sub(a)).y) * 0.5);
      }
    return {
      interiorFrame,
      yardPoints,
      broadCap,
      ties,
      id,
      top,
      ground,
      points,
      beam,
      roof,
      team,
      slack,
      vertexCount,
      indexCount,
      ...models.stats(),
    };
  }
  return { inspect, models };
}

function shared(a: Set<number>, b: Set<number>) {
  let n = 0;
  for (const point of a) if (b.has(point)) n++;
  return n;
}

it('raises each building on its own footprint, retaining real, registered surfaces from the foundation up', () => {
  const { inspect, models } = yard(true);
  try {
    for (const type of [
      'house',
      'mill',
      'barracks',
      'stable',
      'castle',
      'town-center',
      'watch-tower',
      'dock',
      'monastery',
      'stone-wall',
      'palisade-wall',
      'stone-gate',
    ] as const) {
      const final = inspect(view(type));
      const stages = new Set<number>();
      let prior = 0;
      for (const progress of [0.14, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.96]) {
        const site = inspect(view(type, progress));
        stages.add(site.id);
        expect(site.ground, type).toBeCloseTo(final.ground, 3);
        expect(site.slack, type).toBeLessThan(0.006);
        expect(site.fires, type).toBe(0);
        expect(site.actors, type).toBe(0);
        expect(site.scenery, type).toBe(1);
        expect(site.team, type).toBeGreaterThan(0);
        const matched = shared(site.points, final.points);
        expect(matched, type + ' ' + progress).toBeGreaterThan(6);
        expect(matched, type + ' ' + progress).toBeGreaterThanOrEqual(prior);
        prior = matched;
        if (progress < 0.35) expect(site.top, type).toBeLessThan(final.top * 0.8);
        if (progress > 0.9) expect(matched, type).toBeGreaterThan(final.points.size * 0.59);
      }
      expect(stages.size, type).toBeGreaterThanOrEqual(7);
    }
  } finally {
    models.dispose();
  }
});

it('matches the intended regional roof and shares geometry across the same stage while builders wait', () => {
  const { inspect, models } = yard();
  try {
    const keys = new Set<number>();
    for (const style of ['western-european', 'east-asian'] as const) {
      const lot = view('town-center', 0.956, style);
      const site = inspect(lot),
        same = inspect({ ...lot, buildProgress: 0.96 });
      expect(same.id).toBe(site.id);
      keys.add(site.id);
      const completed = inspect(view('town-center', 1, style));
      expect(shared(site.points, completed.points)).toBeGreaterThan(completed.points.size * 0.62);
      expect(site.roof).toBeGreaterThan(60);
    }
    expect(keys.size).toBe(2);
  } finally {
    models.dispose();
  }
});

it('leaves recessed rooms, visible cross timbers and open tower shafts at a mid-build course', () => {
  const { inspect, models } = yard();
  try {
    for (const type of ['house', 'town-center', 'castle', 'watch-tower', 'mill', 'monastery'] as const) {
      const site = inspect(view(type, 0.45));
      // Exposed walls end in narrow coping stones. A single enormous
      // flat triangle here means the room is still filled to the brim.
      expect(site.broadCap, type).toBeLessThan(0.139);
      expect(site.ties, type).toBeGreaterThanOrEqual(4);
    }
  } finally {
    models.dispose();
  }
});

it('seats the frame of a pitched roof before closing the ridge', () => {
  const { inspect, models } = yard(true);
  try {
    const open = inspect(view('house', 0.74));
    expect(open.interiorFrame).toBeGreaterThanOrEqual(12);
    expect(open.roof).toBeGreaterThan(25);
    expect(inspect(view('house', 0.24)).interiorFrame).toBe(0);
  } finally {
    models.dispose();
  }
});

it('keeps the platform of a low fishing site below its completed height', () => {
  const { inspect, models } = yard();
  try {
    const h = inspect(view('fish-trap')).top;
    for (const progress of [0.12, 0.45, 0.74, 0.92])
      expect(inspect(view('fish-trap', progress)).top).toBeLessThanOrEqual(h);
  } finally {
    models.dispose();
  }
});

it('moves finished garden and practice equipment in after the site has been cleared', () => {
  const { inspect, models } = yard();
  try {
    for (const type of ['house', 'archery-range'] as const) {
      const built = inspect(view(type));
      expect(built.yardPoints.size).toBeGreaterThan(60);
      for (const pct of [0.25, 0.58, 0.96]) {
        const busy = inspect(view(type, pct));
        expect(shared(busy.yardPoints, built.yardPoints), type).toBeLessThan(12);
      }
    }
  } finally {
    models.dispose();
  }
});

it('keeps the unfinished surfaces of every advertised building finite with valid, solid faces', () => {
  let empty = 0,
    invalid = 0,
    flats = 0;
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const list = (Object.keys(artwork) as ArtworkId[]).filter(builtSurface);
  expect(list.length).toBeGreaterThan(60);
  for (const key of list) {
    for (let phase = 1; phase < 10; phase++) {
      const course = constructionStage(view('house', (phase + 0.21) / 10))!.course;
      const g = decodeArtwork(artwork[key], undefined, key).geometry;
      dressBuilding(key, g);
      raiseSite(g, key, course);
      const p = g.attributes.position,
        d = g.index!.array;
      if (!d.length || d.length % 3 !== 0 || p.count > 65535) empty++;
      for (let i = 0; i < d.length; i += 3) {
        a.fromBufferAttribute(p, d[i]);
        b.fromBufferAttribute(p, d[i + 1]);
        c.fromBufferAttribute(p, d[i + 2]);
        const area = b.sub(a).cross(c.sub(a)).lengthSq();
        if (!Number.isFinite(area)) invalid++;
        if (!area) flats++;
      }
      g.dispose();
    }
  }
  expect({ empty, invalid, flats }).toEqual({ empty: 0, invalid: 0, flats: 0 });
}, 30000);

it('retains the mounted cloth beneath the trim and backs exposed tiles with timber', () => {
  for (const key of ['gable', 'keep', 'town'] as const) {
    const g = decodeArtwork(artwork[key], undefined, key).geometry;
    dressBuilding(key, g);
    // The Town Center has a gap between the lower rakes and its bell roof.
    const course = constructionStage(view('house', key === 'town' ? 0.64 : 0.74))!.course,
      level = artwork[key].size[1] * course;
    const { position: p, heraldry: dye, finish } = g.attributes;
    const point = (v: typeof p, i: number) => [v.getX(i), v.getY(i), v.getZ(i)].join('/');
    const cloth = new Set<string>(),
      shingles = new Set<string>();
    const path = g.index!.array;
    for (let i = 0; i < path.length; i += 3) {
      const ids = [path[i], path[i + 1], path[i + 2]];
      if (ids.some((j) => p.getY(j) >= level)) continue;
      for (const j of ids) {
        if (dye.getX(j) > 0) cloth.add(point(p, j));
        if (finish.getX(j) === Finish.roof && p.getY(j) > level - 0.078) shingles.add(point(p, j));
      }
    }
    expect(cloth.size).toBeGreaterThan(6);
    expect(shingles.size).toBeGreaterThan(9);
    raiseSite(g, key, course);
    const a = g.attributes;
    for (let j = 0; j < a.position.count; j++) {
      if (a.heraldry.getX(j) > 0) cloth.delete(point(a.position, j));
      if (a.finish.getX(j) === Finish.wood) shingles.delete(point(a.position, j));
    }
    g.dispose();
    expect([key, cloth.size, shingles.size]).toEqual([key, 0, 0]);
  }
});
