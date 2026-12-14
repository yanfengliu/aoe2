import { Anatomy } from './anatomy.mjs';
import { ruff } from './coat.mjs';

const { sin, cos } = Math;
const hips = 'Hips',
  spine = 'Spine',
  chest = 'Chest',
  neck = 'Neck',
  head = 'Head',
  jaw = 'Jaw';
const coal = 0x332f2d,
  dark = 0x4f4c4a,
  saddle = 0x625f5c,
  grey = 0x827970,
  tan = 0xa9947e,
  cream = 0xd5c8ab,
  fog = 0xc0b39b;

// In the same bind frame as the walk. Rows climb from the hips
// through the withers. Each carries a centre, radii, pitch and binding.
const rows = [
  [-0.53, 0.581, 0, 0, 0, hips],
  [-0.509, 0.574, 0.082, 0.097, 0, hips],
  [-0.462, 0.574, 0.119, 0.149, 0, hips],
  [-0.407, 0.573, 0.142, 0.181, 0, hips],
  [-0.345, 0.579, 0.144, 0.184, 0, hips],
  [-0.261, 0.583, 0.138, 0.174, 0, [hips, spine, 0.35]],
  [-0.164, 0.586, 0.129, 0.151, 0, [hips, spine, 0.65]],
  [-0.082, 0.577, 0.137, 0.166, 0, spine],
  [0.009, 0.563, 0.151, 0.186, 0, [spine, chest, 0.322]],
  [0.09, 0.563, 0.168, 0.209, 0, [spine, chest, 0.687]],
  [0.162, 0.567, 0.171, 0.214, 0.031, chest],
  [0.206, 0.596, 0.166, 0.204, 0.278, chest],
  [0.258, 0.655, 0.156, 0.184, 0.556, [chest, neck, 0.428]],
  [0.3, 0.701, 0.145, 0.16, 0.794, neck],
  [0.336, 0.748, 0.135, 0.144, 0.891, neck],
  [0.374, 0.794, 0.126, 0.14, 0.941, [neck, head, 0.328]],
  [0.412, 0.851, 0.12, 0.128, 0.97, [neck, head, 0.624]],
  [0.436, 0.893, 0.091, 0.115, 0.968, head],
  [0.465, 0.923, 0.063, 0.086, 0.99, head],
];

function body(g) {
  g.strip(
    rows.length,
    31,
    (i, t) => {
      const [z, y, w, h, pitch, joint] = rows[i];
      const s = sin(t),
        c = cos(t);
      const band = s + 0.108 * cos(9 * t + i * 2.34) + 0.067 * sin(5 * t - i);
      let dye = band > 0.777 ? dark : band > 0.31 ? saddle : band > -0.107 ? grey : band > -0.553 ? tan : fog;
      if (i > 10 && band < -0.311) dye = cream;
      const radius = w * (1 + 0.043 * cos(6 * t + i * 2.451));
      return g.point(radius * c, y + h * s * cos(pitch), z - h * s * sin(pitch), dye, joint, 0.942 + 0.113 * s);
    },
    false,
    'start',
  );
  // Follow the spinal stripe and mantle with longer, loose guard hairs.
  ruff(g, rows, {
    start: 1.25,
    end: 17.87,
    count: 1849,
    seed: 52834,
    width: 0.0087,
    length: 0.094,
    reach: 0.035,
    tint: (loc, s, c, u) => {
      if (loc < 10 && s < -0.52) return null;
      if (loc < 10 && s < 0.31) return null;
      if (s > 0.68) return [u > 0.25 ? dark : saddle, loc > 8 ? 0.913 : 0.664];
      if (s > 0.2) return [u > 0.81 ? grey : saddle, loc < 10 ? 0.387 : 0.624];
      if (s > -0.197) return [u > 0.2 ? grey : tan, 0.728];
      if (s > -0.52) return [u > 0.76 ? tan : fog, 0.88];
      return [u > 0.65 ? cream : fog, 1.076];
    },
  });
  for (const side of [-1, 1]) {
    g.blob(hips, grey, 0.098 * side, 0.506, -0.359, 0.069, 0.159, 0.112, 13, 7);
    g.blob(chest, tan, 0.101 * side, 0.536, 0.18, 0.053, 0.154, 0.086, 12, 7);
  }
}
function brush(g) {
  const tail = 'Tail',
    tip = 'TailTip';
  const joins = [
    [-0.415, 0.679, 0.056, tail],
    [-0.479, 0.645, 0.062, tail],
    [-0.527, 0.593, 0.078, tail],
    [-0.558, 0.519, 0.081, [tail, tip, 0.38]],
    [-0.584, 0.444, 0.083, [tail, tip, 0.756]],
    [-0.606, 0.381, 0.074, tip],
    [-0.64, 0.317, 0.063, tip],
    [-0.689, 0.268, 0.048, tip],
    [-0.734, 0.244, 0.024, tip],
    [-0.763, 0.248, 0, tip],
  ];
  g.strip(
    joins.length,
    18,
    (i, t) => {
      const [z, y, r, joint] = joins[i];
      const s = sin(t),
        c = cos(t),
        w = r * (1 + 0.135 * sin(t * 6.0 - i * 1.732));
      const dye = i > 6 ? coal : i === 6 ? dark : s > 0.451 ? saddle : s < -0.326 ? fog : grey;
      return g.point(w * c, y + w * s * 0.63, z - w * s * 0.764, dye, joint);
    },
    true,
    'end',
  );
}

function limb(g, side, fore) {
  const name = (side === 1 ? 'Left' : 'Right') + (fore ? 'Front' : 'Hind');
  const foot = name + 'Foot',
    shin = name + (fore ? 'Leg' : 'Hock'),
    knee = name + (fore ? 'Elbow' : 'Leg'),
    thigh = name + 'UpLeg';
  const x = side * (fore ? 0.09 : 0.097),
    z = fore ? 0.254 : -0.454;
  const rings = fore
    ? [
        [0.048, 0.029, 0.033, -0.004, foot, cream],
        [0.078, 0.028, 0.032, -0.012, [foot, shin, 0.793], cream],
        [0.119, 0.025, 0.034, -0.022, [shin, knee, 0.443], cream],
        [0.189, 0.024, 0.027, -0.036, knee, cream],
        [0.267, 0.028, 0.033, -0.043, knee, fog],
        [0.347, 0.043, 0.051, -0.068, knee, tan],
        [0.391, 0.048, 0.065, -0.079, [knee, thigh, 0.414], tan],
        [0.447, 0.065, 0.077, -0.055, thigh, grey],
        [0.516, 0.068, 0.087, -0.035, thigh, grey],
        [0.6, 0.058, 0.074, -0.038, [thigh, chest, 0.574], grey],
      ]
    : [
        [0.039, 0.031, 0.034, 0.005, foot, cream],
        [0.084, 0.023, 0.029, -0.004, [foot, shin, 0.63], cream],
        [0.163, 0.027, 0.028, -0.008, shin, fog],
        [0.232, 0.036, 0.047, -0.009, [shin, knee, 0.307], fog],
        [0.277, 0.039, 0.051, 0.031, knee, tan],
        [0.338, 0.051, 0.066, 0.112, knee, tan],
        [0.378, 0.06, 0.079, 0.141, [knee, thigh, 0.485], tan],
        [0.444, 0.068, 0.113, 0.107, thigh, grey],
        [0.519, 0.068, 0.116, 0.087, thigh, grey],
        [0.604, 0.054, 0.104, 0.092, [thigh, hips, 0.58], grey],
      ];
  g.strip(rings.length, 11, (i, t) => {
    const [y, w, d, off, joint, dye] = rings[i];
    return g.point(x + w * cos(t), y, z + off - d * sin(t), dye, joint, 0.87 + 0.184 * cos(t) * side);
  });
  g.blob(foot, cream, x, 0.036, z + 0.007, 0.041, 0.035, 0.047, 10, 5);
  for (let i = 0; i < 4; i++) {
    const u = i - 1.5,
      px = x + 0.022 * u,
      pz = z + 0.053 - 0.01 * u * u;
    g.blob(foot, cream, px, 0.022, pz, 0.014, 0.022, 0.026, 6, 4);
    g.tube(
      foot,
      coal,
      [
        [px, 0.017, pz + 0.019, 0.005],
        [px, 0.014, pz + 0.028, 0.004],
        [px, 0.008, pz + 0.033, 0.001],
      ],
      5,
    );
  }
}

function muzzle(g) {
  const skull = [
    [0.281, 0.877, 0, 0],
    [0.325, 0.882, 0.091, 0.088],
    [0.379, 0.886, 0.128, 0.118],
    [0.44, 0.882, 0.138, 0.124],
    [0.488, 0.872, 0.122, 0.114],
    [0.527, 0.855, 0.108, 0.094],
    [0.56, 0.838, 0.088, 0.075],
    [0.593, 0.81, 0.074, 0.055],
    [0.643, 0.794, 0.062, 0.046],
    [0.681, 0.786, 0.054, 0.041],
    [0.696, 0.785, 0.039, 0.034],
    [0.702, 0.783, 0, 0],
  ];
  g.strip(
    skull.length,
    22,
    (i, t) => {
      const [z, y, w, h] = skull[i],
        s = sin(t);
      const dye = s > 0.64 ? dark : s > 0.31 ? saddle : s > -0.171 ? (i > 5 ? tan : grey) : cream;
      return g.point(w * cos(t), y + h * s, z, dye, head, 0.951 + s * 0.118);
    },
    false,
    'start end',
  );
  // Under the lips the chin follows the jaw, including the turn.
  const chin = [
    [0.494, 0.779, 0.046, 0.034],
    [0.527, 0.769, 0.068, 0.041],
    [0.563, 0.756, 0.069, 0.038],
    [0.594, 0.747, 0.064, 0.035],
    [0.629, 0.742, 0.057, 0.033],
    [0.657, 0.743, 0.049, 0.027],
    [0.678, 0.749, 0.028, 0.019],
    [0.684, 0.753, 0, 0],
  ];
  g.strip(
    chin.length,
    24,
    (i, t) => {
      const [z, y, w, h] = chin[i];
      const s = sin(t);
      const lip = i > 1 && s > 0.15;
      return g.point(
        w * cos(t),
        y + h * s,
        z,
        lip ? 0x3d3128 : cream,
        [head, jaw, Math.min(0.9, 0.384 + i * 0.131)],
        0.842 + s * 0.141,
      );
    },
    false,
    'end',
  );
  g.blob(head, 0x221e1e, 0, 0.811, 0.683, 0.053, 0.037, 0.029, 12, 6);
  for (const side of [-1, 1]) {
    g.blob(head, 0x100e0d, 0.026 * side, 0.814, 0.706, 0.014, 0.008, 0.006, 8, 4, side * 0.62);
    g.tube(
      head,
      grey,
      [
        [side * 0.11, 0.922, 0.488, 0.01],
        [side * 0.09, 0.917, 0.514, 0.011],
        [side * 0.071, 0.911, 0.542, 0.011],
        [side * 0.047, 0.891, 0.557, 0.004],
      ],
      7,
    );
    g.eye(head, side, 0.083, 0.889, 0.54, 0.024, 0.849, 0xaa6e2b, 0.396);
    const ear = side === 1 ? 'LeftEar' : 'RightEar';
    const rows = [
      [0.065, 0.93, 0.414, 0.056, 0.048],
      [0.077, 0.968, 0.396, 0.069, 0.052],
      [0.093, 1.012, 0.384, 0.057, 0.042],
      [0.109, 1.063, 0.386, 0.037, 0.028],
      [0.12, 1.092, 0.393, 0.017, 0.014],
      [0.122, 1.099, 0.399, 0, 0],
    ];
    g.strip(
      rows.length,
      14,
      (j, t) => {
        const [dx, y, z, w, h] = rows[j],
          v = -sin(t),
          u = cos(t);
        const q = v - 0.824 * Math.max(0, v) ** 3;
        const shade = j > 3 ? dark : v > 0.289 ? (v > 0.84 ? 0x8b6858 : fog) : saddle;
        return g.point(
          dx * side + w * u * 0.886 + side * q * h * 0.422,
          y,
          z + h * q * 0.929 - side * w * u * 0.417,
          shade,
          [head, ear, Math.min(1, j * 0.343)],
        );
      },
      false,
      'end',
    );
    // Sweep the pale cheek fur back towards the outside of the ruff.
    for (let k = 0; k < 36; k++) {
      const t = k / 36,
        y = 0.925 - 0.113 * t,
        z = 0.46 + 0.048 * sin(k * 7.45);
      const off = 0.104 + 0.011 * sin(k * 0.801);
      const hue = y > 0.889 ? saddle : y > 0.828 ? tan : fog;
      const a = g.point(side * off, y, z + 0.026, hue, head);
      const b = g.point(side * off, y + 0.021, z - 0.022, hue, head);
      const c = g.point(side * (off + 0.027), y - 0.047 - 0.013 * cos(k), z - 0.052, hue, head);
      if (side === 1) g.face(b, a, c);
      else g.face(a, b, c);
    }
  }
}
export function wolf(bones) {
  const g = new Anatomy(bones);
  body(g);
  brush(g);
  muzzle(g);
  for (const side of [-1, 1]) {
    limb(g, side, true);
    limb(g, side, false);
  }
  return g.geometry();
}
