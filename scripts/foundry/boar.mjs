import { Anatomy } from './anatomy.mjs';

// A low sloping forehead extends from the high shoulder to the nose.
// Sections follow the longitudinal axis of the studio skeleton.
const head = 'Head',
  neck = 'Neck',
  hips = 'Hips',
  chest = 'Chest',
  spine = 'Spine';
const sections = [
  [-0.687, 0.706, 0.711, 0.004, hips],
  [-0.659, 0.537, 0.816, 0.132, hips],
  [-0.588, 0.468, 0.873, 0.223, hips],
  [-0.477, 0.38, 0.916, 0.271, hips],
  [-0.354, 0.328, 0.924, 0.285, hips],
  [-0.243, 0.332, 0.922, 0.272, [hips, spine, 0.44]],
  [-0.117, 0.316, 0.94, 0.281, spine],
  [-0.019, 0.284, 0.964, 0.31, [spine, chest, 0.34]],
  [0.088, 0.271, 1.013, 0.324, chest],
  [0.191, 0.288, 1.041, 0.33, chest],
  [0.282, 0.317, 1.006, 0.303, [chest, neck, 0.28]],
  [0.368, 0.39, 0.945, 0.26, [neck, chest, 0.26]],
  [0.448, 0.42, 0.889, 0.218, [neck, head, 0.66]],
  [0.531, 0.397, 0.82, 0.182, head],
  [0.609, 0.398, 0.743, 0.151, head],
  [0.681, 0.401, 0.67, 0.121, head],
  [0.768, 0.407, 0.614, 0.105, head],
  [0.866, 0.426, 0.584, 0.111, head],
  [0.88, 0.451, 0.579, 0.084, head],
  [0.881, 0.51, 0.512, 0.002, head],
];

const { sin, cos } = Math;
function body(g) {
  g.strip(sections.length, 24, (j, t) => {
    const [z, lo, hi, w, joint] = sections[j];
    const q = sin(t);
    const x = cos(t) * w * (1 - 0.144 * q);
    const down = Math.max(0, q) ** 9 * 0.066 * Math.exp(-((z - 0.11) ** 2) * 7.35);
    const y = lo + (hi - lo) * (0.5 + 0.5 * q) + down;
    const flank = j < 15 ? 0x625044 : 0x473934;
    const tint = q < -0.28 ? 0x443832 : q > 0.72 ? 0x41342d : flank;
    return g.point(x, y, z, tint, joint, 0.893 + 0.153 * q + 0.053 * cos(81 * t + 3 * j));
  });
}

function leg(g, side, front) {
  const kind = (side === 1 ? 'Left' : 'Right') + (front ? 'Front' : 'Hind');
  const foot = kind + 'Foot',
    shin = kind + (front ? 'Leg' : 'Hock'),
    knee = kind + (front ? 'Elbow' : 'Leg'),
    arm = kind + 'UpLeg';
  const x = side * (front ? 0.219 : 0.213),
    z = front ? 0.166 : -0.372;
  const dark = 0x302826;
  const rows = [
    [0.041, 0.046, 0.053, 0.012, foot, dark],
    [0.083, 0.04, 0.049, -0.001, [foot, shin, 0.53], dark],
    [0.104, 0.039, 0.042, -0.004, [foot, shin, 0.82], 0x392b27],
    [0.144, 0.041, 0.046, front ? -0.014 : -0.011, [shin, knee, 0.426], 0x3b2e28],
    [0.196, 0.046, 0.05, front ? -0.022 : -0.009, [shin, knee, 0.84], 0x43352d],
    [0.275, 0.065, 0.071, front ? -0.028 : 0.009, [knee, arm, 0.16], 0x4a3931],
    [0.35, 0.074, 0.097, front ? -0.034 : 0.044, [knee, arm, 0.61], 0x4d3d33],
    [0.45, 0.089, 0.135, front ? -0.016 : 0.034, arm, 0x524136],
    [0.579, 0.098, 0.156, 0.006, [arm, front ? chest : hips, 0.28], 0x5e4c3f],
    [0.734, 0.095, 0.138, front ? 0.029 : -0.013, front ? chest : hips, 0x655040],
    [0.812, 0.019, 0.027, 0, front ? chest : hips, 0x604b3c],
  ];
  g.strip(rows.length, 12, (j, t) => {
    const [y, w, d, off, joint, tint] = rows[j];
    const center = x * (j < 6 ? 1 : 1 - (j - 6) * 0.133);
    return g.point(center + cos(t) * w, y, z + off - sin(t) * d, tint, joint);
  });
  for (const sign of [-1, 1]) {
    const soles = [
      [0, 0.024, 0.063, 0.03],
      [0.014, 0.025, 0.069, 0.032],
      [0.039, 0.023, 0.059, 0.026],
      [0.068, 0.021, 0.039, 0.015],
      [0.087, 0.011, 0.018, 0.012],
    ];
    g.strip(soles.length, 9, (j, t) => {
      const [y, w, d, off] = soles[j];
      return g.point(x + sign * 0.025 + cos(t) * w, y, z + off - sin(t) * d, j ? 0x2f2723 : 0x15100f, foot);
    });
  }
}

function features(g, side) {
  const ear = side === 1 ? 'LeftEar' : 'RightEar';
  const brow = 0x3a2e28;
  // One continuous cupped pinna. The inner rim shares its boundary
  // with the darker outside so no patch can poke through the tip.
  const sections = [
    [0.139, 0.743, 0.419, 0.049, 0.049],
    [0.161, 0.784, 0.44, 0.066, 0.056],
    [0.187, 0.836, 0.428, 0.077, 0.041],
    [0.218, 0.881, 0.426, 0.064, 0.034],
    [0.251, 0.922, 0.413, 0.049, 0.025],
    [0.291, 0.968, 0.395, 0.022, 0.014],
    [0.309, 0.998, 0.383, 0.001, 0.001],
  ];
  g.strip(sections.length, 16, (j, t, i) => {
    const [cx, y, z, w, d] = sections[j];
    const ridge = -sin(t);
    const front = Math.max(0, ridge);
    const bound = [ear, head, j < 2 ? 0.75 : 0.31];
    const pigment = j >= 2 && j < 5 && ridge > 0.79 ? 0x815745 : ridge > 0.59 ? 0x594237 : brow;
    const fold = d * (ridge - 0.669 * front ** 5);
    return g.point(
      side * cx + cos(t) * w,
      y - 0.337 * side * w * cos(t),
      z + fold,
      pigment,
      bound,
      0.756 + j * 0.069 + (i % 3) * 0.038,
    );
  });
  g.blob(head, 0x4b3931, side * 0.105, 0.666, 0.574, 0.034, 0.031, 0.051, 12, 7, side * 0.096);
  g.blob(head, 0x181614, side * 0.118, 0.658, 0.596, 0.021, 0.016, 0.023);
  g.blob(head, 0x875627, side * 0.131, 0.658, 0.602, 0.008, 0.011, 0.015);
  g.blob(head, 0x161210, side * 0.135, 0.658, 0.603, 0.007, 0.01, 0.012);
  g.blob(head, 0xf9dbb3, side * 0.141, 0.664, 0.608, 0.0028, 0.0028, 0.004, 6, 4);
  g.blob(head, 0x161315, side * 0.051, 0.519, 0.916, 0.019, 0.032, 0.009, 9, 5, -side * 0.276);
  g.tube(
    head,
    0xe0c194,
    [
      [side * 0.092, 0.403, 0.702, 0.044],
      [side * 0.131, 0.433, 0.731, 0.035],
      [side * 0.166, 0.476, 0.736, 0.026],
      [side * 0.182, 0.53, 0.724, 0.016, 0.016, head, 0xffedce],
      [side * 0.18, 0.562, 0.702, 0.002],
    ],
    9,
  );
}

export function wildBoar(bones) {
  const g = new Anatomy(bones);
  body(g);
  pelt(g);
  g.blob(head, 0x503832, 0, 0.512, 0.883, 0.119, 0.092, 0.039, 15, 9);
  g.blob(head, 0x392d28, 0, 0.41, 0.682, 0.114, 0.062, 0.174);
  for (const side of [-1, 1]) {
    leg(g, side, true);
    leg(g, side, false);
    features(g, side);
  }
  g.tube('Tail', 0x40332b, [
    [0, 0.796, -0.605, 0.028],
    [0.026, 0.708, -0.696, 0.021],
    [0.072, 0.568, -0.71, 0.014],
    [0.097, 0.476, -0.688, 0.032],
    [0.083, 0.378, -0.636, 0.003],
  ]);
  return g.geometry();
}

// Animal hair shares the binding of the skin beneath each sample.
// Blend the two neighboring rings and retain the two strongest weights.
function bindCoat(first, second, mix) {
  const weights = new Map();
  function add(joint, weight) {
    weights.set(joint, (weights.get(joint) ?? 0) + weight);
  }
  function ring(joint, weight) {
    if (typeof joint === 'string') add(joint, weight);
    else {
      const [a, b, factor] = joint;
      add(a, (1 - factor) * weight);
      add(b, factor * weight);
    }
  }
  ring(first, 1 - mix);
  ring(second, mix);
  const [[a, p], [b, q] = [a, 0]] = [...weights].sort((a, b) => b[1] - a[1]);
  return [a, b, q / (p + q)];
}

function pelt(g) {
  let seed = 270;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let j = 1; j < 13; j++) {
    const [z0, lo0, hi0, w0, joint] = sections[j],
      [z1, lo1, hi1, w1, next] = sections[j + 1];
    const rows = Math.ceil((z1 - z0) / 0.037);
    for (let line = 0; line < rows; line++) {
      for (let k = -21; k <= 21; k++) {
        const u = (line + rng() * 0.935) / rows;
        const t = (k + rng() - 0.5) * 0.089;
        const x0 = sin(t),
          y0 = cos(t);
        const mix = (a, b) => a + (b - a) * u;
        const w = mix(w0, w1),
          low = mix(lo0, lo1),
          high = mix(hi0, hi1);
        const z = mix(z0, z1);
        const x = x0 * w * (1 - 0.144 * y0);
        const y = low + (high - low) * (0.5 + 0.5 * y0);
        const ridge = Math.exp(-t * t * 2.12 - (z - 0.19) ** 2 * 4.018);
        const roll = Math.min(1, Math.max(0, (-z - 0.345) * 3.28));
        const cheek = Math.min(1, Math.max(0, (z - 0.275) * 3.88));
        const length = (0.037 + rng() * 0.059 + ridge * 0.059) * (1 - 0.4 * roll);
        const spread = (0.016 + 0.089 * ridge) * (1 - 0.58 * cheek);
        const width = 0.006 + rng() * 0.011;
        const shade = 0.87 + 0.185 * rng();
        const shadeColor = ridge > 0.46 ? 0x41362e : y0 < 0.1 ? 0x483c34 : 0x5e4c40;
        const part = bindCoat(joint, next, u);
        const fan = x0 * (0.044 + 0.05 * rng());
        const place = (q, h, light) => {
          const a = t + fan * q;
          const at = z - length * q;
          let l = j;
          while (l > 0 && sections[l][0] > at) l--;
          const [pz, b0, t0, r0] = sections[l],
            [qz, b1, t1, r1] = sections[l + 1];
          const v = Math.max(0, (at - pz) / (qz - pz));
          const blend = (a, b) => a + (b - a) * v;
          const size = blend(r0, r1);
          const sy = blend(b0, b1) + (blend(t0, t1) - blend(b0, b1)) * (0.5 + 0.5 * cos(a));
          const sx = sin(a) * size * (1 - 0.144 * cos(a));
          return g.point(
            sx + h * sin(a),
            sy + h * cos(a),
            at,
            shadeColor,
            bindCoat(sections[l][4], sections[l + 1][4], v),
            light * shade,
          );
        };
        const left = g.point(
          x - 0.009 * x0 - width * y0,
          y - 0.009 * y0 + width * x0,
          z,
          shadeColor,
          part,
          0.95 * shade,
        );
        const right = g.point(
          x - 0.009 * x0 + width * y0,
          y - 0.009 * y0 - width * x0,
          z,
          shadeColor,
          part,
          0.92 * shade,
        );
        const top = place(0.383, spread * 0.568, 1.012);
        const tip = place(1, spread * (0.72 + rng() * 0.581), 1.212);
        g.face(left, right, top);
        g.face(left, top, tip);
        g.face(top, right, tip);
        g.face(left, tip, right);
      }
    }
  }
}
