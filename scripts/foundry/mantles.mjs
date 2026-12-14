import { Headdress } from './headcloth.mjs';
import { recipe } from './studio.mjs';

export function jaguarHood() {
  return mantle(true);
}
export function wolfHood() {
  return mantle(false);
}

function mantle(cat) {
  const g = new Headdress(-0.006, cat ? 0.018 : 0.038);
  const base = cat ? 0.113 : 0.146;
  const coat = cat ? 0xc88032 : 0x856447,
    shade = cat ? 0x995222 : 0x473c36,
    cream = cat ? 0xf8ddae : 0xe1c29b;
  const fur = cat ? 0xe8a94f : 0xab8b68;
  // Short over the brow. The pelt hangs down the back of the neck.
  const rows = [
    [-0.024, 0.109, 0.119, 1],
    [-0.013, 0.129, 0.139, 1],
    [0.002, 0.137, 0.155, 0.92],
    [0.035, 0.141, 0.165, 0.75],
    [0.061, 0.143, 0.166, 0.55],
    [0.079, 0.141, 0.165, 0.35],
    [0.098, 0.133, 0.152, 0.2],
    [0.113, 0.124, 0.134, 0.1],
    [0.126, 0.112, 0.116, 0.06],
    [0.139, 0.101, 0.101, 0.02],
    [0.15, 0.081, 0.081, 0],
    [0.164, 0.046, 0.051, 0],
    [0.169, 0, 0, 0],
  ];
  const steps = cat ? 2 : 1;
  g.strip(
    (rows.length - 1) * steps + 1,
    cat ? 88 : 48,
    (j, t, k) => {
      const i = Math.floor(j / steps),
        a = j / steps - i;
      const [y, w, d, f] = rows[i].map((v, m) => (a ? v * (1 - a) + a * rows[i + 1][m] : v)),
        z = Math.cos(t),
        x = Math.sin(t),
        drop = Math.min(1, Math.max(0, (0.58 - z) * 2.66));
      const rag = Math.sin(k * 1.15 + i * 0.18);
      const r = 1 + f * 0.026 * rag;
      // Stagger the rings around the temple and leave a pale center.
      const lane = Math.floor((j + 1) / 5);
      const step = lane < 4 ? 8 : 11;
      const u = ((k + lane * 3) % step) - step / 2 + 0.35 * Math.sin(j * 2.3);
      const v = ((j + 1) % 5) - 2;
      const r2 = u * u + (1.8 - 0.7 * z) * v * v;
      const splotch =
        cat &&
        ((z < 0.79 && r2 > 0.76 && r2 < 5.85 && j < 20) ||
          (j === 19 && k % 5 === 2) ||
          (j === 16 && k % 9 === 1) ||
          (j === 13 && k % 8 === 4));
      return g.point(
        g.x + r * w * x,
        base + y - f * drop * (base + 0.118 + 0.024 * rag),
        g.z + r * d * z,
        splotch ? 0x1e120a : i < 1 ? shade : coat,
        'Head',
        0.88 + 0.177 * rag,
      );
    },
    false,
    'end',
  );
  const mount = recipe('himalayan-snow-leopard').getObjectByName('LeopardHead');
  const [ears, eyes] = [0.075, 0.034].map((width) =>
    mount.children.find((c) => c.scale.x === width && c.position.x > 0),
  );
  const span = ears.position.x * 0.61;
  for (const s of [-1, 1]) {
    const ex = g.x + s * span;
    const h = cat ? 0.079 : 0.135;
    g.strip(
      7,
      14,
      (j, t) => {
        const a = j / 6;
        const w = cat ? [0.032, 0.046, 0.05, 0.048, 0.04, 0.03, 0][j] : 0.056 * (1 - a ** 1.4);
        return g.point(
          ex + s * 0.026 * a + w * Math.sin(t),
          base + 0.105 + h * a,
          g.z - 0.037 - 0.029 * a + w * 0.56 * Math.cos(t),
          j === 0 ? coat : j >= 5 ? shade : Math.cos(t) > 0.35 ? 0x39231a : fur,
          'Head',
        );
      },
      false,
      'end',
    );
    const dx = eyes.position.x * 0.62;
    g.eye('Head', s, dx + g.x * s, base + 0.056, g.z + 0.143, 0.02, 0.925, 0xe4ad46);
    g.tube('Head', shade, [
      [g.x + s * 0.026, base + 0.065, g.z + 0.155, 0.01],
      [g.x + s * 0.057, base + 0.075, g.z + 0.153, 0.01],
      [g.x + s * 0.086, base + 0.085, g.z + 0.136, 0.012],
      [g.x + s * 0.102, base + 0.081, g.z + 0.102, 0.011],
    ]);
    g.tube('Head', cream, [
      [g.x + s * 0.03, base + 0.038, g.z + 0.107, 0.009],
      [g.x + s * 0.038, base + 0.042, g.z + 0.145, 0.008],
      [g.x + s * 0.073, base + 0.031, g.z + 0.133, 0.009],
      [g.x + s * 0.092, base + 0.037, g.z + 0.116, 0.009],
      [g.x + s * 0.093, base + 0.047, g.z + 0.084, 0.008],
    ]);
    g.blob('Head', cream, g.x + s * 0.033, base + 0.028, g.z + (cat ? 0.176 : 0.215), 0.046, 0.032, 0.049);
    g.tube('Head', 0xffe4bb, [
      [g.x + s * 0.063, base + 0.032, g.z + 0.182, 0.012],
      [g.x + s * 0.065, base - 0.002, g.z + 0.19, 0.01],
      [g.x + s * 0.061, base - 0.023, g.z + 0.189, 0.002],
    ]);
    for (let k = 0; k < 12; k++) {
      const t = 1.23 + k * 0.17;
      const z = Math.cos(t),
        x = s * Math.sin(t);
      const alt = Math.sin(k * 2.17 + s * 0.35);
      const start = base + 0.058 + 0.016 * alt;
      const end = -0.048 + 0.043 * alt;
      const curl = (r, y, w, b, patch = false) => [
        g.x + x * r,
        y,
        g.z + z * r * 1.22 + b,
        w,
        w,
        'Head',
        cat && patch ? 0x40231b : undefined,
      ];
      g.tube(
        'Head',
        k % 3 ? coat : shade,
        [
          curl(0.077, start, 0.009, 0.008),
          curl(0.129, start * 0.69, 0.022, -0.004, k % 3 === 2),
          curl(0.138, 0.058 + 0.027 * alt, 0.025, -0.02, k % 2 === 0),
          curl(0.14, end + 0.042, 0.022, -0.034, k % 3 === 1),
          curl(0.136 + 0.016 * alt, end, 0.011, -0.044),
          curl(0.14 + 0.018 * alt, end - 0.029, 0.001, -0.068),
        ],
        6,
      );
    }
  }
  const nose = g.z + (cat ? 0.209 : 0.254);
  g.blob('Head', fur, g.x, base + 0.05, nose - 0.062, 0.052, 0.044, 0.072);
  g.blob('Head', 0x35231f, g.x, base + 0.045, nose, 0.037, 0.021, 0.023, 12, 6);
  return g.mesh();
}
