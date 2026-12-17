import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { prepareBuilding } from '../../src/rendering/foundry/buildingMesh';
import { buildingScale } from '../../src/rendering/foundry/buildingScale';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { builtSurface } from '../../src/rendering/foundry/dressedBuilding';
import { ISO_TILE_WIDTH, ISO_TILE_HEIGHT } from '../../src/rendering/isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../../src/rendering/voxel/aoeVoxelGeometry';

// Orthographic depth buffer at ordinary playing zoom. At a given
// screen pixel the nearest point along the camera ray is also highest.
function visibleInk(g: BufferGeometry, scale: ReturnType<typeof buildingScale>) {
  const zoom = 2;
  const { position, heraldry } = g.attributes,
    indices = g.index!.array;
  const { sx, sy, sz, cross } = scale;
  const verts: { x: number; y: number; h: number; c: number }[] = [];
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) * sx,
      v = position.getZ(i) * sz,
      height = position.getY(i) * sy;
    const x = cross ? v : u,
      z = cross ? -u : v;
    const a = (((x - z) * ISO_TILE_WIDTH) / 2) * zoom,
      b = (((x + z) * ISO_TILE_HEIGHT) / 2 - height * rise) * zoom;
    left = Math.min(left, Math.floor(a));
    right = Math.max(right, Math.ceil(a));
    top = Math.min(top, Math.floor(b));
    bottom = Math.max(bottom, Math.ceil(b));
    verts.push({ x: a, y: b, h: height, c: heraldry.getX(i) });
  }
  const width = right - left + 1;
  const high = new Float32Array(width * (bottom - top + 1)).fill(-Infinity);
  const dyed = new Float32Array(high.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = verts[indices[i]],
      b = verts[indices[i + 1]],
      c = verts[indices[i + 2]];
    const bx = b.x - a.x,
      by = b.y - a.y,
      cx = c.x - a.x,
      cy = c.y - a.y;
    const det = bx * cy - cx * by;
    if (det >= -1e-9) continue;
    const lo = Math.floor(Math.min(a.x, b.x, c.x)),
      hi = Math.ceil(Math.max(a.x, b.x, c.x));
    const yMax = Math.ceil(Math.max(a.y, b.y, c.y));
    for (let y = Math.floor(Math.min(a.y, b.y, c.y)); y <= yMax; y++)
      for (let x = lo; x <= hi; x++) {
        const dx = x + 0.5 - a.x,
          dy = y + 0.5 - a.y;
        const u = (dx * cy - dy * cx) / det;
        if (u < 0 || u > 1) continue;
        const v = (dy * bx - dx * by) / det;
        if (v < 0 || u + v > 1) continue;
        const z = (1 - u - v) * a.h + u * b.h + v * c.h;
        const n = x - left + (y - top) * width;
        if (z > high[n]) {
          high[n] = z;
          dyed[n] = (1 - u - v) * a.c + u * b.c + v * c.c;
        }
      }
  }
  let total = 0;
  for (const dye of dyed) if (dye >= 0.4) total++;
  return total;
}

it('keeps the new corner binding on whole faces without tinting adjacent masonry', () => {
  const original = decodeArtwork(artwork.stoneBend, undefined, 'stoneBend').geometry;
  const { geometry } = prepareBuilding('stoneBend');
  try {
    const faces = geometry.index!.array;
    const before = original.attributes.heraldry;
    const after = geometry.attributes.heraldry;
    let marked = 0;
    let gradients = 0;
    for (let i = 0; i < faces.length; i += 3) {
      const changed = [faces[i], faces[i + 1], faces[i + 2]].map(v => after.getX(v) - before.getX(v));
      if (Math.max(...changed) === 0) continue;
      marked++;
      if (Math.min(...changed) !== Math.max(...changed)) gradients++;
    }
    expect(marked).toBeGreaterThan(0);
    expect(gradients).toBe(0);
  } finally {
    original.dispose();
    geometry.dispose();
  }
});

// Exercise every wall piece that can turn, including piers and both
// diagonal gates. Some badges face the camera but sit behind a post.
const turns = (Object.keys(artwork) as ArtworkId[]).filter(
  (key) => builtSurface(key) && buildingScale(key, 1, 1, undefined, 'z').cross,
);
it.each(turns)('leaves a visible team marking on both axes of %s after depth testing', (key) => {
  for (let damage = 0; damage <= 9; damage++) {
    const { geometry } = prepareBuilding(key, damage ? { course: 1, damage, key: 'hit' + damage } : undefined);
    try {
      for (const axis of ['x', 'z'] as const) {
        const ink = visibleInk(geometry, buildingScale(key, 1, 1, undefined, axis));
        if (key === 'stonePlain') expect(ink).toBe(0);
        else expect.soft(ink, key + ' ' + axis + ' hit ' + damage).toBeGreaterThanOrEqual(16);
      }
    } finally {
      geometry.dispose();
    }
  }
});
