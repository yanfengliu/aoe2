import { Mesh, MeshStandardMaterial } from 'three';
import { Anatomy } from './anatomy.mjs';
import { team, trim, slate } from './joinery.mjs';
import { recipe } from './studio.mjs';

// Build close to the skin in the local frame of the animated socket.
export class Headdress extends Anatomy {
  constructor(x, z) {
    super([{ name: 'Head' }]);
    this.x = x;
    this.z = z;
  }
  mesh() {
    return new Mesh(this.geometry().deleteAttribute('joints'), new MeshStandardMaterial({ vertexColors: true }));
  }
  // Keep the paint keys exact. Baked shading changes the RGB value
  // used for metal and team color detection on these tiny fittings.
  stud(color, x, y, z, rx, ry, rz, n = 10) {
    this.strip(
      7,
      n,
      (i, a) => {
        const angle = (i / 6 - 0.5) * Math.PI;
        return this.point(
          x + rx * Math.sin(a) * Math.cos(angle),
          y + ry * Math.sin(angle),
          z + rz * Math.cos(a) * Math.cos(angle),
          color,
          'Head',
        );
      },
      false,
      'start end',
    );
  }
  // A rounded welt or a raised fold with a shaped lower lip.
  welt(y, w, d, h, color, tilt = 0, slope = 0, skew = 0) {
    this.strip(7, 24, (i, t) => {
      const a = (i * Math.PI) / 3 - Math.PI / 2,
        u = Math.sin(t),
        v = Math.cos(t);
      const r = h * Math.cos(a) * 0.56;
      const dye = Array.isArray(color) ? color[i] : color;
      return this.point(
        this.x + u * (w + r),
        y + tilt * u + slope * v + skew * Math.sin(2 * t) + h * Math.sin(a),
        this.z + v * (d + r),
        dye,
        'Head',
      );
    });
  }
  // Wind the tails outward from a tied knot, thinning towards the tips.
  ribbon(rows, color, phase = 0) {
    this.strip(
      rows.length,
      10,
      (i, a) => {
        const [x, y, z, w, h] = rows[i];
        const u = Math.sin(a),
          v = Math.cos(a);
        const next = rows[Math.min(i + 1, rows.length - 1)],
          prev = rows[Math.max(0, i - 1)];
        const dy = next[1] - prev[1],
          dz = next[2] - prev[2];
        const swell = (0.009 * Math.sin(u * 5 + phase + i * 0.32) + 0.003 * v) / Math.hypot(dy, dz);
        return this.point(x + w * u, y + h * u - dz * swell, z + dy * swell, color, 'Head');
      },
      false,
    );
  }
}
export function headband() {
  const g = new Headdress(-0.007, 0.035);
  g.welt(0.128, 0.1, 0.119, 0.022, [slate, team, team, team, team, team, slate], -0.005, 0.017, 0.006);
  g.welt(0.152, 0.093, 0.113, 0.011, [team, team, trim, team, team, team, slate], 0.004, 0.016);
  g.stud(team, -0.018, 0.092, -0.092, 0.033, 0.028, 0.035);
  for (const side of [-1, 1])
    g.ribbon(
      [
        [-0.017, 0.099, -0.098, 0.018, -side * 0.012],
        [0.019 * side, 0.076, -0.137, 0.023, -side * 0.02],
        [0.034 * side, 0.048, -0.193, 0.027, -side * 0.011],
        [0.046 * side, 0.022, -0.247, 0.026, side * 0.006],
        [0.057 * side, -0.014 + side * 0.014, -0.279, 0.024, -side * 0.014],
        [0.077 * side, -0.046 + side * 0.016, -0.305, 0.021, -side * 0.016],
      ],
      side > 0 ? team : slate,
      side,
    );
  return g.mesh();
}
export function desertWrap() {
  const g = new Headdress(-0.006, 0.022);
  const rings = recipe('desert-nomad')
    .getObjectByName('Head')
    .children.filter((c) => c.geometry?.type === 'TorusGeometry');
  if (rings.length !== 2) throw Error('Missing paired desert-nomad headbands');
  for (const [i, ring] of rings.entries()) {
    const { radius, tube } = ring.geometry.parameters;
    const ratio = 0.146 / radius;
    g.welt(
      0.135 + (ring.position.y - rings[0].position.y) * ratio,
      0.146,
      0.165,
      tube * ratio,
      i ? team : slate,
      -0.004,
      0.009,
      0.002,
    );
  }
  g.blob('Head', 0xe4cda5, -0.006, 0.19, 0.022, 0.143, 0.086, 0.163, 22, 12);
  const cream = 0xf8e5bd,
    linen = 0xead2ad,
    shadow = 0xb08b6c;
  for (let i = 0; i < 5; i++) {
    const shade = i % 2 ? linen : cream;
    const r = [0.155, 0.156, 0.144, 0.126, 0.096][i];
    g.welt(
      0.168 + 0.02 * i,
      r,
      r + 0.013,
      0.021,
      [shadow, linen, shade, shade, shade, linen, shadow],
      (0.03 - 0.005 * i) * (i % 2 ? 1 : -1),
      0.01 - 0.006 * i,
      0.007,
    );
  }
  g.ribbon(
    [
      [0, 0.145, -0.139, 0.067, 0.006],
      [0.014, 0.096, -0.165, 0.072, 0.004],
      [0.026, 0.051, -0.168, 0.059, -0.015],
      [0.009, -0.006, -0.196, 0.063, -0.021],
      [0.011, -0.052, -0.208, 0.075, -0.019],
      [0.019, -0.093, -0.22, 0.077, -0.006],
      [0.031, -0.124, -0.229, 0.071, 0.007],
    ],
    team,
  );
  g.stud(0xffbe48, -0.006, 0.178, 0.202, 0.032, 0.038, 0.01, 14);
  g.stud(0xc88e40, -0.006, 0.178, 0.207, 0.025, 0.032, 0.01);
  g.stud(team, -0.006, 0.178, 0.214, 0.018, 0.023, 0.009);
  return g.mesh();
}
