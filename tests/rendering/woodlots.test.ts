import { Box3, Color, Ray, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { woodlots } from '../../scripts/foundry/woodlots.mjs';
import { decodeArtwork, type PackedArtwork } from '../../src/rendering/foundry/decodeArtwork';

const keys = ['cutTrunk', 'lastTrunk', 'cutBirch', 'lastBirch'] as const;
type Lot = (typeof keys)[number];
const models: Record<Lot, PackedArtwork> = woodlots();

it('bakes four repeatable harvesting stages without an art catalog', () => {
  expect(Object.keys(models).sort()).toEqual([...keys].sort());
  expect(woodlots()).toEqual(models);
});

it.each(keys)('ships the %s recipe with the same pick slabs, faces and colors', key => {
  // Compare packed finishes too. The untextured decoder skips material ranges.
  expect(artwork[key]).toEqual(models[key]);
  const { geometry: shipped } = decodeArtwork(artwork[key]);
  const { geometry: recipe } = decodeArtwork(models[key]);
  try {
    expect(artwork[key].hull).toEqual(models[key].hull);
    expect(shipped.index!.array).toEqual(recipe.index!.array);
    for (const name of Object.keys(recipe.attributes)) {
      expect(shipped.attributes[name].array).toEqual(recipe.attributes[name].array);
    }
  } finally {
    shipped.dispose();
    recipe.dispose();
  }
});

// Weld coincident positions across pigment and finish boundaries. Each
// closed component is one physical piece, even if it touches another.
function pieces(model: PackedArtwork) {
  const { geometry } = decodeArtwork(model);
  try {
    const { position, color } = geometry.attributes;
    const indices = geometry.index!.array;
    const vertices = new Map<string, Vector3>();
    const swatches = new Color();
    const data = Array.from(indices, index => {
      const v = new Vector3().fromBufferAttribute(position, index);
      const key = v.toArray().join(',');
      if (!vertices.has(key)) vertices.set(key, v);
      return vertices.get(key)!;
    });
    const faces = Array.from({ length: indices.length / 3 }, (_, k) => {
      const i = k * 3;
      const triangle = new Triangle(data[i], data[i + 1], data[i + 2]);
      const rgb = swatches.fromBufferAttribute(color, indices[i]).getHex();
      const finish = Object.entries(model.finishes!).find(([, runs]) =>
        runs.some((start, j) => j % 2 === 0 && start <= i && i < runs[j + 1]),
      )?.[0];
      return { triangle, rgb, finish };
    });
    const neighbors = new Map<Vector3, typeof faces>();
    for (const f of faces) {
      for (const p of [f.triangle.a, f.triangle.b, f.triangle.c]) {
        if (!neighbors.has(p)) neighbors.set(p, []);
        neighbors.get(p)!.push(f);
      }
    }
    const result = [];
    const used = new Set<(typeof faces)[number]>();
    for (const first of faces) {
      if (used.has(first)) continue;
      const component = new Set([first]);
      const points = new Set<Vector3>();
      for (const f of component) {
        used.add(f);
        for (const p of [f.triangle.a, f.triangle.b, f.triangle.c]) {
          points.add(p);
          for (const other of neighbors.get(p)!) component.add(other);
        }
      }
      const box = new Box3().setFromPoints([...points]);
      result.push({ box, size: box.getSize(new Vector3()), faces: [...component], points: [...points] });
    }
    return result;
  } finally {
    geometry.dispose();
  }
}

it.each(keys)('%s keeps every visible face and pick slab grounded in the same lot', key => {
  const model = models[key];
  const parts = pieces(model);
  expect(model.origin).toEqual([-model.size[0] / 2, 0, -model.size[2] / 2]);
  expect(model.hull?.fire).toEqual([]);
  const slabs = model.hull!.slabs;
  expect(slabs.length).toBeGreaterThan(1);
  const points = parts.flatMap(p => p.points);
  expect(Math.max(...points.map(p => Math.hypot(p.x, p.z)))).toBeLessThanOrEqual(.45);
  expect(points.every(p => slabs.some(([x, y, z, w, h, d]) =>
    Math.abs(p.x - x) <= w / 2 + .00002 && Math.abs(p.y - y) <= h / 2 + .00002
      && Math.abs(p.z - z) <= d / 2 + .00002))).toBe(true);
  const faces = parts.flatMap(p => p.faces);
  expect(faces.length).toBeLessThan(440);
  expect(new Set(faces.map(f => f.finish))).toEqual(new Set(['bark', 'wood']));
  expect(Math.min(...faces.map(f => f.triangle.getArea()))).toBeGreaterThan(1e-7);
  const chips = parts.filter(p => p.size.y < .06);
  expect(chips.length).toBeGreaterThanOrEqual(3);
  expect(chips.every(p => p.box.min.y === 0)).toBe(true);
});

it.each(keys)('%s closes each solid, even along the bark and sapwood seam', key => {
  for (const { points, faces } of pieces(models[key])) {
    const ids = new Map(points.map((p, i) => [p, i]));
    const sides = new Set<number>();
    let volume = 0;
    for (const { triangle: { a, b, c } } of faces) {
      volume += a.dot(new Vector3().crossVectors(b, c)) / 6;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) sides.add(ids.get(u)! * points.length + ids.get(v)!);
    }
    // One traversal per direction on every edge. A missing back, a
    // duplicate face or a reversed cut exposes a seam after a change of yaw.
    expect(sides.size).toBe(faces.length * 3);
    for (const edge of sides) {
      const start = Math.floor(edge / points.length), end = edge % points.length;
      if (!sides.has(end * points.length + start)) throw Error('Open seam in ' + key);
    }
    expect(volume).toBeGreaterThan(0);
  }
});

it.each(keys)('%s has a centred, flared stump, irregular axe cuts and visible rings', key => {
  const stump = pieces(models[key]).find(p => p.size.y >= .31)!;
  expect(stump.size.y).toBeLessThanOrEqual(.4);
  expect(stump.box.min.y).toBe(0);
  const top = stump.points.filter(p => p.y > .18);
  const middle = new Box3().setFromPoints(top).getCenter(new Vector3());
  expect(Math.hypot(middle.x, middle.z)).toBeLessThan(.023);
  const radius = (p: Vector3) => Math.hypot(p.x, p.z);
  const reach = Math.max(...top.map(radius));
  expect(stump.points.filter(p => !p.y && radius(p) > 1.46 * reach).length).toBeGreaterThanOrEqual(3);
  const bark = stump.faces.filter(f => f.finish === 'bark' && f.triangle.getMidpoint(new Vector3()).y > .11);
  expect(bark.length).toBeGreaterThan(8);
  const pale = bark.filter(f => (f.rgb & 255) > 120).length;
  if (key.endsWith('Birch')) expect(pale).toBeGreaterThan(bark.length / 2);
  else expect(pale).toBe(0);
  const wood = stump.faces.filter(f => f.finish === 'wood');
  const cuts = wood.filter(f => Math.abs(f.triangle.getNormal(new Vector3()).y) < .75);
  expect(cuts.length).toBeGreaterThanOrEqual(4);
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0));
  for (const sign of [-1, 1]) {
    const rings = new Set<number>();
    for (let i = 0; i < 10; i++) {
      ray.origin.set(sign * (.002 + .01 * i), 1, .003);
      const face = wood.find(({ triangle: { a, b, c } }) => ray.intersectTriangle(a, b, c, true, new Vector3()));
      expect(face?.rgb).toBeDefined();
      rings.add(face!.rgb);
    }
    expect(rings.size).toBeGreaterThanOrEqual(3);
  }
});

it.each([['cutTrunk', 'lastTrunk'], ['cutBirch', 'lastBirch']] as const)(
  '%s loses whole logs at %s without shifting the stump or the wood left on the ground', (early, late) => {
    expect(models[early].origin).toEqual(models[late].origin);
    expect(models[early].size).toEqual(models[late].size);
    const logs = (id: Lot) => pieces(models[id]).filter(p => p.size.x > .3 && p.size.y < .16);
    const stack = logs(early);
    expect(stack.length).toBeGreaterThanOrEqual(3);
    expect(logs(late)).toHaveLength(1);
    expect(logs(late)[0].box.min.y).toBe(0);
    const upper = stack.find(p => p.box.min.y > 0)!;
    const point = new Vector3();
    const supports = stack.filter(p => p.box.min.y === 0 && upper.points.some(v =>
      p.faces.some(({ triangle }) => triangle.closestPointToPoint(v, point).distanceTo(v) < .001)));
    expect(supports.length).toBeGreaterThanOrEqual(2);
    const before = pieces(models[early]).map(p => p.faces);
    for (const part of pieces(models[late])) expect(before).toContainEqual(part.faces);
  },
);
