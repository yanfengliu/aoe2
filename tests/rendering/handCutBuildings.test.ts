import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { regional, streets } from '../../src/game/content/buildingAppearance';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { buildingModels } from '../../src/rendering/foundry/modelSelection';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { finishTexture } from '../../src/rendering/foundry/finishTexture';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { createTreeFields } from '../../src/rendering/foundry/treeShade';

const buildings = new Set<ArtworkId>([
  ...Object.values(buildingModels),
  ...Object.values(regional).flatMap((group) => Object.values(group)),
  ...Object.values(streets).flat(),
]);
const texture = finishTexture();

function measure(key: ArtworkId, batch: ModelBatch, memory?: ModelBatch) {
  const { geometry: g } = decodeArtwork(artwork[key], undefined, key);
  try {
    const original = g.getAttribute('position'),
      role = g.getAttribute('finish'),
      heraldry = g.getAttribute('heraldry');
    function draw(target: ModelBatch) {
      target.begin();
      target.put(key, new Matrix4(), 0x2269d1);
      target.end();
      const mesh = target.mesh;
      const range = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!;
      expect(range.vertexCount, key).toBe(original.count);
      expect(range.indexCount, key).toBe(g.index!.count);
      const pos = mesh.geometry.getAttribute('position');
      return pos.array.subarray(3 * range.vertexStart, 3 * (range.vertexStart + range.vertexCount)) as Float32Array;
    }
    const actual = draw(batch);
    if (memory) {
      const ghost = draw(memory);
      expect(
        actual.every((v, i) => v === ghost[i]),
        key + ' silhouette',
      ).toBe(true);
    }
    const keys = new Map<string, number>();
    const first = new Vector3(),
      last = new Vector3();
    let moved = 0,
      max = 0,
      anchors = 0,
      torn = 0,
      dye = 0;
    const hits = new Map<number, number>();
    for (let i = 0; i < original.count; i++) {
      first.fromBufferAttribute(original, i);
      last.fromArray(actual, i * 3);
      const distance = first.distanceTo(last);
      max = Math.max(max, distance);
      // All copies at either side of a seam must stay welded, even when
      // surface, pigment and baked occlusion split their vertex indices.
      const id = first.toArray().join('/');
      const prev = keys.get(id);
      if (prev !== undefined) {
        if (last.x !== actual[prev * 3] || last.y !== actual[prev * 3 + 1] || last.z !== actual[prev * 3 + 2]) torn++;
      } else keys.set(id, i);
      if (first.y === 0 && distance > 0) anchors++;
      if (heraldry.getX(i) && distance > 0) dye++;
      if (distance > 0.003) {
        moved++;
        const material = role.getX(i);
        hits.set(material, (hits.get(material) ?? 0) + 1);
      }
    }
    // Keep the mortar under level treads and the roof lining below the tiles.
    // An open seam can appear even without an inverted or disconnected triangle.
    let lifted = 0,
      slipped = 0;
    const path = g.index!.array;
    // Every folded return in spire.mjs meets two shorter courses.
    // Changing their relative height can expose the sky between them.
    const color = g.getAttribute('color'),
      chip = new Color();
    let seams = 0,
      opened = 0;
    for (let i = 0; i < path.length; i += 3) {
      if (chip.fromBufferAttribute(color, path[i]).getHex() !== 0x2f2d2b) continue;
      seams++;
      if ([path[i], path[i + 1], path[i + 2]].some((x) => actual[3 * x + 1] !== original.getY(x))) opened++;
    }
    if (['chapel', 'wonder', 'town', 'keep', 'tower', 'mill'].includes(key)) expect(seams, key).toBeGreaterThan(90);
    expect(opened, key + ' open-backed seams').toBe(0);
    for (let slot = 0; slot < path.length; slot += 3) {
      const x = path[slot],
        y = path[slot + 1],
        z = path[slot + 2];
      if (
        role.getX(x) === Finish.stone &&
        original.getY(x) === original.getY(y) &&
        original.getY(x) === original.getY(z)
      ) {
        if ([x, y, z].some((i) => actual[3 * i + 1] !== original.getY(i))) lifted++;
      }
      if (
        role.getX(x) === Finish.roof &&
        (actual[3 * x] !== original.getX(x) || actual[3 * x + 2] !== original.getZ(x))
      )
        slipped++;
    }
    expect({ lifted, slipped }, key).toEqual({ lifted: 0, slipped: 0 });
    expect({ anchors, torn, dye }, key).toEqual({ anchors: 0, torn: 0, dye: 0 });
    expect(max, key).toBeLessThan(0.035);
    expect(inverted(g, actual), key + ' inverted faces').toBe(0);
    return { hits, moved, max };
  } finally {
    g.dispose();
  }
}

function inverted(g: BufferGeometry, points: Float32Array) {
  const raw = g.getAttribute('position').array;
  const path = g.index!.array;
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    before = new Vector3(),
    after = new Vector3();
  const normal = (data: ArrayLike<number>, i: number, out: Vector3) => {
    a.fromArray(data, 3 * path[i]);
    b.fromArray(data, 3 * path[i + 1]);
    c.fromArray(data, 3 * path[i + 2]);
    return out.crossVectors(b.sub(a), c.sub(a));
  };
  let flipped = 0;
  for (let i = 0; i < path.length; i += 3) {
    normal(raw, i, before);
    normal(points, i, after);
    if (before.lengthSq() > 1e-12 && before.dot(after) <= 0) flipped++;
  }
  return flipped;
}

it('breaks the straight tile and masonry courses in the actual town without opening seams', () => {
  const batch = new ModelBatch(null, 'outdoors', { texture, treeFields: createTreeFields() });
  const memory = new ModelBatch(null, 'memory', { surface: 'memory' });
  try {
    const town = measure('town', batch, memory),
      keep = measure('keep', batch, memory);
    expect(town.hits.get(Finish.roof) ?? 0).toBeGreaterThan(1500);
    expect(keep.hits.get(Finish.stone) ?? 0).toBeGreaterThan(2000);
    expect(town.max).toBeGreaterThan(0.015);
    expect(keep.max).toBeGreaterThan(0.012);
  } finally {
    batch.dispose();
    memory.dispose();
  }
});

it('varies each regional street and civic group and leaves crops, people, sails, rocks and trees alone', () => {
  const batch = new ModelBatch(null, 'outdoors', { texture, treeFields: createTreeFields() });
  const memory = new ModelBatch(null, 'memory', { surface: 'memory' });
  try {
    const result = new Map<ArtworkId, number>();
    for (const key of buildings) result.set(key, measure(key, batch, memory).moved);
    for (const houses of Object.values(streets))
      for (const home of houses) expect(result.get(home), home).toBeGreaterThan(32);
    for (const group of Object.values(regional))
      for (const id of Object.values(group)) expect(result.get(id), id).toBeGreaterThan(32);
    expect(result.get('farm')).toBe(0);
    for (const key of ['sails', 'limestone', 'oak', 'gold', 'ram', 'wolf', 'villager'] as const)
      expect(measure(key, batch).max, key).toBe(0);
  } finally {
    batch.dispose();
    memory.dispose();
    texture.dispose();
  }
});
