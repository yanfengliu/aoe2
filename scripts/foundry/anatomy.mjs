import { team, trim, slate } from './joinery.mjs';
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

// Sculpt in the bind frame of the source skeleton. Every surface,
// including eyes, feet and coat tips, follows one or two real joints.
export class Anatomy {
  #positions = [];
  #colors = [];
  #joints = [];
  #triangles = [];
  #tint = new Color();
  #bones;
  constructor(bones) {
    this.#bones = new Map(bones.map((b, i) => [b.name, i]));
  }
  point(x, y, z, color, binding, light = 1) {
    const [first, second = first, ratio = 0] = typeof binding === 'string' ? [binding] : binding;
    const a = this.#bones.get(first),
      b = this.#bones.get(second);
    if (a === undefined || b === undefined) throw Error('Missing joint ' + first + ' or ' + second);
    const index = this.#positions.length / 3;
    this.#positions.push(x, y, z);
    this.#joints.push(a, b, ratio);
    // These three colors are keys for the owner's dye. Leave the keys intact
    // until packing. The surface normal and ambient term still shade each fold.
    const tint = this.#tint.setHex(color);
    if (color !== team && color !== trim && color !== slate) tint.multiplyScalar(light);
    this.#colors.push(tint.r, tint.g, tint.b);
    return index;
  }
  face(a, b, c) {
    this.#triangles.push(a, b, c);
  }
  strip(rows, count, point, reverse = false, poles = '') {
    let last = [];
    for (let j = 0; j < rows; j++) {
      // Share a single vertex at each closed end to avoid collapsed triangles.
      const cap = (j === 0 && poles.includes('start')) || (j === rows - 1 && poles.includes('end'));
      const current = cap
        ? Array(count).fill(point(j, 0, 0))
        : Array.from({ length: count }, (_, i) => point(j, (i * 2 * Math.PI) / count, i));
      if (j)
        for (let i = 0; i < count; i++) {
          const a = reverse ? (i + 1) % count : i,
            b = reverse ? i : (i + 1) % count;
          if (last[a] !== last[b]) this.face(last[a], last[b], current[b]);
          if (current[a] !== current[b]) this.face(last[a], current[b], current[a]);
        }
      last = current;
    }
  }
  blob(binding, tint, x, y, z, rx, ry, rz, segments = 9, rows = 6, tilt = 0) {
    const c = Math.cos(tilt),
      s = Math.sin(tilt);
    this.strip(
      rows + 1,
      segments,
      (j, t) => {
        const angle = (j / rows - 0.5) * Math.PI;
        const u = Math.cos(t) * rx * Math.cos(angle),
          v = ry * Math.sin(angle);
        return this.point(
          x + u * c - v * s,
          y + v * c + u * s,
          z - Math.sin(t) * rz * Math.cos(angle),
          tint,
          binding,
          0.845 + 0.223 * Math.sin(angle),
        );
      },
      false,
      'start end',
    );
  }
  // Follow a curved line with rings of varying radii. The first normal
  // is transported between consecutive sections to keep bends smooth.
  tube(binding, color, sections, n = 7) {
    const direction = new Vector3(),
      u = new Vector3(),
      v = new Vector3(),
      p = new Vector3(),
      a = new Vector3();
    this.strip(sections.length, n, (j, t, i) => {
      if (i === 0) {
        p.fromArray(sections[j]);
        const previous = a.fromArray(sections[Math.max(0, j - 1)]);
        direction
          .fromArray(sections[Math.min(sections.length - 1, j + 1)])
          .sub(previous)
          .normalize();
        if (j === 0) {
          if (Math.abs(direction.x) < 0.82) u.set(1, 0, 0);
          else u.set(0, 1, 0);
        }
        v.crossVectors(direction, u).normalize();
        u.crossVectors(v, direction).normalize();
      }
      const [, , , rx, ry = rx, joint = binding, paint = color] = sections[j];
      a.copy(p)
        .addScaledVector(u, rx * Math.cos(t))
        .addScaledVector(v, ry * Math.sin(t));
      return this.point(a.x, a.y, a.z, paint, joint);
    });
  }
  // Recessed lids, iris and pupil share the same curved surface. Facing
  // is measured forward from the side of the head, in radians.
  eye(binding, side, x, y, z, radius, facing, iris = 0x80542c, pupil = 0.36) {
    const c = Math.cos(facing),
      s = Math.sin(facing);
    const rings = [
      [1.44, 1.05, -0.36, 0x50392e],
      [1.11, 0.789, 0.187, 0x342723],
      [0.927, 0.613, 0.3, 0x160f0e],
      [0.831, 0.56, 0.279, 0x25170e],
      [0.73, 0.49, 0.379, iris],
      [0.618, pupil, 0.437, iris],
      [0.579, pupil * 0.844, 0.455, 0x160f0e],
      [0, 0, 0.51, 0x0b0908],
    ];
    this.strip(
      rings.length,
      14,
      (i, t) => {
        const [width, height, d, shade] = rings[i];
        const u = Math.cos(t) * width;
        const v = Math.sin(t) * height * (1 - 0.216 * Math.abs(u)) - 0.135 * u;
        const depth = 0.842 * d - 0.321 * u * u;
        return this.point(
          side * (x + radius * (c * depth - s * u)),
          y + radius * v,
          z + radius * (s * depth + c * u),
          shade,
          binding,
          0.883 - 0.197 * v,
        );
      },
      side > 0,
      'end',
    );
    this.blob(
      binding,
      0xf4eada,
      side * (x + radius * c * 0.36),
      y + radius * 0.259,
      z + radius * s * 0.36,
      radius * 0.081,
      radius * 0.084,
      radius * 0.086,
      6,
      4,
    );
  }
  get indexCount() {
    return this.#triangles.length;
  }
  geometry() {
    const mesh = new BufferGeometry();
    mesh.setAttribute('position', new Float32BufferAttribute(this.#positions, 3));
    mesh.setAttribute('joints', new Float32BufferAttribute(this.#joints, 3));
    mesh.setAttribute('color', new Float32BufferAttribute(this.#colors, 3));
    mesh.setIndex(this.#triangles);
    mesh.computeBoundingBox();
    return mesh;
  }
}
