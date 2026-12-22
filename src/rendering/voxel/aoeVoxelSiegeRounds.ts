import type { GeometryResourceV1 } from 'voxel/core';
import { hash01, mixTint, shade } from './aoeVoxelRecipeTypes';
import { facetedGeometry } from './aoeVoxelTerrainFacets';

export const STONE_KEY = 'aoe2:geometry:stone';
export const BOULDER_KEY = 'aoe2:geometry:boulder';
export const CANNONBALL_KEY = 'aoe2:geometry:cannonball';

type Triple = readonly [number, number, number];

// Subdivide an icosahedron with shared edges. The same 162 directions
// give the iron ball a smooth highlight and the granite 320 cut faces.
function sphere() {
  const points: Triple[] = [[0, 1, 0], [0, -1, 0]];
  const unit = (x: number, y: number, z: number) => {
    const r = Math.hypot(x, y, z);
    return points.push([x / r, y / r, z / r]) - 1;
  };
  const ring = (y: number, offset: number) => Array.from({ length: 5 }, (_, i) => {
    const angle = (i + offset) * 2 * Math.PI / 5;
    return unit(2 * Math.sin(angle), y, 2 * Math.cos(angle));
  });
  const north = ring(1, 0), south = ring(-1, .5);
  const edges = new Map<number, number>();
  function midpoint(a: number, b: number) {
    const key = Math.min(a, b) * 256 + Math.max(a, b);
    const existing = edges.get(key);
    if (existing !== undefined) return existing;
    const [x, y, z] = points[a], [u, v, w] = points[b];
    const id = unit(x + u, y + v, z + w);
    edges.set(key, id);
    return id;
  }
  const faces: Triple[] = [];
  function split(a: number, b: number, c: number, depth = 2): void {
    if (!depth) {
      faces.push([a, b, c]);
      return;
    }
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    split(a, ab, ca, depth - 1);
    split(ab, b, bc, depth - 1);
    split(ca, bc, c, depth - 1);
    split(ab, bc, ca, depth - 1);
  }
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5;
    split(0, north[i], north[j]);
    split(north[i], south[i], north[j]);
    split(south[i], south[j], north[j]);
    split(1, south[j], south[i]);
  }
  return { points, faces };
}

// Chip broad planes from opposite edges before adding smaller fractures.
// Each neighbouring triangle still meets its neighbour along a whole edge.
function granite({ points, faces }: ReturnType<typeof sphere>, large: boolean): GeometryResourceV1 {
  const salt = large ? 43 : 17;
  const cuts: Triple[] = large
    ? [[.9, .29, -.14], [-.36, -.75, .42], [-.42, .48, .65]]
    : [[.58, -.69, .22], [.27, .16, -.88], [-.71, .64, -.16]];
  const vertices = points.map(([x, y, z], i): Triple => {
    let r = .438 + .062 * hash01(i, salt);
    for (const [a, b, c] of cuts) {
      const k = a * x + b * y + c * z;
      if (r * k > .343) r = .343 / k;
    }
    return [.5 + x * r, .5 + y * r * (large ? .96 : .87), .5 + z * r * (large ? .89 : .99)];
  });
  const geometry = facetedGeometry(large ? BOULDER_KEY : STONE_KEY, vertices, faces);
  const colors: number[] = [];
  for (const [i, face] of faces.entries()) {
    const fleck = hash01(i, salt, 19);
    const base = mixTint(0x756f68, large ? 0xcac0ae : 0xb6b5ac, .28 + .52 * fleck);
    for (const index of face) {
      const [x, y, z] = points[index];
      // Pale seams cut across the grain; a few dark mineral inclusions
      // break up the edge of the seam at close zoom.
      const seam = Math.abs(y + .33 * x - .42 * z + .12 * Math.sin(5 * z) + (large ? -.23 : .19));
      const rock = mixTint(base, 0xe6dfcf, .74 * Math.max(0, 1 - seam / .16));
      const rgb = shade(rock, fleck < .05 ? .67 : .89 + .18 * hash01(index, salt, 47));
      colors.push(rgb >> 16, (rgb >> 8) & 255, rgb & 255);
    }
  }
  return { ...geometry, colors: new Uint8Array(colors) };
}

export function siegeRounds(): GeometryResourceV1[] {
  const mesh = sphere();
  const iron: GeometryResourceV1 = {
    kind: 'geometry', key: CANNONBALL_KEY, incarnation: 1, revision: 1, topology: 'triangles',
    positions: Float32Array.from(mesh.points.flat(), v => .5 + .5 * v),
    normals: new Float32Array(mesh.points.flat()),
    indices: new Uint16Array(mesh.faces.flat()), groups: [],
    bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } },
    pivot: { x: .5, y: .5, z: .5 },
  };
  return [granite(mesh, false), granite(mesh, true), iron];
}
