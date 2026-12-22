import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';

import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

describe.each(['gold', 'goldLode', 'goldVein'] as const)('%s at the working face', id => {
  it('has no open undersides, pinholes or collapsed facets in either shipping mesh', () => {
    for (const level of [undefined, 'close'] as const) {
      const { geometry } = decodeArtwork(artwork[id], level, id);
      try {
        const indices = geometry.index!.array;
        const points = geometry.getAttribute('position');
        // Colour boundaries duplicate vertices. Weld exact decoded positions,
        // and check both incidence and winding, including below the foot.
        const welded = new Map<string, number>();
        const keys = Array.from({ length: points.count }, (_, i) => {
          const key = [points.getX(i), points.getY(i), points.getZ(i)].join(',');
          if (!welded.has(key)) welded.set(key, welded.size);
          return welded.get(key)!;
        });
        const edges = new Set<number>();
        let duplicate = 0;
        for (let i = 0; i < indices.length; i += 3) {
          for (let j = 0; j < 3; j++) {
            const a = keys[indices[i + j]!]!;
            const b = keys[indices[i + (j + 1) % 3]!]!;
            const token = a * welded.size + b;
            if (a === b || edges.has(token)) duplicate++;
            edges.add(token);
          }
        }
        expect(duplicate).toBe(0);
        let missing = 0;
        for (const key of edges) {
          const reverse = (key % welded.size) * welded.size + Math.floor(key / welded.size);
          if (!edges.has(reverse)) missing++;
        }
        expect(missing).toBe(0);
      } finally { geometry.dispose(); }
    }
  });

  it('keeps the metal legible from the high camera without gaining a new vein on zoom', () => {
    const ratio = [undefined, 'close'].map(level => {
      const { geometry } = decodeArtwork(artwork[id], level ? 'close' : undefined, id);
      try {
        const index = geometry.index!.array;
        const points = geometry.getAttribute('position');
        const tint = geometry.getAttribute('color');
        expect(index.length / 3).toBeLessThanOrEqual(level ? 4500 : 800);
        const a = new Vector3(), b = new Vector3(), c = new Vector3();
        let total = 0, bright = 0, smallest = Infinity;
        for (let i = 0; i < index.length; i += 3) {
          a.fromBufferAttribute(points, index[i]!);
          b.fromBufferAttribute(points, index[i + 1]!);
          c.fromBufferAttribute(points, index[i + 2]!);
          b.sub(a).cross(c.sub(a));
          const area = b.length() / 2;
          smallest = Math.min(smallest, area);
          if (b.y < -.5 * area) continue;
          total += area;
          let count = 0;
          for (let j = 0; j < 3; j++) {
            const p = index[i + j]!;
            const red = tint.getX(p);
            if (red > .68 && red > 2 * tint.getZ(p) && tint.getY(p) > .241) count++;
          }
          if (count >= 2) bright += area;
        }
        expect(smallest).toBeGreaterThan(1e-8);
        return bright / total;
      } finally { geometry.dispose(); }
    });
    expect(Math.min(...ratio)).toBeGreaterThan(.12);
    expect(Math.max(...ratio)).toBeLessThan(.25);
    expect(Math.abs(ratio[0]! - ratio[1]!)).toBeLessThan(.04);
  });
});
