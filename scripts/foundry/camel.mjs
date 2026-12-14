import { camelSeat } from './caravan.mjs';
import { mounts } from './saddlery.mjs';
import { recipe } from './studio.mjs';
import { ruff } from './coat.mjs';
const { sin, cos } = Math;
const hips = 'Hips',
  spine = 'Spine',
  chest = 'Chest',
  neck = 'Neck',
  head = 'Head';
const buff = 0xc4955d,
  sand = 0xd6af77,
  ginger = 0xa66e39,
  shadow = 0x885331,
  cream = 0xe3c89b;
function barrel(g, donor) {
  // Retain the long S curve of the dromedary. Let the base
  // follow the breast while the poll turns with the head.
  const guide = donor.getObjectByName('CamelNeck').getObjectByProperty('isMesh', true);
  const path = guide.geometry.parameters.path.getPoints(11).map((p) => p.applyMatrix4(guide.matrixWorld));
  const arc = path.map((p, i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(11, i + 1)],
      f = i / 11;
    const pitch = Math.atan2((b.y - a.y) * 1.062, (b.z - a.z) * 1.05);
    const bone = i > 9 ? [neck, head, (i - 9) * 0.4] : i > 4 ? neck : [chest, neck, 0.2 * i];
    return [
      0.296 + (p.z - path[0].z) * 1.05,
      1.469 + (p.y - path[0].y) * 1.062,
      0.114 + 0.112 * (1 - f) ** 2,
      0.124 + 0.133 * (1 - f) ** 2,
      pitch,
      bone,
    ];
  });
  const rings = [
    [-1.358, 1.531, 0, 0, 0, hips],
    [-1.311, 1.529, 0.177, 0.192, 0, hips],
    [-1.193, 1.528, 0.29, 0.307, 0, hips],
    [-1.04, 1.52, 0.36, 0.373, 0, hips],
    [-0.937, 1.512, 0.373, 0.383, 0, [hips, spine, 0.36]],
    [-0.846, 1.5, 0.378, 0.398, 0, [hips, spine, 0.56]],
    [-0.764, 1.481, 0.38, 0.404, 0, [hips, spine, 0.7]],
    [-0.685, 1.477, 0.38, 0.405, 0, [hips, spine, 0.804]],
    [-0.597, 1.475, 0.384, 0.405, 0, [hips, spine, 0.916]],
    [-0.487, 1.473, 0.389, 0.418, 0, spine],
    [-0.293, 1.466, 0.398, 0.426, 0, spine],
    [-0.131, 1.468, 0.392, 0.437, 0, [spine, chest, 0.23]],
    [-0.009, 1.486, 0.367, 0.42, 0, [spine, chest, 0.61]],
    [0.108, 1.497, 0.324, 0.389, -0.041, chest],
    [0.207, 1.486, 0.268, 0.326, -0.162, chest],
    ...arc,
    [1.009, 2.218, 0, 0, 0.764, head],
  ];
  g.strip(
    rings.length,
    20,
    (j, t) => {
      const [z, y, w, h, pitch, bone] = rings[j],
        u = cos(t),
        v = sin(t);
      const tone = v < -0.52 ? sand : v > 0.784 ? ginger : buff;
      const hump = 0.354 * Math.max(0, v) ** 1.71 * Math.exp(-(((z + 0.733) * 4.124) ** 2));
      const weight = 0.951 + 0.138 * v + 0.049 * sin(j * 2.36 + t * 5);
      return g.point(
        w * u * (1 - 0.101 * v + 0.024 * sin(6 * t + j * 0.32)),
        y + h * v * cos(pitch) + hump,
        z - h * v * sin(pitch),
        tone,
        bone,
        weight,
      );
    },
    false,
    'start end',
  );
  ruff(g, rings, {
    start: 16.015,
    end: 25.143,
    count: 861,
    seed: 727,
    width: 0.016,
    length: 0.105,
    reach: 0.033,
    tint: (i, v, u, k) =>
      v < -0.48
        ? [k > 0.48 ? buff : 0xb37c46, 0.89]
        : v > 0.56
          ? [k > 0.54 ? 0x946033 : ginger, 0.84]
          : k > 0.79
            ? [buff, 0.466]
            : null,
  });
}

function leg(g, side, front) {
  const key = (side > 0 ? 'Left' : 'Right') + (front ? 'Front' : 'Hind');
  const up = key + 'UpLeg',
    calf = key + 'Leg',
    hock = key + 'Hock',
    foot = key + 'Foot';
  const elbow = key + 'Elbow';
  const end = front ? calf : hock;
  const x = front ? 0.235 : 0.251,
    z = front ? 0.014 : -1.26;
  const sole = 0x4f392b,
    knee = 0x97603a;
  const rows = [
    [x, 0.036, z - 0.012, 0.051, 0.072, foot, sole],
    [x, 0.082, z - 0.019, 0.072, 0.087, foot, shadow],
    [x, 0.114, z - 0.021, 0.061, 0.069, foot, ginger],
    [x, 0.157, z - 0.017, 0.062, 0.068, [foot, end, 0.38], buff],
    [x, 0.198, z - 0.021, 0.057, 0.065, end, sand],
    [x, 0.249, z - 0.008, 0.046, 0.047, end, buff],
    [x, 0.459, z - 0.006, 0.041, 0.048, end, buff],
  ];
  if (front)
    rows.push(
      [0.235, 0.537, 0.003, 0.052, 0.061, calf, buff],
      [0.238, 0.58, 0.004, 0.069, 0.078, calf, ginger],
      [0.239, 0.617, 0.002, 0.072, 0.079, [calf, elbow, 0.56], knee],
      [0.237, 0.652, 0, 0.061, 0.07, elbow, ginger],
      [0.236, 0.713, -0.006, 0.051, 0.058, elbow, buff],
      [0.235, 0.81, -0.013, 0.053, 0.073, elbow, buff],
      [0.232, 0.989, -0.022, 0.075, 0.107, elbow, sand],
      [0.227, 1.097, -0.026, 0.104, 0.133, [elbow, up, 0.34], buff],
      [0.218, 1.2, 0.061, 0.132, 0.168, up, buff],
      [0.209, 1.36, 0.094, 0.154, 0.185, [up, chest, 0.23], buff],
      [0.196, 1.523, 0.08, 0.149, 0.188, [up, chest, 0.49], buff],
      [0.177, 1.695, 0.037, 0.124, 0.13, [up, chest, 0.856], buff],
      [0.151, 1.817, -0.046, 0, 0, chest, ginger],
    );
  else
    rows.push(
      [0.251, 0.583, -1.256, 0.052, 0.063, hock, buff],
      [0.253, 0.654, -1.263, 0.067, 0.077, [hock, calf, 0.38], ginger],
      [0.254, 0.702, -1.254, 0.073, 0.092, [hock, calf, 0.7], knee],
      [0.254, 0.778, -1.188, 0.067, 0.104, calf, buff],
      [0.256, 0.926, -1.106, 0.086, 0.127, calf, buff],
      [0.261, 1.052, -1.038, 0.11, 0.164, calf, buff],
      [0.255, 1.142, -1.006, 0.126, 0.189, [calf, up, 0.51], sand],
      [0.236, 1.244, -1.03, 0.149, 0.224, up, buff],
      [0.213, 1.37, -1.062, 0.167, 0.254, [up, hips, 0.21], buff],
      [0.199, 1.528, -1.035, 0.183, 0.273, [up, hips, 0.42], buff],
      [0.164, 1.695, -1.043, 0.148, 0.178, [up, hips, 0.8], buff],
      [0.15, 1.84, -1.055, 0, 0, hips, ginger],
    );
  g.strip(
    rows.length,
    11,
    (j, t) => {
      const [cx, y, cz, w, h, bone, col] = rows[j];
      return g.point(
        cx * side + w * sin(t),
        y,
        cz + h * cos(t),
        col,
        bone,
        0.95 + 0.076 * cos(t) + 0.076 * sin(t * 3 + j * 0.52),
      );
    },
    false,
    'end',
  );
  for (const digit of [-1, 1]) {
    const toe = [
      [0, 0, 0.034, 0, 0, sole],
      [0.003, 0.003, 0.036, 0.059, 0.134, sole],
      [0.018, 0.005, 0.036, 0.061, 0.136, sole],
      [0.052, 0.009, 0.033, 0.059, 0.132, knee],
      [0.082, 0.008, 0.016, 0.054, 0.103, ginger],
      [0.125, 0, 0, 0, 0, buff],
    ];
    g.strip(
      toe.length,
      10,
      (j, t) => {
        const [y, d, f, w, h, c] = toe[j];
        return g.point(x * side + digit * (0.037 + d + 0.017 * cos(t)) + w * sin(t), y, z + f + h * cos(t), c, foot);
      },
      false,
      'start end',
    );
    g.blob(foot, 0xc8ad82, x * side + digit * 0.058, 0.059, z + 0.153, 0.031, 0.026, 0.024, 7, 4);
  }
}

function muzzle(g) {
  const black = 0x302018,
    lip = 0x76533b;
  const profile = [
    [0.82, 2.164, 0, 0],
    [0.875, 2.173, 0.094, 0.093],
    [0.949, 2.173, 0.141, 0.144],
    [1.027, 2.161, 0.158, 0.157],
    [1.089, 2.147, 0.147, 0.148],
    [1.152, 2.125, 0.123, 0.122],
    [1.211, 2.104, 0.116, 0.109],
    [1.285, 2.092, 0.112, 0.114],
    [1.361, 2.078, 0.121, 0.111],
    [1.412, 2.054, 0.112, 0.096],
    [1.451, 2.033, 0.085, 0.084],
    [1.467, 2.026, 0, 0],
  ];
  g.strip(
    profile.length,
    18,
    (i, t) => {
      const [z, y, w, h] = profile[i],
        v = sin(t);
      const tint = i >= 9 ? (v < 0 ? lip : ginger) : v < -0.494 ? cream : v > 0.76 ? ginger : sand;
      return g.point(
        w * cos(t) * (1 - 0.081 * v),
        y + h * v,
        z + h * v * 0.164,
        tint,
        head,
        0.989 + 0.143 * v + 0.041 * sin(4 * t + i),
      );
    },
    false,
    'start end',
  );
  g.tube(
    head,
    sand,
    [
      [0, 2.031, 1.098, 0.071],
      [0, 1.997, 1.199, 0.078, 0.037],
      [0, 1.972, 1.314, 0.088, 0.043],
      [0, 1.951, 1.392, 0.085, 0.042],
      [0, 1.951, 1.451, 0.064, 0.018],
    ],
    10,
  );
  for (const s of [-1, 1]) {
    g.eye(head, s, 0.146, 2.183, 1.083, 0.031, 0.364, 0x8b5024, 0.41);
    g.tube(
      head,
      ginger,
      [
        [s * 0.151, 2.176, 1.019, 0.009],
        [s * 0.154, 2.208, 1.044, 0.017],
        [s * 0.141, 2.214, 1.095, 0.017],
        [s * 0.127, 2.196, 1.139, 0.009],
      ],
      7,
    );
    for (let i = 0; i < 6; i++) {
      const v = (i - 2.5) * 0.008;
      g.tube(
        head,
        black,
        [
          [s * 0.151, 2.194, 1.086 + v, 0.003],
          [s * 0.176, 2.207 - v * 0.132, 1.076 + v * 1.36, 0.0006],
        ],
        4,
      );
    }
    const key = s > 0 ? 'LeftEar' : 'RightEar';
    let ear = [
      [0.093, 2.208, 0.975, 0.038, 0.026],
      [0.134, 2.257, 0.945, 0.056, 0.036],
      [0.155, 2.311, 0.924, 0.052, 0.027],
      [0.169, 2.347, 0.924, 0.031, 0.02],
      [0.171, 2.358, 0.929, 0, 0],
    ];
    g.strip(
      ear.length,
      12,
      (j, t) => {
        const [x, y, z, w, h] = ear[j],
          v = cos(t);
        return g.point(
          s * x + w * sin(t),
          y,
          z + h * (v - 1.31 * Math.max(0, v) ** 3),
          v > 0.42 ? shadow : j > 2 ? ginger : sand,
          [head, key, Math.min(1, j * 0.52)],
        );
      },
      false,
      'end',
    );
    g.blob(head, lip, s * 0.043, 1.995, 1.432, 0.056, 0.043, 0.066, 10, 5);
    g.tube(
      head,
      black,
      [
        [s * 0.055, 2.045, 1.466, 0.003],
        [s * 0.081, 2.071, 1.439, 0.008],
        [s * 0.103, 2.087, 1.407, 0.011],
        [s * 0.1, 2.115, 1.382, 0.004],
      ],
      6,
    );
    g.tube(
      head,
      shadow,
      [
        [s * 0.058, 1.954, 1.453, 0.005],
        [s * 0.088, 1.962, 1.402, 0.006],
        [s * 0.094, 1.997, 1.325, 0.002],
      ],
      5,
    );
  }
}

// The central hair follows both tail hinges. Outer locks taper
// around the long tuft instead of closing in a single point.
function tail(g, donor) {
  const guide = donor.getObjectByName('CamelBody').children.find((c) => c.geometry?.type === 'TubeGeometry');
  const path = guide.geometry.parameters.path.getPoints(6).map((v) => v.applyMatrix4(guide.matrixWorld));
  const rows = path.map((p, i) => {
    const f = i / 6;
    return [
      0.151 * f + 0.025 * sin(f * 3.14),
      1.732 + (p.y - path[0].y) * 1.85,
      -1.218 + (p.z - path[0].z) * 1.687 - 0.078 * sin(f * 3.14),
      0.043 - 0.017 * f,
      0.05 - 0.022 * f,
      ['Tail', 'TailTip', Math.min(1, f * 1.44)],
      f < 0.57 ? ginger : shadow,
    ];
  });
  g.tube('Tail', ginger, rows, 8);
  for (let k = 0; k < 13; k++) {
    const x = 0.033 * cos(k * 2.4),
      z = -1.46 + 0.031 * sin(k * 2.4);
    g.tube(
      'TailTip',
      k % 3 ? shadow : ginger,
      [
        [0.13, 1.326, -1.446, 0.008],
        [0.151 + x, 1.177, z, 0.025],
        [0.162 + x, 1.033, z - 0.03, 0.021],
        [0.166 + x, 0.896 + 0.065 * sin(1.072 * k), z - 0.09, 0.001],
      ],
      4,
    );
  }
}
export function camel(bones) {
  const gear = mounts(bones, {
    center: [0, 2.049, -0.283],
    left: [0.467, 1.32, 0.046],
    right: [-0.477, 1.33, 0.048],
    reins: [0.227, 2.419, 0.149],
  });
  const { g, seat, finishes, finish } = gear;
  const donor = recipe('dromedary-desert-camel');
  donor.updateMatrixWorld(true);
  finish('fur', () => {
    barrel(g, donor);
    muzzle(g);
    for (const s of [-1, 1]) {
      leg(g, s, true);
      leg(g, s, false);
    }
    tail(g, donor);
  });
  camelSeat(gear);
  const out = g.geometry();
  out.userData = { finishes, saddle: seat };
  return out;
}
