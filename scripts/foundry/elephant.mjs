import { platform } from './palanquin.mjs';
import { mounts } from './saddlery.mjs';
import { recipe } from './studio.mjs';
const { sin, cos, PI } = Math;
const hide = 0x87786a,
  ash = 0x948577,
  fold = 0x695d54,
  dust = 0x776657,
  ivory = 0xe0cfa5;
const hips = 'Hips',
  spine = 'Spine',
  chest = 'Chest',
  head = 'Head',
  neck = 'Neck';
function flank(g) {
  const rings = [
    [-2.075, 2.183, 0, 0, hips],
    [-2.019, 2.181, 0.283, 0.314, hips],
    [-1.891, 2.18, 0.454, 0.512, hips],
    [-1.737, 2.168, 0.549, 0.613, hips],
    [-1.567, 2.152, 0.601, 0.664, hips],
    [-1.399, 2.136, 0.639, 0.687, [hips, spine, 0.19]],
    [-1.185, 2.107, 0.681, 0.712, [hips, spine, 0.48]],
    [-1.003, 2.081, 0.717, 0.756, [hips, spine, 0.78]],
    [-0.802, 2.073, 0.745, 0.778, spine],
    [-0.581, 2.082, 0.754, 0.792, spine],
    [-0.388, 2.097, 0.744, 0.789, spine],
    [-0.189, 2.109, 0.721, 0.769, [spine, chest, 0.32]],
    [0.014, 2.13, 0.682, 0.756, [spine, chest, 0.654]],
    [0.194, 2.164, 0.629, 0.747, chest],
    [0.364, 2.207, 0.591, 0.684, chest],
    [0.502, 2.277, 0.551, 0.547, [chest, neck, 0.42]],
    [0.635, 2.344, 0.517, 0.472, neck],
    [0.799, 2.381, 0.47, 0.45, [neck, head, 0.558]],
    [0.945, 2.408, 0.388, 0.387, head],
    [1.076, 2.433, 0, 0, head],
  ];
  g.strip(
    rings.length,
    24,
    (j, t) => {
      const [z, y, w, h, key] = rings[j];
      const v = sin(t),
        u = cos(t);
      const ripple = 0.015 * sin(7 * t + j * 0.643) + 0.009 * cos(4 * t + j * 0.32);
      const tint = v > 0.66 ? ash : v < -0.699 ? dust : hide;
      return g.point(w * u * (1 - 0.103 * v + ripple), y + h * v, z, tint, key, 0.947 + 0.121 * v + ripple);
    },
    false,
    'start end',
  );
}

function leg(g, s, front) {
  const prefix = (s > 0 ? 'Left' : 'Right') + (front ? 'Front' : 'Hind');
  const foot = prefix + 'Foot',
    knee = prefix + 'Leg',
    upper = prefix + 'UpLeg';
  const mid = front ? prefix + 'Elbow' : prefix + 'Hock',
    calf = front ? knee : mid;
  const x = front ? 0.397 : 0.372,
    z = front ? 0.493 : -1.633;
  const rows = [
    [0, z, 0, 0, foot, fold],
    [0, z, 0.204, 0.231, foot, dust],
    [0.031, z, 0.231, 0.26, foot, dust],
    [0.089, z, 0.238, 0.257, foot, dust],
    [0.165, z, 0.219, 0.239, [foot, calf, 0.27], hide],
    [0.228, z, 0.187, 0.212, [foot, calf, 0.615], hide],
    [0.274, z, 0.174, 0.201, calf, fold],
    [0.302, z, 0.185, 0.208, calf, hide],
    [0.342, z, 0.177, 0.194, calf, dust],
    [0.433, z, 0.164, 0.187, calf, hide],
  ];
  if (front)
    rows.push(
      [0.494, 0.495, 0.173, 0.19, [knee, mid, 0.4], dust],
      [0.537, 0.49, 0.172, 0.193, mid, hide],
      [0.597, 0.481, 0.166, 0.187, mid, hide],
      [0.843, 0.453, 0.171, 0.206, mid, hide],
      [1.107, 0.395, 0.187, 0.228, mid, hide],
      [1.233, 0.374, 0.207, 0.257, mid, dust],
      [1.279, 0.363, 0.223, 0.26, mid, hide],
      [1.309, 0.36, 0.218, 0.251, mid, dust],
      [1.38, 0.367, 0.229, 0.278, [mid, upper, 0.39], hide],
      [1.585, 0.431, 0.239, 0.318, upper, hide],
      [1.809, 0.44, 0.258, 0.353, [upper, chest, 0.26], hide],
      [2.04, 0.417, 0.262, 0.352, [upper, chest, 0.482], hide],
      [2.288, 0.37, 0.239, 0.306, [upper, chest, 0.68], hide],
      [2.479, 0.325, 0.163, 0.245, chest, hide],
      [2.648, 0.244, 0, 0, chest, hide],
    );
  else
    rows.push(
      [0.502, -1.64, 0.184, 0.216, [mid, knee, 0.365], hide],
      [0.561, -1.627, 0.182, 0.199, knee, dust],
      [0.604, -1.609, 0.179, 0.213, knee, hide],
      [0.816, -1.547, 0.178, 0.215, knee, hide],
      [1.015, -1.469, 0.195, 0.253, knee, hide],
      [1.147, -1.429, 0.212, 0.283, [knee, upper, 0.241], dust],
      [1.225, -1.429, 0.221, 0.311, [knee, upper, 0.489], hide],
      [1.38, -1.463, 0.26, 0.368, upper, hide],
      [1.556, -1.492, 0.278, 0.419, upper, hide],
      [1.792, -1.53, 0.294, 0.476, [upper, hips, 0.29], hide],
      [2.104, -1.518, 0.269, 0.477, [upper, hips, 0.508], hide],
      [2.291, -1.534, 0.228, 0.329, [upper, hips, 0.821], hide],
      [2.468, -1.593, 0.153, 0.207, hips, hide],
      [2.599, -1.607, 0, 0, hips, hide],
    );
  g.strip(
    rows.length,
    14,
    (j, t) => {
      const [y, cz, w, h, joint, c] = rows[j],
        u = sin(t);
      return g.point(
        s * x + w * u,
        y + 0.006 * sin(3 * t + j * 0.256) * Math.min(1, y * 6),
        cz + h * cos(t),
        c,
        joint,
        0.937 + 0.067 * u * s + 0.042 * cos(6 * t + j * 0.916),
      );
    },
    false,
    'start end',
  );
  for (const angle of [-1.051, -0.358, 0.335, 1.013]) {
    g.blob(
      foot,
      0xa89074,
      s * x + 0.214 * sin(angle),
      0.077,
      z + 0.245 * cos(angle),
      0.074,
      0.063,
      0.047,
      8,
      5,
      -0.096 * angle,
    );
  }
}

function face(g, donor) {
  const rows = [
    [0.531, 2.486, 0, 0],
    [0.625, 2.476, 0.406, 0.51],
    [0.76, 2.462, 0.49, 0.579],
    [0.933, 2.454, 0.521, 0.632],
    [1.066, 2.43, 0.509, 0.631],
    [1.159, 2.416, 0.487, 0.599],
    [1.26, 2.38, 0.445, 0.56],
    [1.345, 2.361, 0.382, 0.477],
    [1.414, 2.368, 0.31, 0.359],
    [1.451, 2.407, 0.262, 0.288],
    [1.501, 2.374, 0.177, 0.227],
    [1.533, 2.359, 0, 0],
  ];
  g.strip(
    rows.length,
    22,
    (i, t) => {
      const [z, y, w, h] = rows[i],
        u = cos(t),
        v = sin(t);
      const hollow = 0.055 * Math.exp(-(((v - 0.189) * 7) ** 2)) * Math.exp(-(((z - 1.216) * 7) ** 2));
      const crown = v > 0.67 ? 0.056 * cos(4 * u) * Math.exp(-((u * 4) ** 2)) : 0;
      return g.point(
        (w - hollow) * u,
        y + h * v - crown,
        z,
        v > 0.51 ? ash : v < -0.618 ? dust : hide,
        head,
        0.934 + 0.154 * v + 0.031 * sin(5 * t + i * 0.551),
      );
    },
    false,
    'start end',
  );
  for (const s of [-1, 1]) {
    g.eye(head, s, 0.408, 2.476, 1.262, 0.044, 0.48, 0x966432, 0.423);
    for (let i = 0; i < 3; i++)
      g.tube(
        head,
        i === 1 ? fold : ash,
        [
          [s * 0.472, 2.454 + i * 0.026, 1.135, 0.008],
          [s * 0.459, 2.516 + i * 0.021, 1.177, 0.019 - i * 0.004],
          [s * 0.417, 2.536 + i * 0.021, 1.252, 0.024 - i * 0.006],
          [s * 0.373, 2.525 + i * 0.02, 1.32, 0.019 - i * 0.004],
          [s * 0.325, 2.482 + i * 0.021, 1.366, 0.004],
        ],
        6,
      );
  }
  const tusks = donor.getObjectByName('ElephantHead').children.filter((m) => m.geometry?.type === 'TubeGeometry');
  for (const guide of tusks) {
    const path = guide.geometry.parameters.path.getPoints(11).map((p) => p.applyMatrix4(guide.matrixWorld));
    const rows = path.map((pt, i) => {
      const t = i / 11,
        r = 0.014 + 0.104 * (1 - t) ** 0.76;
      return [
        pt.x * 1.29,
        2.041 + (pt.y - 1.34) * 1.655 - 0.228 * t,
        1.304 + (pt.z - 1.28) * 1.391,
        r,
        r,
        head,
        i < 2 ? 0xb8a584 : ivory,
      ];
    });
    g.tube(head, ivory, rows, 11);
    const [x, y, z] = rows[0];
    g.blob(head, dust, x, y + 0.048, z - 0.049, 0.155, 0.227, 0.196, 11, 7);
  }
}

function trunk(g, donor) {
  const base = 'Trunk',
    mid = 'TrunkMid',
    tip = 'TrunkTip';
  const guide = donor.getObjectByName('Trunk');
  const mesh = guide.isMesh ? guide : guide.getObjectByProperty('isMesh', true);
  const curve = mesh.geometry.parameters.path.getPoints(37).map((p) => p.applyMatrix4(mesh.matrixWorld));
  const root = curve[0];
  const rows = [
    [0, 2.64, 1.204, 0.202, 0.211, head],
    [0, 2.554, 1.35, 0.229, 0.24, head],
    [0, 2.42, 1.411, 0.268, 0.213, head],
    [0, 2.31, 1.427, 0.264, 0.225, head],
    [0, 2.201, 1.452, 0.244, 0.215, [head, base, 0.176]],
    [0, 2.122, 1.468, 0.227, 0.202, [head, base, 0.331]],
  ];
  for (const [i, p] of curve.entries()) {
    const t = i / 37,
      k = Math.max(0, (t - 0.772) * 4.39);
    const joint =
      i < 6
        ? [head, base, 0.44 + t * 3.36]
        : t < 0.557
          ? [base, mid, (t - 0.157) * 2.47]
          : [mid, tip, Math.min(1, (t - 0.557) * 3.36)];
    const foldDepth = (i % 2 === 0 ? 0.009 : -0.006) * (1 - t * 0.449);
    const r = 0.215 - t * 0.136 + foldDepth;
    rows.push([
      0.125 * sin(t * 4.6) * t,
      2.032 + (p.y - root.y) * 1.851 + 0.366 * k * k,
      1.482 + (p.z - root.z) * 0.882 - 0.133 * sin(PI * t) ** 2 + 0.208 * k,
      r,
      r * 0.927,
      joint,
      i % 2 ? dust : hide,
    ]);
  }
  g.tube(base, hide, rows, 15);
  const [x, y, z] = rows.at(-1);
  g.blob(tip, fold, x, y, z, 0.091, 0.085, 0.07, 11, 5);
  for (const s of [-1, 1]) g.blob(tip, 0x2e2824, x + s * 0.033, y + 0.063, z + 0.035, 0.021, 0.017, 0.027, 7, 4);
}

function ears(g) {
  for (const s of [-1, 1]) {
    const ear = s > 0 ? 'LeftEar' : 'RightEar';
    const radii = [0, 0.281, 0.573, 0.784, 0.898, 0.966, 1.012, 1, 0.946, 0.82, 0.65, 0.371, 0];
    g.strip(
      radii.length,
      25,
      (i, t, k) => {
        const u = cos(t),
          v = sin(t),
          r = radii[i];
        const x = 0.732 + r * (u * 0.476 + 0.109 * v);
        const y = 2.431 + r * v * (v < 0 ? 0.725 : 0.613) + 0.054 * r * u;
        const wave = 0.068 * sin(4 * t + 0.6) * r + 0.043 * cos(6 * t) * r * r;
        const rise = i > 6 ? 0.098 + 0.073 * (1 - r) : -0.088 * (1 - r);
        const z = 0.953 - 0.623 * (x - 0.49) + wave + 0.071 * v * r + rise;
        const tint = i === 6 ? fold : i > 6 && i < 9 ? dust : i > 8 ? 0x937863 : hide;
        return g.point(
          s * x,
          y,
          z,
          tint,
          [head, ear, Math.min(1, Math.max(0.09, (x - 0.319) * 2.208))],
          0.94 + 0.071 * v + 0.038 * cos(t * 5),
        );
      },
      s < 0,
      'start end',
    );
  }
}
export function elephant(bones) {
  const gear = mounts(bones, {
    center: [0, 3.614, -0.397],
    left: [0.571, 2.794, 0.014],
    right: [-0.592, 2.812, 0.017],
    reins: [0.267, 4.041, 0.124],
  });
  const { g, seat, finishes, finish } = gear;
  const donor = recipe('african-savanna-elephant');
  donor.updateMatrixWorld(true);
  finish('skin', () => {
    flank(g);
    face(g, donor);
    ears(g);
    trunk(g, donor);
    tail(g, donor);
    for (const side of [-1, 1]) {
      leg(g, side, true);
      leg(g, side, false);
    }
  });
  platform(gear);
  const out = g.geometry();
  out.userData = { finishes, saddle: seat };
  return out;
}

function tail(g, donor) {
  const guide = donor.getObjectByName('ElephantBody').children.find((c) => c.geometry?.type === 'TubeGeometry');
  const path = guide.geometry.parameters.path.getPoints(9).map((p) => p.applyMatrix4(guide.matrixWorld));
  const rows = path.map((p, i) => {
    const f = i / 9,
      r = 0.068 - 0.036 * f;
    return [
      0.096 * sin(f * 2.338),
      2.452 + (p.y - path[0].y) * 2.608,
      -1.918 + (p.z - path[0].z) * 1.719,
      r,
      r * 1.126,
      ['Tail', 'TailTip', Math.min(1, f * 1.53)],
    ];
  });
  g.tube('Tail', dust, rows, 8);
  for (let i = 0; i < 8; i++) {
    const x = 0.038 * sin(i * 2.42),
      z = -2.25 + 0.021 * cos(i * 2.42);
    g.tube(
      'TailTip',
      i % 2 ? 0x45352b : 0x574638,
      [
        [0.093, 1.184, -2.251, 0.019],
        [0.075 + x, 1.016, z, 0.021],
        [0.042 + x, 0.916, z, 0.019],
        [0.031 + x, 0.723 + 0.067 * sin(i * 2.3), z + 0.044, 0.002],
      ],
      4,
    );
  }
}
