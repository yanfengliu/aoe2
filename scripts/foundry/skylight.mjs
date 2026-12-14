// Visibility from above, baked at bind time. A vertex under a porch roof sees
// less of the sky than a ridge tile. Orthographic depth maps avoid per-vertex
// ray tests against the full village. No per-frame shadow maps in the match.
const resolution = 288;
const samples = 36;
const center = resolution / 2;
const clamp = (x) => Math.min(1, Math.max(0, x));

function rasterize(depth, points, path) {
  depth.fill(-Infinity);
  for (let face = 0; face < path.length; face += 3) {
    const a = 3 * path[face],
      b = 3 * path[face + 1],
      c = 3 * path[face + 2];
    const x0 = points[a],
      x1 = points[b],
      x2 = points[c];
    const y0 = points[a + 1],
      y1 = points[b + 1],
      y2 = points[c + 1];
    const dx1 = x1 - x0,
      dx2 = x2 - x0;
    const dy1 = y1 - y0,
      dy2 = y2 - y0;
    const dz1 = points[b + 2] - points[a + 2];
    const dz2 = points[c + 2] - points[a + 2];
    const area = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(area) < 0.0001) continue;
    const left = Math.ceil(Math.min(x0, x1, x2)),
      right = Math.floor(Math.max(x0, x1, x2));
    const top = Math.ceil(Math.min(y0, y1, y2)),
      bottom = Math.floor(Math.max(y0, y1, y2));
    for (let y = top; y <= bottom; y++) {
      const row = resolution * y;
      for (let x = left; x <= right; x++) {
        const u = ((x - x0) * dy2 - (y - y0) * dx2) / area;
        const v = ((y - y0) * dx1 - (x - x0) * dy1) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = points[a + 2] + u * dz1 + v * dz2;
        if (depth[row + x] < z) depth[row + x] = z;
      }
    }
  }
}

export function skylight(geometry, size) {
  const positions = geometry.attributes.position;
  const origin = geometry.boundingBox.getCenter(size.clone());
  const unit = (resolution - 6) / size.length();
  const depth = new Float32Array(resolution * resolution);
  const points = new Float32Array(positions.count * 3);
  const covered = new Float32Array(positions.count);
  for (let i = 0; i < samples; i++) {
    // Fibonacci directions on a hemisphere. A margin of three pixels keeps
    // the four subpixel taps inside the depth map for any model orientation.
    const azimuth = 2.399963229728653 * i;
    const sin = Math.sin(azimuth),
      cos = Math.cos(azimuth);
    const up = (i + 0.5) / samples,
      forward = Math.sqrt(1 - up * up);
    for (let j = 0; j < positions.count; j++) {
      const x = (positions.getX(j) - origin.x) * unit;
      const y = (positions.getY(j) - origin.y) * unit;
      const z = (positions.getZ(j) - origin.z) * unit;
      const along = x * sin + z * cos;
      points[j * 3] = center + x * cos - z * sin;
      points[j * 3 + 1] = center + y * forward - along * up;
      points[j * 3 + 2] = along * forward + y * up;
    }
    rasterize(depth, points, geometry.index.array);
    for (let j = 0; j < positions.count; j++) {
      const x = points[3 * j],
        y = points[3 * j + 1],
        z = points[3 * j + 2];
      const left = Math.floor(x),
        top = Math.floor(y);
      const dx = x - left,
        dy = y - top;
      const p = top * resolution + left;
      // A small depth bias avoids dark stripes along coplanar seams.
      const tap = (k) => clamp((depth[k] - z - 0.85) * 0.63);
      covered[j] +=
        (1 - dy) * ((1 - dx) * tap(p) + dx * tap(p + 1)) +
        dy * ((1 - dx) * tap(p + resolution) + dx * tap(p + resolution + 1));
    }
  }

  return Uint8Array.from(covered, (amount) => Math.round(255 - (148 * amount) / samples));
}
