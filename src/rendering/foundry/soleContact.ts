interface SolePoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly a: number;
  readonly b: number;
  readonly weight: number;
}

export type Sole = readonly SolePoint[];

function height(data: Float32Array, offset: number, p: SolePoint): number {
  const a = offset + p.a;
  const first = data[a] * p.x + data[a + 1] * p.y + data[a + 2] * p.z + data[a + 3];
  if (!p.weight) return first;
  const b = offset + p.b;
  const second = data[b] * p.x + data[b + 1] * p.y + data[b + 2] * p.z + data[b + 3];
  return first + p.weight * (second - first);
}

// The bake identifies possible support vertices and locks them into both
// meshes. Decoding converts joint indices directly into affine row offsets.
export function solePoints(vertices: readonly number[], positions: Float32Array, skin: Float32Array): Sole {
  return vertices.map((vertex) => {
    const j = vertex * 3;
    return {
      x: positions[j],
      y: positions[j + 1],
      z: positions[j + 2],
      a: skin[j] * 12 + 4,
      b: skin[j + 1] * 12 + 4,
      weight: skin[j + 2],
    };
  });
}

// Correct the final blended pose once. Applying the same translation to all
// joints also moves socketed props, silhouettes, shadows and pointer tests.
export function groundPose(data: Float32Array, offset: number, length: number, points: Sole): void {
  let floor = Infinity;
  for (let i = 0; i < points.length; i++) floor = Math.min(floor, height(data, offset, points[i]));
  if (!Number.isFinite(floor)) return;
  for (let i = offset + 7; i < offset + length; i += 12) data[i] -= floor;
}
