import { deflateSync } from 'node:zlib';
import { Vector3 } from 'three';
import { SHADOW_PROJECTION as sun } from '../../src/rendering/voxel/aoeVoxelDaylight.ts';
import { resourceWidth, shadeSteps, shadeSize } from '../../src/rendering/foundry/landscapeLight.ts';

// Orthographic coverage from the sun. A two-bit texel stores the coverage of
// four subpixels. Building the atlas offline keeps rasterisation out of play.
const side = 2 * shadeSize;
function fill(mask, x, y, a, b, c) {
  const ax = x[a],
    ay = y[a];
  const dx = x[b] - ax,
    dy = y[b] - ay,
    ex = x[c] - ax,
    ey = y[c] - ay;
  const det = dx * ey - dy * ex;
  if (Math.abs(det) < 1e-10) return;
  const right = Math.floor(Math.max(ax, x[b], x[c]) - 0.5);
  const bottom = Math.floor(Math.max(ay, y[b], y[c]) - 0.5);
  const left = Math.ceil(Math.min(ax, x[b], x[c]) - 0.5);
  for (let j = Math.ceil(Math.min(ay, y[b], y[c]) - 0.5); j <= bottom; j++) {
    const v = j + 0.5 - ay;
    for (let i = left; i <= right; i++) {
      const u = i + 0.5 - ax;
      const r = (u * ey - v * ex) / det;
      const s = (dx * v - dy * u) / det;
      if (r >= 0 && s >= 0 && r + s <= 1) mask[j * side + i] = 1;
    }
  }
}

// Keep just the outermost points for a conservative envelope. All headings
// use the same set, so changing a tree's yaw cannot move it off the trunk.
function support(points) {
  const result = new Map();
  for (let i = 0; i < 32; i++) {
    const a = (Math.PI * i) / 16;
    for (const slope of [-0.8, -0.4, 0, 0.4, 0.8]) {
      const normal = new Vector3(Math.sin(a), slope, Math.cos(a));
      let span = -Infinity,
        tip;
      for (const point of points) {
        const distance = normal.dot(point);
        if (distance > span) {
          span = distance;
          tip = point;
        }
      }
      const xyz = tip.toArray().map((n) => Number(n.toFixed(5)));
      result.set(xyz.join(), xyz);
    }
  }
  return [...result.values()].flat();
}

export function dapple(id, geometry, frame) {
  const width = resourceWidth[id] ?? 1;
  const origin = frame.getCenter(new Vector3());
  const pos = geometry.attributes.position,
    indices = geometry.index.array;
  const points = Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i).sub(origin));
  const used = Array.from(new Set(indices), (i) => points[i]);
  const reach = Math.hypot(sun.x, sun.z);
  let radius = 0;
  for (const p of used) radius = Math.max(radius, Math.hypot(p.x, p.z) * width + Math.abs(p.y) * reach);
  // Leave two empty texels for filtering at every edge of the chart.
  const span = Math.ceil(((2 * radius * shadeSize) / (shadeSize - 4)) * 1e5) / 1e5;
  const mask = new Uint8Array(side * side);
  const x = new Float64Array(pos.count),
    z = new Float64Array(pos.count);
  const coverage = new Uint8Array((shadeSteps * shadeSize * shadeSize) / 4);
  for (let j = 0; j < shadeSteps; j++) {
    const angle = (Math.PI * 2 * j) / shadeSteps,
      c = width * Math.cos(angle),
      s = width * Math.sin(angle);
    for (let i = 0; i < pos.count; i++) {
      const p = points[i];
      x[i] = side * (0.5 + (p.x * c + p.z * s + p.y * sun.x) / span);
      z[i] = side * (0.5 + (p.z * c - p.x * s + p.y * sun.z) / span);
    }
    mask.fill(0);
    for (let i = 0; i < indices.length; i += 3) fill(mask, x, z, indices[i], indices[i + 1], indices[i + 2]);
    for (let row = 0; row < shadeSize; row++)
      for (let col = 0; col < shadeSize; col++) {
        const o = 2 * (row * side + col);
        const darkness = mask[o] + mask[o + 1] + mask[o + side] + mask[o + side + 1];
        const texel = (j * shadeSize + row) * shadeSize + col;
        coverage[texel >> 2] |= Math.round((darkness * 3) / 4) << (2 * (texel & 3));
      }
  }
  return { span, points: support(used), coverage: deflateSync(coverage, { level: 9 }).toString('base64') };
}
