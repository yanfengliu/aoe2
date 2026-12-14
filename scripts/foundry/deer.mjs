import { ruff } from './coat.mjs';
import { Anatomy } from './anatomy.mjs';
import { antlers } from './antlers.mjs';

const { sin, cos, PI } = Math;
const hips = 'Hips',
  spine = 'Spine',
  chest = 'Chest',
  neck = 'Neck',
  head = 'Head';
const flank = 0xa26538,
  gold = 0xb37a43,
  brown = 0x75452d,
  shadow = 0x4e3023,
  cream = 0xd8c19a,
  ink = 0x211b19;
const rings = [
  [-0.672, 0.923, 0, 0, 0, hips],
  [-0.627, 0.922, 0.137, 0.148, 0, hips],
  [-0.56, 0.918, 0.191, 0.201, 0, hips],
  [-0.486, 0.902, 0.218, 0.232, 0, hips],
  [-0.412, 0.898, 0.227, 0.235, 0, hips],
  [-0.303, 0.904, 0.223, 0.215, 0, [hips, spine, 0.296]],
  [-0.2, 0.906, 0.214, 0.202, 0, [hips, spine, 0.676]],
  [-0.091, 0.891, 0.227, 0.22, 0, spine],
  [0.027, 0.882, 0.239, 0.246, 0, [spine, chest, 0.256]],
  [0.116, 0.883, 0.236, 0.258, 0, [spine, chest, 0.597]],
  [0.207, 0.891, 0.224, 0.263, 0.027, chest],
  [0.267, 0.919, 0.217, 0.246, 0.249, chest],
  [0.316, 0.964, 0.196, 0.223, 0.541, chest],
  [0.349, 1.033, 0.169, 0.191, 0.915, [chest, neck, 0.351]],
  [0.361, 1.109, 0.147, 0.171, 1.305, [chest, neck, 0.74]],
  [0.37, 1.196, 0.132, 0.149, 1.441, neck],
  [0.385, 1.279, 0.117, 0.129, 1.372, neck],
  [0.403, 1.353, 0.11, 0.118, 1.309, neck],
  [0.417, 1.431, 0.099, 0.111, 1.297, [neck, head, 0.264]],
  [0.418, 1.505, 0.089, 0.099, 1.473, [neck, head, 0.764]],
  [0.411, 1.579, 0.06, 0.07, 1.564, head],
];
function coat(g) {
  g.strip(
    rings.length,
    34,
    (i, t) => {
      const [z, y, w, h, pitch, joint] = rings[i];
      const s = sin(t),
        c = cos(t),
        collar = i >= 12;
      const pale = s < -(collar ? 0.69 : 0.715);
      const rump = i < 4 && s < 0.48 && s > -0.89 && Math.abs(c) < 1.41 - i * 0.276;
      const dorsal = s > 0.944;
      let hue = collar ? (i > 17 ? brown : 0x835236) : s > 0 ? flank : gold;
      if (pale || rump) hue = i > 9 && i < 16 ? 0xa57a50 : cream;
      if (dorsal) hue = collar ? 0x533423 : 0x7b4b2c;
      const ripple = sin(6 * t + i * 0.69) * 0.026 + cos(t * 9 - i * 2.4) * 0.016;
      const bias = i === 10 || i === 3 ? 0.031 : 0;
      return g.point(
        w * c * (1 + ripple + bias),
        y + h * s * cos(pitch),
        z - h * s * sin(pitch),
        hue,
        joint,
        0.911 + 0.152 * s + ripple,
      );
    },
    false,
    'start',
  );
  // Crown of the shoulder, haunches and windblown ruff.
  for (const side of [-1, 1]) {
    g.blob(chest, flank, 0.133 * side, 0.864, 0.216, 0.108, 0.229, 0.142, 13, 8, -side * 0.083);
    g.blob(hips, flank, 0.137 * side, 0.877, -0.44, 0.108, 0.223, 0.159, 13, 8, side * 0.078);
  }
  ruff(g, rings, {
    start: 12.18,
    end: 18.74,
    count: 1072,
    seed: 3363,
    width: 0.012,
    length: 0.073,
    reach: 0.035,
    tint: (j, s, c, k) => {
      if (s < -0.64) return [k > 0.35 ? 0xa57c54 : 0xb28a5e, 0.81 + 0.213 * Math.abs(s)];
      if (s > 0.546) return [k > 0.45 ? 0x693e26 : 0x74442a, 0.82];
      return [k > 0.66 ? 0x78492e : 0x804f35, 0.61];
    },
  });
  const tail = 'Tail',
    end = 'TailTip';
  const tuft = [
    [0, 1.066, -0.587, 0.048, 0.061, tail, brown],
    [0, 1.032, -0.668, 0.063, 0.052, tail, flank],
    [0, 0.971, -0.718, 0.064, 0.047, [tail, end, 0.43], cream],
    [0, 0.901, -0.734, 0.046, 0.034, end, cream],
    [0, 0.843, -0.747, 0.004, 0.006, end, cream],
  ];
  g.tube(tail, flank, tuft, 13);
}

function leg(g, side, fore) {
  const prefix = (side > 0 ? 'Left' : 'Right') + (fore ? 'Front' : 'Hind');
  const foot = prefix + 'Foot',
    shin = prefix + (fore ? 'Leg' : 'Hock'),
    knee = prefix + (fore ? 'Elbow' : 'Leg'),
    upper = prefix + 'UpLeg';
  const x = side * (fore ? 0.145 : 0.158);
  const p = fore ? 0.247 : -0.477;
  const frames = fore
    ? [
        [0, 0.058, 0.032, 0.035, foot, shadow],
        [-0.009, 0.104, 0.028, 0.03, foot, brown],
        [-0.024, 0.154, 0.027, 0.029, [foot, shin, 0.764], brown],
        [-0.021, 0.26, 0.023, 0.027, shin, flank],
        [-0.019, 0.342, 0.026, 0.031, shin, flank],
        [-0.013, 0.391, 0.036, 0.045, [shin, knee, 0.616], gold],
        [-0.005, 0.467, 0.032, 0.043, knee, flank],
        [0.002, 0.563, 0.048, 0.062, knee, flank],
        [-0.002, 0.655, 0.062, 0.079, [knee, upper, 0.598], gold],
        [-0.01, 0.731, 0.071, 0.099, upper, gold],
        [-0.018, 0.875, 0.059, 0.092, [upper, chest, 0.621], flank],
      ]
    : [
        [0, 0.068, 0.035, 0.037, foot, shadow],
        [-0.007, 0.107, 0.029, 0.031, foot, brown],
        [-0.024, 0.16, 0.025, 0.031, [foot, shin, 0.731], flank],
        [-0.036, 0.266, 0.024, 0.027, shin, flank],
        [-0.046, 0.355, 0.031, 0.033, shin, brown],
        [-0.042, 0.392, 0.039, 0.047, [shin, knee, 0.451], brown],
        [-0.018, 0.428, 0.039, 0.045, knee, flank],
        [0.038, 0.515, 0.051, 0.067, knee, gold],
        [0.067, 0.599, 0.059, 0.083, [knee, upper, 0.604], gold],
        [0.069, 0.663, 0.079, 0.117, upper, gold],
        [0.043, 0.748, 0.087, 0.143, upper, flank],
        [0.044, 0.891, 0.078, 0.114, [upper, hips, 0.58], flank],
      ];
  g.strip(frames.length, 12, (i, t) => {
    const [off, y, w, d, joint, dye] = frames[i];
    return g.point(x + w * cos(t), y, p + off - d * sin(t), dye, joint, 0.93 + 0.146 * side * cos(t));
  });
  for (const sign of [-1, 1]) {
    const hoof = [
      [0, 0.019, 0.053, 0.024],
      [0.021, 0.023, 0.052, 0.025],
      [0.05, 0.019, 0.037, 0.01],
      [0.073, 0.014, 0.028, 0.002],
      [0.098, 0.003, 0.008, 0],
    ];
    g.strip(hoof.length, 8, (i, t) => {
      const [y, w, d, dz] = hoof[i];
      return g.point(x + sign * (0.02 - y * 0.114) + w * cos(t), y, p + dz - d * sin(t), i < 2 ? ink : 0x392c24, foot);
    });
  }
}

function face(g) {
  const muzzle = [
    [0.277, 1.522, 0, 0],
    [0.323, 1.539, 0.095, 0.106],
    [0.388, 1.544, 0.126, 0.146],
    [0.442, 1.541, 0.137, 0.142],
    [0.503, 1.522, 0.119, 0.123],
    [0.546, 1.496, 0.096, 0.106],
    [0.602, 1.456, 0.07, 0.086],
    [0.661, 1.427, 0.066, 0.069],
    [0.694, 1.42, 0.06, 0.055],
    [0.712, 1.417, 0.035, 0.04],
    [0.719, 1.417, 0, 0],
  ];
  g.strip(
    muzzle.length,
    22,
    (i, t) => {
      const [z, y, w, h] = muzzle[i];
      const s = sin(t),
        c = cos(t);
      const hue = i > 7 && s > 0.03 ? ink : s < -0.59 ? cream : s > 0.685 ? brown : i > 5 ? 0x97623a : flank;
      return g.point(w * c, y + h * s, z, hue, head, 0.949 + 0.114 * s);
    },
    false,
    'start end',
  );
  g.blob(head, 0x231e1b, 0, 1.445, 0.695, 0.072, 0.042, 0.036, 13, 7);
  g.blob(head, cream, 0, 1.387, 0.634, 0.059, 0.034, 0.068, 10, 6);
  for (const side of [-1, 1]) {
    const ear = side > 0 ? 'LeftEar' : 'RightEar';
    const shell = [
      [0.076, 1.584, 0.39, 0.037, 0.032],
      [0.12, 1.613, 0.377, 0.057, 0.046],
      [0.157, 1.644, 0.364, 0.072, 0.046],
      [0.206, 1.684, 0.341, 0.062, 0.037],
      [0.248, 1.725, 0.311, 0.034, 0.024],
      [0.269, 1.749, 0.28, 0.003, 0.003],
    ];
    g.strip(
      shell.length,
      16,
      (i, t) => {
        const [off, y, z, a, b] = shell[i];
        const dark = sin(t);
        const hue = dark > 0.27 ? (dark > 0.79 ? 0x956950 : 0xccaf89) : i === 4 ? brown : flank;
        return g.point(
          side * (off - 0.496 * a * cos(t)),
          y + 0.769 * a * cos(t),
          z + b * (dark - 0.887 * Math.max(0, dark) ** 3),
          hue,
          [head, ear, Math.min(0.936, i * 0.473)],
        );
      },
      side < 0,
    );
    g.blob(head, 0x0e0e0e, side * 0.041, 1.446, 0.722, 0.018, 0.011, 0.007, 8, 5, side * 0.616);
    g.tube(
      head,
      shadow,
      [
        [side * 0.049, 1.398, 0.669, 0.004],
        [side * 0.064, 1.395, 0.654, 0.006],
        [side * 0.071, 1.394, 0.617, 0.003],
        [side * 0.057, 1.409, 0.582, 0.001],
      ],
      6,
    );
    // Edges of the socket sit against a warm, pale eyebrow.
    g.tube(
      head,
      0xbf925b,
      [
        [side * 0.13, 1.552, 0.429, 0.009],
        [side * 0.121, 1.578, 0.462, 0.016],
        [side * 0.108, 1.574, 0.497, 0.015],
        [side * 0.091, 1.561, 0.531, 0.006],
      ],
      8,
    );
    g.eye(head, side, 0.119, 1.539, 0.481, 0.032, 0.486, 0x663914, 0.373);
  }
}
export function stag(bones) {
  const g = new Anatomy(bones);
  coat(g);
  for (const side of [-1, 1]) {
    leg(g, side, true);
    leg(g, side, false);
  }
  face(g);
  antlers(g);
  return g.geometry();
}
