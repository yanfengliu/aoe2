import { expect, it } from 'vitest';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { dressBuilding, builtSurface } from '../../src/rendering/foundry/dressedBuilding';
import { dropRubble } from '../../src/rendering/foundry/damageDebris';
import { SiteMesh } from '../../src/rendering/foundry/SiteMesh';
import { breakBuilding } from '../../src/rendering/foundry/breakBuilding';

function cut(key: ArtworkId, damage: number) {
  const source = artwork[key];
  const { geometry } = decodeArtwork(source, undefined, key);
  dressBuilding(key, geometry);
  const seats = breakBuilding(geometry, key, { course: 1, damage, key: 'broken' });
  return { geometry, seats, span: Math.max(source.size[0], source.size[2]) };
}

it('keeps whole stones, tiles and snapped beams within their plot at every damage level', () => {
  const keys = (Object.keys(artwork) as ArtworkId[]).filter(builtSurface);
  expect(keys).toContain('stoneBend');
  expect(keys).toContain('stonePier');
  const escaped: string[] = [];
  for (const key of keys) {
    const [width, , depth] = artwork[key].size;
    const { geometry } = decodeArtwork(artwork[key], undefined, key);
    try {
      // Rubble grows by appending fragments. Test both fall directions and
      // full piles to cover every prefix, including narrow piers and gates.
      for (const right of [false, true]) {
        for (let seed = 0; seed < 5; seed++) {
          const mesh = new SiteMesh(geometry);
          dropRubble(mesh, width, depth, seed, 9, right);
          expect(mesh.faces.length).toBeGreaterThan(0);
          for (const v of mesh.faces) {
            const x = Math.abs(mesh.xyz[3 * v]), z = Math.abs(mesh.xyz[3 * v + 2]);
            if (x > width / 2 || z > depth / 2) {
              escaped.push(key);
              break;
            }
          }
        }
      }
    } finally {
      geometry.dispose();
    }
  }
  expect([...new Set(escaped)]).toEqual([]);
});

it('breaks up broad slanted sheets across the open rooms of a damaged building', () => {
  for (const key of ['keep', 'town', 'university', 'chapel', 'gable', 'watch', 'stoneWall', 'gate'] as const) {
    const { geometry, span } = cut(key, 8);
    try {
      const p = geometry.attributes.position,
        faces = geometry.index!.array;
      let broadest = 0;
      for (let i = 0; i < faces.length; i += 3) {
        const a = faces[i],
          b = faces[i + 1],
          c = faces[i + 2];
        const low = Math.min(p.getY(a), p.getY(b), p.getY(c));
        const high = Math.max(p.getY(a), p.getY(b), p.getY(c));
        // Flat floors can be wide. A single slant bridging more than four
        // percent of the lot reads as a stretched surface across the cut.
        if (high < span * 0.135 || high - low < span * 0.04) continue;
        const area =
          ((p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))) /
          (2 * span * span);
        broadest = Math.max(broadest, area);
      }
      expect(broadest, key).toBeLessThan(0.04);
    } finally {
      geometry.dispose();
    }
  }
});

it('anchors every flame in surviving upward triangles even on the smallest ruined walls', () => {
  const keys = (Object.keys(artwork) as ArtworkId[]).filter(builtSurface);
  expect(keys.length).toBeGreaterThanOrEqual(63);
  for (const key of keys) {
    const { geometry, seats } = cut(key, 9);
    try {
      expect(seats, key).toHaveLength(3);
      const points = geometry.attributes.position.array,
        indices = geometry.index!.array;
      const hits = new Set<number>();
      for (let i = 0; i < indices.length; i += 3) {
        const a = 3 * indices[i],
          b = 3 * indices[i + 1],
          c = 3 * indices[i + 2];
        const up =
          (points[b + 2] - points[a + 2]) * (points[c] - points[a]) -
          (points[b] - points[a]) * (points[c + 2] - points[a + 2]);
        if (!(up > 0)) continue;
        for (let k = 0; k < seats.length; k++) {
          if (hits.has(k)) continue;
          const [x, y, z] = seats[k];
          const distance =
            Math.abs(points[a] + points[b] + points[c] - x * 3) +
            Math.abs(points[a + 1] + points[b + 1] + points[c + 1] - y * 3) +
            Math.abs(points[a + 2] + points[b + 2] + points[c + 2] - z * 3);
          if (distance < 1e-5) hits.add(k);
        }
        if (hits.size === 3) break;
      }
      expect(hits.size, key).toBe(3);
      expect(geometry.attributes.position.count, key).toBeLessThan(65536);
    } finally {
      geometry.dispose();
    }
  }
});
