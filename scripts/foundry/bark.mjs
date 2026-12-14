import { Box3, Color, Vector3 } from 'three';
import { roots } from './roots.mjs';

// Use the actual upper ring of the donor trunk as the foot of the leader.
// The two meet along identical edges even when the crown leans.
export function leader(trunk, base, peak, height, wood) {
  const { geometry } = trunk;
  const { position, color } = geometry.attributes;
  const top = Math.max(...position.array.filter((_, i) => i % 3 === 1));
  const level = (top - base.y) / (peak.y - base.y);
  const join = base.clone().lerp(peak, level);
  const rim = new Map();
  const dye = new Color(0x624331);
  for (let i = 0; i < position.count; i++) {
    const p = new Vector3().fromBufferAttribute(position, i);
    const t = (p.y - base.y) / (top - base.y);
    const axis = base.clone().lerp(join, t);
    const radial = p.clone().sub(base);
    radial.y = 0;
    p.copy(axis).addScaledVector(radial, 1 - t * 0.283);
    position.setXYZ(i, p.x, p.y, p.z);
    const tint = dye.clone().multiplyScalar(0.864 + 0.136 * t);
    color.setXYZ(i, tint.r, tint.g, tint.b);
    if (t > 0.999 && radial.lengthSq() > 0) {
      const angle = Math.atan2(radial.z, radial.x);
      rim.set(angle, [p, peak.clone().addScaledVector(radial.normalize(), height * 0.003)]);
    }
  }
  const ring = [...rim.entries()].sort(([a], [b]) => a - b).map(([, pair]) => pair);
  for (const [i, [a, b]] of ring.entries()) {
    const [d, c] = ring[(i + 1) % ring.length];
    wood.patch(dye, a, b, c, d);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

// The original birch places hard dark swatches on entire quads. Use
// the height of the stem for the silver transition. Lenticels are
// shaded at their own scale across the grain.
function whitenBirch(vertices, color, base, height) {
  const silver = new Color(0xe8e4dc);
  const ash = new Color(0x736a58);
  const tint = new Color();
  for (const [i, p] of vertices.entries()) {
    const exposure = (p.y - base.y) / height + 0.014 * Math.sin(51 * p.x - 19 * p.z);
    const t = Math.min(1, Math.max(0, (exposure - 0.012) / 0.171));
    tint
      .copy(ash)
      .lerp(silver, t * (2 - t))
      .multiplyScalar(0.962 + 0.038 * Math.sin(11 * p.y + 8 * p.z));
    color.setXYZ(i, tint.r, tint.g, tint.b);
  }
}

// Work in the fitted trunk's frame. The original birch leans from one
// side, and the studio cedar and linden already start above the origin.
export function buttress(trunk, kind, ground, height) {
  const {
    attributes: { position, color },
  } = trunk.geometry;
  const vertices = Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i).applyMatrix4(trunk.matrixWorld),
  );
  const foot = new Box3().setFromPoints(vertices.filter((p) => p.y < ground + height * 0.048));
  const base = foot.getCenter(new Vector3());
  base.y = ground;
  const radius = Math.min(
    (kind === 'oak' ? 0.067 : 0.053) * height,
    (foot.max.x - foot.min.x + foot.max.z - foot.min.z) * 0.24,
  );

  if (kind === 'birch') whitenBirch(vertices, color, base, height);
  if (kind === 'oak') {
    // The donor has four very wide, flat fins at its foot. Pull them
    // into the fluted trunk. Keep the lean and all the forks above it.
    const inverse = trunk.matrixWorld.clone().invert();
    const warm = new Color(0x755438);
    const tint = new Color();
    for (const [i, p] of vertices.entries()) {
      const y = (p.y - ground) / height;
      if (y > 0.33) {
        tint.fromBufferAttribute(color, i).lerp(warm, 0.45);
        color.setXYZ(i, tint.r, tint.g, tint.b);
        continue;
      }
      const x = base.x + Math.min(y, 0.17) * height * 0.069;
      const dx = p.x - x,
        dz = p.z - base.z,
        r = Math.hypot(dx, dz);
      const turn = Math.atan2(dz, dx);
      const mix = Math.min(1, (0.33 - y) * 6.35);
      if (r > height * 0.022) {
        const profile = 0.048 + 0.022 * Math.exp(-12 * y) + 0.004 * Math.sin(5 * turn + 2 * y);
        const scale = 1 - mix + (mix * height * profile) / r;
        p.x = x + dx * scale;
        p.z = base.z + dz * scale;
        p.applyMatrix4(inverse);
        position.setXYZ(i, p.x, p.y, p.z);
      }
      tint.fromBufferAttribute(color, i).lerp(warm, 0.45 + 0.413 * mix);
      color.setXYZ(i, tint.r, tint.g, tint.b);
    }
    trunk.geometry.computeVertexNormals();
    trunk.geometry.computeBoundingBox();
    trunk.geometry.computeBoundingSphere();
  }
  return roots(kind, base, radius, height);
}
