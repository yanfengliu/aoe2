import { BufferAttribute, BufferGeometry, Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { prepareBuilding } from '../../src/rendering/foundry/buildingMesh';
import { markWeather } from '../../src/rendering/foundry/buildingWear';
import { collapseParts } from '../../src/rendering/foundry/collapseParts';
import type { ConstructionStage } from '../../src/rendering/foundry/constructionStage';

function verify(source: BufferGeometry) {
  const count = source.getAttribute('position').count;
  source.setAttribute('sourceId', new BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1));
  const parts = collapseParts(source);
  const triangles: string[] = [];
  const vertices = new Set<number>();
  for (const { geometry, center, size } of parts) {
    const original = geometry.getAttribute('sourceId');
    const path = geometry.index!.array;
    expect(new Set(path).size).toBe(original.count);
    for (const i of original.array) {
      if (vertices.has(i)) throw new Error('A connected island was torn across two pieces at vertex ' + i);
      vertices.add(i);
    }
    for (let i = 0; i < path.length; i += 3) {
      triangles.push([0, 1, 2].map(k => original.getX(path[i + k])).join(','));
    }
    for (const [key, input] of Object.entries(source.attributes)) {
      const attr = geometry.getAttribute(key);
      expect(attr.array.constructor).toBe(input.array.constructor);
      expect(attr.normalized).toBe(input.normalized);
      expect(attr.count).toBe(original.count);
      expect(attr.itemSize).toBe(input.itemSize);
      for (let i = 0; i < attr.array.length; i++) {
        const src = original.getX(Math.floor(i / attr.itemSize)) * attr.itemSize + i % attr.itemSize;
        if (attr.array[i] !== input.array[src]) throw new Error('Mismatch at ' + key + ' element ' + i);
      }
    }
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.getCenter(center.clone())).toEqual(center);
    expect(geometry.boundingBox!.getSize(size.clone())).toEqual(size);
    geometry.dispose();
  }
  const before: string[] = [];
  const indices = source.index!.array;
  for (let i = 0; i < indices.length; i += 3) before.push(indices.subarray(i, i + 3).join(','));
  expect(triangles.sort()).toEqual(before.sort());
  return parts;
}

describe('load-bearing pieces for a collapse', () => {
  it('shares one rest mesh across distinct rigid poses and retires unused instances', () => {
    const batch = new ModelBatch(null, 'test');
    try {
      const source = new BufferGeometry();
      source.setAttribute('position', new BufferAttribute(new Float32Array([
        -1, 0, -1, 1, 0, -1, 1, 2, 1,
      ]), 3));
      source.setIndex([0, 1, 2]);
      const put = batch.section(source);
      const available = batch.mesh.unusedVertexCount;
      const a = new Matrix4().makeTranslation(1, 0, 0);
      const b = new Matrix4().makeTranslation(3, 0, 0);
      batch.begin();
      put(a, 0xff0000);
      put(b, 0x00ff00);
      batch.end();
      expect(batch.mesh.getGeometryIdAt(0)).toBe(batch.mesh.getGeometryIdAt(1));
      expect(batch.triangles).toBe(2);
      expect(batch.mesh.getMatrixAt(1, new Matrix4())).toEqual(b);
      batch.begin();
      put(a, 0xff0000);
      batch.end();
      expect(batch.matrixWrites).toBe(0);
      expect(batch.triangles).toBe(1);
      expect(batch.mesh.getVisibleAt(1)).toBe(false);
      expect(batch.mesh.unusedVertexCount).toBe(available);
    } finally {
      batch.dispose();
    }
  });

  it('keeps one connected panel whole across axes and ignores unused high vertices', () => {
    const source = new BufferGeometry();
    source.setAttribute('position', new BufferAttribute(new Float32Array([
      -1, 0, -1, 1, 0, -1, 1, 2, 1, -1, 2, 1, 1, 90, 3,
    ]), 3));
    source.setIndex([0, 1, 2, 0, 2, 3]);
    const pieces = verify(source);
    expect(pieces).toHaveLength(1);
    expect(pieces[0].center.y).toBe(1);
  });

  const broken: ConstructionStage = { key: 'breach', course: 1, damage: 8 };
  const frame: ConstructionStage = { key: 'site', course: 0.588, damage: 5 };
  it.each([
    ['town', undefined], ['keep', broken], ['mill', undefined], ['barracks', frame],
  ] as const)('preserves every live triangle and packed attribute for %s', (key, stage) => {
    const { geometry } = prepareBuilding(key, stage);
    markWeather(geometry, true);
    const pieces = verify(geometry);
    expect(pieces.length).toBeGreaterThanOrEqual(4);
    expect(pieces.length).toBeLessThanOrEqual(9);
    expect(pieces.some(part => part.tier === 0)).toBe(true);
    geometry.dispose();
  });
});
