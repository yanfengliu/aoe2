import type { GeometryResourceV1 } from 'voxel/core';

export const LAND_FACET_KEY = 'aoe2:geometry:land-facet';

type Triple = readonly [number, number, number];

// The five-sided base and uneven crown give grass, leaves and stones
// one silhouette that can be instanced together at different scales.
export function landFacetGeometry(): GeometryResourceV1 {
  return facetedGeometry(LAND_FACET_KEY, [
    [0.13, 0, 0.04], [0, 0, 0.66], [0.49, 0, 1], [1, 0, 0.75], [0.88, 0, 0.07],
    [0.27, 0.64, 0.23], [0.44, 1, 0.72], [0.79, 0.76, 0.47],
  ], [
    [0, 1, 5], [1, 6, 5], [1, 2, 6], [2, 3, 6], [3, 7, 6],
    [3, 4, 7], [4, 5, 7], [4, 0, 5], [5, 6, 7],
  ]);
}

// flat normals even under non-uniform instance scaling.
export function facetedGeometry(
  key: string,
  vertices: readonly Triple[],
  faces: readonly Triple[],
): GeometryResourceV1 {
  const positions: number[] = [];
  const normals: number[] = [];
  for (const [a, b, c] of faces) {
    const [x, y, z] = vertices[a];
    const [ux, uy, uz] = vertices[b].map((v, i) => v - vertices[a][i]);
    const [vx, vy, vz] = vertices[c].map((v, i) => v - vertices[a][i]);
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    positions.push(x, y, z, ...vertices[b], ...vertices[c]);
    for (let i = 0; i < 3; ++i) normals.push(nx / length, ny / length, nz / length);
  }
  return {
    kind: 'geometry',
    key,
    incarnation: 1,
    revision: 1,
    topology: 'triangles',
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: Uint16Array.from({ length: positions.length / 3 }, (_, i) => i),
    groups: [],
    bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } },
    pivot: { x: 0.5, y: 0.5, z: 0.5 },
  };
}
