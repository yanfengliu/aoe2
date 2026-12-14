import { expect, it } from 'vitest';
import { type BatchedMesh, Box3, Matrix4, Ray, Scene, Vector3, type BufferGeometry } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { resourceFit } from '../../src/rendering/foundry/modelShape';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { projectVoxelPointToIso } from '../../src/rendering/voxel/aoeVoxelGeometry';

function bush(x: number, y: number): ProjectedEntityView {
  return {
    id: 1 + 60 * y + x, entityType: 'berry-bush', x, y, generation: 0, owner: null, kind: 'resource', layer: 'resource',
    size: .8, tint: 0xe12e29, footprintWidth: 1, footprintHeight: 1, visualVariant: 'default',
    isMemory: false, selected: false, currentHp: null, maxHp: null,
  };
}

const patch = Array.from({ length: 64 }, (_, i) => bush(i % 8, i >> 3));
const keys = new Set<ArtworkId>(patch.map(view => modelFor(view)!));

it('mixes tall, low and double bushes in small patches with stable poses through fog', () => {
  const pick = (x: number, y: number) => modelFor(bush(x, y))!;
  for (const view of patch) {
    const { x, y } = view;
    const id = pick(x, y);
    const selected = { ...view, isMemory: true, selected: true, id: 2200 };
    expect(modelFor(selected)).toBe(id);
    expect(resourceFit(id, selected)).toEqual(resourceFit(id, view));
    expect(new Set([id, pick(x + 1, y), pick(x, y + 1), pick(x + 1, y + 1)]).size).toBe(3);
  }
  const profiles = Array.from(keys, id => {
    const [w, h, d] = artwork[id].size;
    return h / Math.max(w, d);
  });
  expect(Math.min(...profiles)).toBeLessThan(.5);
  expect(Math.max(...profiles)).toBeGreaterThan(.64);
});

// A bright berry can be close to a leaf in screen space but float off it
// from another angle. Group the mesh by connected red faces and require
// each group to intersect the foliage in 3D.
type Face = [Vector3, Vector3, Vector3];

function touchesLeaves(triangle: Face, leaves: Face[]) {
  const ray = new Ray(), hit = new Vector3();
  return triangle.some((start, i) => {
    ray.origin.copy(start);
    const length = ray.direction.subVectors(triangle[(i + 1) % 3], start).lengthSq();
    ray.direction.normalize();
    return leaves.some(([a, b, c]) =>
      ray.intersectTriangle(a, b, c, false, hit) && start.distanceToSquared(hit) <= length);
  });
}

function checkContacts(geometry: BufferGeometry, expected = 15) {
  const { color, position } = geometry.attributes;
  const points = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));
  const index = geometry.index!;
  const green: Face[] = [];
  const fruit = new Map<Vector3, Set<Face>>();
  for (let i = 0; i < index.count; i += 3) {
    const v = index.getX(i);
    const tri: Face = [points[v], points[index.getX(i + 1)], points[index.getX(i + 2)]];
    if (color.getY(v) > color.getX(v)) green.push(tri);
    if (color.getX(v) < .24 || color.getX(v) < 3 * color.getY(v)) continue;
    const group = new Set([tri]);
    for (const p of tri) {
      const previous = fruit.get(p);
      if (previous) for (const face of previous) group.add(face);
    }
    for (const face of group) for (const p of face) fruit.set(p, group);
  }
  const pieces = [...new Set(fruit.values())];
  expect(pieces.length).toBe(expected);
  for (const faces of pieces) {
    const size = new Box3().setFromPoints([...faces].flat()).getSize(new Vector3());
    // The same units as the leaves and the cane tips. Keep a readable
    // bead of colour at strategy zoom, smaller than the leaf beside it.
    const diameter = Math.max(size.x, size.y, size.z);
    expect(diameter).toBeGreaterThan(.022);
    expect(diameter).toBeLessThan(.055);
  }
  expect(pieces.filter(faces => ![...faces].some(face => touchesLeaves(face, green))).length).toBe(0);
}

it('plants the canes on one broad rootstock at both scales', () => {
  for (const key of keys) {
    const bush = artwork[key];
    const bases: Set<string>[] = [];
    for (const detail of [undefined, 'close'] as const) {
      const { geometry } = decodeArtwork(bush, detail);
      try {
        const pos = geometry.attributes.position;
        const rim: Vector3[] = [];
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) < .008 * bush.size[1]) rim.push(new Vector3().fromBufferAttribute(pos, i));
        }
        const span = new Box3().setFromPoints(rim).getSize(new Vector3());
        expect(Math.min(span.x, span.z) / bush.size[1], key).toBeGreaterThan(.17);
        bases.push(new Set(rim.map(p => p.toArray().join('/'))));
      } finally { geometry.dispose(); }
    }
    expect(bases[0]).toEqual(bases[1]);
  }
});

it('seats the ripe berries directly on the leaves with no team color', () => {
  for (const key of keys) {
    const { geometry } = decodeArtwork(artwork[key]);
    try {
      checkContacts(geometry);
      expect(geometry.attributes.heraldry.array.every(v => !v), key).toBe(true);
      expect(geometry.index!.count / 3, key).toBeLessThan(950);
    } finally { geometry.dispose(); }
  }
});

it('thins ripe clusters evenly and preserves the original leaves, vertex colors and stem positions', () => {
  for (const key of keys) {
    const whole = decodeArtwork(artwork[key]).geometry;
    try {
      checkContacts(whole, 15);
      for (const n of [1, 2] as const) {
        const partial = decodeArtwork(artwork[key], artwork[key].berryCutoffs?.[n - 1]).geometry;
        try {
          checkContacts(partial, 5 * n);
          expect(partial.index!.count).toBeLessThan(whole.index!.count);
          expect(partial.index!.array).toEqual(whole.index!.array.slice(0, partial.index!.count));
          for (const name of ['position', 'color', 'ambient']) {
            const a = partial.attributes[name]!.array;
            expect(a).toEqual(whole.attributes[name]!.array.slice(0, a.length));
          }
          const isLeaf = (g: BufferGeometry, i: number) => g.attributes.color.getY(i) > g.attributes.color.getX(i);
          const green = (g: BufferGeometry) => Array.from(g.index!.array).filter(i => isLeaf(g, i));
          expect(green(partial)).toEqual(green(whole));
        } finally { partial.dispose(); }
      }
    } finally { whole.dispose(); }
  }
});


it('keeps whole bunches attached to folded leaves at every close-up harvest stage', () => {
  for (const key of keys) {
    const source = artwork[key];
    expect(source.close?.berryCutoffs, key).toHaveLength(2);
    const full = decodeArtwork(source, 'close').geometry;
    const position = full.getAttribute('position');
    const color = full.getAttribute('color');
    try {
      const seen = new Set<number>();
      const green = (i: number) => color.getY(i) > color.getX(i);
      const faces = full.index!.array;
      let small = 0;
      for (let i = 0; i < faces.length; i += 3) {
        const a = faces[i]!, b = faces[i+1]!, c = faces[i+2]!;
        if (!green(a) || !green(b) || !green(c)) continue;
        seen.add(a);
        const tip = new Vector3().fromBufferAttribute(position, a);
        const v = new Vector3().fromBufferAttribute(position, b);
        const w = new Vector3().fromBufferAttribute(position, c);
        if (tip.distanceTo(v) < .13 && tip.distanceTo(w) < .13) small++;
      }
      expect(small, key).toBeGreaterThan(1300);
      expect(seen.size, key).toBeGreaterThan(450);
      expect(faces.length / 3).toBeLessThan(6500);
      checkContacts(full);
      for (const [i, detail] of (['oneBerry', 'twoBerries'] as const).entries()) {
        const sparse = decodeArtwork(source, detail).geometry;
        try {
          expect(sparse.index!.count).toBe(source.close!.berryCutoffs![i]);
          expect(sparse.index!.array).toEqual(faces.slice(0,sparse.index!.count));
          expect(Array.from(faces.slice(sparse.index!.count)).some(green)).toBe(false);
          checkContacts(sparse, (i + 1) * 5);
        } finally { sparse.dispose(); }
      }
    } finally { full.dispose(); }
  }
});

it('rejects empty, incomplete and out-of-bounds index ranges', () => {
  const source = artwork[Array.from(keys)[0]!];
  for (const end of [-3, 0, 1, 5, 6.1, 999999, NaN]) {
    expect(() => decodeArtwork(source, end)).toThrow(RangeError);
  }
});

it('reuses the same slots through harvest, fog and rewind, without showing hidden supply', () => {
  const adapter = new AoeVoxelAdapter({ models: true });
  const scene = new Scene();
  const models = new WorldModels(scene);
  const mesh = scene.getObjectByName('Foundry scenery') as BatchedMesh;
  const memory = scene.getObjectByName('Foundry memory') as BatchedMesh;
  try {
    const sample = Array.from(keys, key => patch.find(v => modelFor(v) === key)!);
    const matrices = sample.map(() => new Matrix4());
    let tick = 0;
    for (const [density, fog] of [[undefined, false], [2, false], [1, false], [1, true], [2, false],
      [undefined, false]] as const) {
      const items = sample.map(v => ({ ...v, isMemory: fog, berriesPerBunch: density }));
      adapter.createSnapshot(items, 100 * tick);
      const frame = adapter.modelFrame()!;
      models.update(frame);
      const batch = fog ? memory : mesh;
      expect(models.stats().memory).toBe(fog ? items.length : 0);
      for (const [i, item] of frame.entities.entries()) {
        const drawn = batch.getGeometryRangeAt(batch.getGeometryIdAt(i))!;
        const key = modelFor(item.entity)!;
        const full = decodeArtwork(artwork[key]).geometry;
        try {
          const allowed = fog || !density ? full.index!.count : artwork[key].berryCutoffs?.[density - 1];
          expect(drawn.count, key).toBe(allowed);
        } finally { full.dispose(); }
        const pose = batch.getMatrixAt(i, new Matrix4());
        if (!tick) matrices[i]!.copy(pose);
        expect(pose.elements).toEqual(matrices[i]!.elements);
      }
      models.update(frame, false, 2.4);
      for (const [i, item] of frame.entities.entries()) {
        const view = item.entity;
        const key = modelFor(view)!;
        const drawn = batch.getGeometryRangeAt(batch.getGeometryIdAt(i))!;
        const detail = fog ? undefined : density === 1 ? 'oneBerry' : density === 2 ? 'twoBerries' : 'close';
        const expected = decodeArtwork(artwork[key], detail).geometry;
        try {
          expect(drawn.count).toBe(expected.index!.count);
          const { sy } = resourceFit(key, view);
          const point = projectVoxelPointToIso({ x: view.x+.5, z: view.y+.5, y: artwork[key].size[1]*sy*.46 });
          if (!fog) expect(models.surfaces.height(i,view,point.x,point.y)).toBeGreaterThan(0);
        } finally { expected.dispose(); }
        expect(batch.getMatrixAt(i, new Matrix4()).elements).toEqual(matrices[i]!.elements);
      }
      tick++;
    }
  } finally { models.dispose(); }
});

it('keeps the middle of every food patch clickable at different scales and rotations', () => {
  const adapter = new AoeVoxelAdapter({ models: true });
  const world = new WorldModels(new Scene());
  try {
    const sample = patch;
    adapter.createSnapshot(sample);
    const frame = adapter.modelFrame()!;
    world.update(frame);
    expect(world.stats().scenery).toBe(sample.length);
    const hits = new Set<ArtworkId>();
    for (const [i, item] of frame.entities.entries()) {
      const view = item.entity;
      const key = modelFor(view)!;
      const { sx, sy, sz } = resourceFit(key, view);
      const [w, h, d] = artwork[key].size;
      expect(Math.max(sx * w, sz * d), key).toBeLessThan(1.17);
      const point = projectVoxelPointToIso({ x: view.x + .5, z: view.y + .5, y: h * sy * .46 });
      expect(world.surfaces.height(i, view, point.x, point.y), key).toBeGreaterThan(0);
      hits.add(key);
    }
    expect(hits).toEqual(keys);
  } finally { world.dispose(); }
});
