import { Quaternion, Vector3 } from 'three';
import { Anatomy } from './anatomy.mjs';
import { team, trim, slate } from './joinery.mjs';

const { cos, sin, PI } = Math;
const hips = 'Hips',
  chest = 'Chest',
  spine = 'Spine',
  neck = 'Neck',
  head = 'Head';
const shoulder = [chest, neck, 0.36];

const rings = [
  [-0.709, 0.671, 0.009, 0.025, hips],
  [-0.666, 0.683, 0.156, 0.168, hips],
  [-0.582, 0.68, 0.245, 0.253, hips],
  [-0.433, 0.672, 0.291, 0.288, hips],
  [-0.318, 0.664, 0.313, 0.281, [hips, spine, 0.394]],
  [-0.158, 0.645, 0.32, 0.284, spine],
  [0.023, 0.649, 0.305, 0.286, [spine, chest, 0.643]],
  [0.152, 0.665, 0.278, 0.27, chest],
  [0.241, 0.68, 0.234, 0.234, chest],
  [0.318, 0.698, 0.207, 0.22, shoulder],
  [0.392, 0.737, 0.179, 0.195, neck],
  [0.473, 0.765, 0.128, 0.159, [neck, head, 0.519]],
  [0.537, 0.786, 0.033, 0.044, head],
];

function wool(g) {
  // One closed fleece. Each curl displaces the actual outline. Offsetting
  // the short waves with broader folds keeps the locks from forming rows.
  const last = rings.length - 1;
  const rows = last * 5;
  const wrap = (t) => Math.min(last, Math.max(0, t));
  const span = (i, u, k) => {
    const a = rings[wrap(i - 1)][k],
      b = rings[i][k],
      c = rings[i + 1][k],
      d = rings[wrap(i + 2)][k];
    return b + u * 0.5 * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  };
  g.strip(rows + 1, 67, (j, t) => {
    const i = Math.min(last - 1, Math.floor(j / 5));
    const u = j / 5 - i;
    const z = span(i, u, 0),
      y = span(i, u, 1),
      w = span(i, u, 2),
      h = span(i, u, 3);
    const s = sin(t),
      c = cos(t);
    const a = 2.7 * sin(5 * t - 31 * z) + 1.8 * cos(8 * t + 19 * z) + 14 * t;
    const b = 1.6 * sin(4 * t + 23 * z) + 1.42 * cos(6 * t - 17 * z) + 61 * z;
    const lock = 0.36 * sin(a + b) + 0.44 * cos(a - 0.718 * b) + 0.2 * sin(29 * t - 84 * z);
    const lace = Math.cbrt(lock + 0.35);
    const puff =
      (0.02 + 0.014 * lace + 0.011 * cos(7 * t + 25 * z) + 0.008 * sin(4 * t - 9 * z)) *
      Math.min(1, w * 6, Math.max(0.04, Math.abs(z - 0.252) * 15 - 0.77));
    // Let the fleece ease between the shoulder band, throat and crown.
    const weight = (start, end) => Math.min(1, Math.max(0, (z - start) / (end - start)));
    const joint =
      z < 0.095
        ? rings[i + (u > 0.5 ? 1 : 0)][4]
        : z < 0.185
          ? [chest, neck, 0.36 * weight(0.095, 0.185)]
          : z < 0.312
            ? shoulder
            : z < 0.403
              ? [chest, neck, 0.36 + 0.64 * weight(0.312, 0.403)]
              : [neck, head, weight(0.403, 0.515)];
    const light = 0.917 + 0.155 * s + 0.068 * lace + 0.031 * sin(27 * t - 94 * z);
    return g.point((w + puff) * c, y + (h + puff) * s, z + 0.006 * lock, 0xe6dbc3, joint, light);
  });
}

function leg(g, side, fore) {
  const part = (side === 1 ? 'Left' : 'Right') + (fore ? 'Front' : 'Hind');
  const foot = part + 'Foot',
    shin = part + (fore ? 'Leg' : 'Hock'),
    knee = part + (fore ? 'Elbow' : 'Leg'),
    thigh = part + 'UpLeg';
  const x = 0.158 * side,
    z = fore ? 0.219 : -0.449;
  const tone = 0x4b3931;
  const sections = [
    [0.047, 0.034, 0.035, 0.01, foot, 0x322920],
    [0.089, 0.029, 0.033, -0.003, [foot, shin, 0.76], 0x3d322b],
    [0.166, 0.024, 0.029, fore ? -0.018 : -0.021, shin, tone],
    [0.236, 0.036, 0.04, fore ? -0.022 : -0.029, [shin, knee, 0.45], tone],
    [0.324, 0.038, 0.045, fore ? -0.026 : 0.009, knee, 0x584237],
    [0.414, 0.069, 0.073, fore ? -0.023 : 0.038, [knee, thigh, 0.422], 0xb8a583],
    [0.498, 0.078, 0.108, fore ? -0.038 : 0.02, thigh, 0xd3c29d],
    [0.605, 0.059, 0.074, fore ? -0.031 : 0.023, [thigh, fore ? chest : hips, 0.7], 0xcbb99a],
  ];
  g.strip(sections.length, 9, (j, t) => {
    const [y, w, d, off, joint, color] = sections[j];
    return g.point(x + w * cos(t), y, z + off - d * sin(t), color, joint, 0.863 + 0.162 * cos(t + 4.43));
  });
  for (const sign of [-1, 1]) {
    const toe = [
      [0, 0.019, 0.051, 0.019],
      [0.028, 0.021, 0.049, 0.017],
      [0.064, 0.017, 0.031, 0.006],
      [0.085, 0.005, 0.005, 0],
    ];
    g.strip(toe.length, 7, (j, t) => {
      const [y, w, d, off] = toe[j];
      return g.point(x + sign * 0.019 + w * cos(t), y, z + off - d * sin(t), 0x241e1c, foot);
    });
  }
}

function face(g) {
  const dark = 0x3a2b26,
    shade = 0x514137;
  const skull = [
    [0.352, 0.608, 0.119, 0.142],
    [0.432, 0.628, 0.153, 0.178],
    [0.547, 0.621, 0.149, 0.154],
    [0.614, 0.577, 0.117, 0.13],
    [0.684, 0.518, 0.086, 0.099],
    [0.747, 0.469, 0.073, 0.072],
    [0.766, 0.463, 0.059, 0.047],
    [0.781, 0.464, 0.007, 0.008],
  ];
  g.strip(skull.length, 16, (i, t) => {
    const [z, y, w, h] = skull[i];
    return g.point(w * cos(t), y + h * sin(t), z, i >= 5 ? 0x312724 : shade, head, 0.855 + 0.29 * sin(t));
  });
  g.blob(head, 0x453831, 0, 0.454, 0.689, 0.071, 0.038, 0.066);
  g.blob(head, 0x281f1d, 0, 0.481, 0.757, 0.078, 0.046, 0.024, 11, 6);
  for (const side of [-1, 1]) {
    g.blob(head, 0x120f0e, side * 0.038, 0.489, 0.779, 0.017, 0.008, 0.006, 8, 4, side * 0.46);
    // A tapered crease splits the lower lip and cheek.
    g.tube(
      head,
      0x281c1a,
      [
        [side * 0.065, 0.444, 0.678, 0.002],
        [side * 0.068, 0.441, 0.701, 0.0045],
        [side * 0.064, 0.436, 0.731, 0.004],
        [side * 0.045, 0.432, 0.755, 0.002],
      ],
      6,
    );
    g.eye(head, side, 0.107, 0.627, 0.604, 0.032, 0.577, 0x684626, 0.251);
    const ear = side === 1 ? 'LeftEar' : 'RightEar';
    const rows = [
      [0.119, 0.681, 0.535, 0.024, 0.027],
      [0.175, 0.699, 0.544, 0.047, 0.039],
      [0.228, 0.696, 0.536, 0.051, 0.032],
      [0.285, 0.667, 0.521, 0.043, 0.029],
      [0.352, 0.629, 0.498, 0.004, 0.009],
    ];
    g.strip(
      rows.length,
      12,
      (j, t) => {
        const [width, y, z, a, b] = rows[j];
        const front = sin(t);
        return g.point(
          side * width,
          y + cos(t) * a,
          z + (front - 0.69 * Math.max(front, 0) ** 4) * b,
          front > 0.49 ? 0x895d48 : dark,
          [ear, head, j ? 0.23 : 0.76],
        );
      },
      side < 0,
    );
  }
  g.blob(head, 0xdfd1b4, 0, 0.745, 0.551, 0.103, 0.042, 0.061, 10, 6);
  for (let i = 0; i < 9; i++) {
    const a = (i * PI) / 6;
    g.blob(
      head,
      0xe4d8be,
      0.109 * sin(a),
      0.746 + 0.048 * cos(a),
      0.518 + 0.034 * sin(a * 5.4),
      0.069,
      0.047,
      0.063,
      8,
      5,
    );
  }
}

function collar(g) {
  const rows = [
    [0.191, 0.678, 0.243, 0.244, slate],
    [0.203, 0.68, 0.275, 0.276, trim],
    [0.215, 0.682, 0.274, 0.274, team],
    [0.279, 0.692, 0.247, 0.251, team],
    [0.29, 0.695, 0.244, 0.248, trim],
    [0.304, 0.699, 0.203, 0.206, slate],
  ];
  g.strip(rows.length, 32, (i, t) => {
    const [z, y, w, h, dye] = rows[i];
    return g.point(w * cos(t), y + h * sin(t), z, dye, shoulder);
  });
  const gold = 0xab762d;
  g.tube(
    shoulder,
    gold,
    [
      [0, 0.369, 0.303, 0.038],
      [0, 0.38, 0.303, 0.042],
      [0, 0.422, 0.303, 0.023],
      [0, 0.442, 0.303, 0.012],
      [0, 0.462, 0.279, 0.009],
    ],
    10,
  );
  g.blob(shoulder, 0x443127, 0, 0.367, 0.303, 0.013, 0.014, 0.012, 6, 4);
}
export function sheep(bones) {
  const g = new Anatomy(bones);
  wool(g);
  for (const side of [-1, 1]) {
    leg(g, side, true);
    leg(g, side, false);
  }
  face(g);
  collar(g);
  g.tube(
    'Tail',
    0xb7a88b,
    [
      [0, 0.79, -0.642, 0.068],
      [0, 0.721, -0.703, 0.076],
      [0, 0.588, -0.76, 0.058],
      [0, 0.492, -0.74, 0.009],
    ],
    10,
  );
  return g.geometry();
}

// The motion source lengthens the neck to raise a much shorter head.
// Retain its cadence and bob but keep this longer muzzle below the eyes.
export function sheepWalk(clip) {
  const walk = clip.clone();
  const lateral = new Vector3(1, 0, 0);
  const current = new Quaternion();
  for (const { name, values } of walk.tracks) {
    if (name === 'Neck.position') {
      for (let i = 1; i < values.length; i += 3) values[i] -= 0.152;
    } else if (name === 'Neck.quaternion' || name === 'Head.quaternion') {
      const adjust = new Quaternion().setFromAxisAngle(lateral, name === 'Neck.quaternion' ? 0.509 : 0.236);
      for (let i = 0; i < values.length; i += 4) current.fromArray(values, i).multiply(adjust).toArray(values, i);
    }
  }
  return walk;
}
