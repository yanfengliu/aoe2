import { reduceDetails } from './actorDetail.mjs';
import { Anatomy } from './anatomy.mjs';
import { draftGear, straps } from './draftHarness.mjs';
import { bridle } from './bridle.mjs';
import { drawSeat, mounts } from './saddlery.mjs';
import { horseHead } from './horseHead.mjs';
import { recipe } from './studio.mjs';
const { sin, cos } = Math;
const hips = 'Hips',
  spine = 'Spine',
  chest = 'Chest',
  neck = 'Neck';
const chestnut = { coat: 0x99512e, light: 0xb26738, dark: 0x703720, stock: 0x45291d, hair: 0x301e17, lock: 0x46291a };
const dun = { coat: 0xb58451, light: 0xc69d6b, dark: 0x875834, stock: 0x563727, hair: 0x39251b, lock: 0x4c3223 };

// Sections along the back. Tilt the last few through the withers
// to keep one continuous surface from the croup to the throat.
const barrel = [
  [-0.806, 1.108, 0, 0, 0, hips],
  [-0.778, 1.107, 0.127, 0.148, 0, hips],
  [-0.712, 1.116, 0.201, 0.222, 0, hips],
  [-0.605, 1.112, 0.272, 0.283, 0, hips],
  [-0.472, 1.102, 0.304, 0.298, 0, hips],
  [-0.343, 1.08, 0.298, 0.293, 0, [hips, spine, 0.2]],
  [-0.246, 1.062, 0.287, 0.284, 0, [hips, spine, 0.56]],
  [-0.127, 1.045, 0.302, 0.293, 0, [hips, spine, 0.8]],
  [-0.012, 1.038, 0.314, 0.305, 0, spine],
  [0.122, 1.045, 0.31, 0.306, 0, spine],
  [0.219, 1.06, 0.298, 0.315, 0.018, [spine, chest, 0.34]],
  [0.299, 1.087, 0.291, 0.327, 0.103, [spine, chest, 0.7]],
  [0.395, 1.111, 0.282, 0.349, 0.241, chest],
  [0.478, 1.145, 0.252, 0.344, 0.49, chest],
  [0.524, 1.206, 0.213, 0.288, 0.741, [chest, neck, 0.165]],
  [0.56, 1.31, 0.188, 0.251, 0.908, [chest, neck, 0.59]],
  [0.596, 1.407, 0.159, 0.215, 0.984, neck],
  [0.659, 1.532, 0.134, 0.187, 0.948, neck],
  [0.739, 1.662, 0.116, 0.151, 0.838, neck],
  [0.813, 1.742, 0.106, 0.118, 0.685, [neck, 'Head', 0.58]],
  [0.904, 1.783, 0.084, 0.069, 0.568, 'Head'],
  [0.966, 1.786, 0, 0, 0, 'Head'],
];
function trunk(g, p) {
  g.strip(
    barrel.length,
    20,
    (j, t) => {
      const [z, y, w, h, pitch, bone] = barrel[j],
        u = cos(t),
        v = sin(t);
      const crest = j > 14 && v > 0.9;
      const pigment = crest || v > 0.96 ? p.dark : v < -0.46 ? p.light : p.coat;
      const rib = 1 + 0.021 * cos(t * 4 + j * 0.45) + 0.018 * sin(t * 3 - j * 0.33);
      return g.point(
        w * u * rib * (1 - (j > 13 ? 0.26 : 0.12) * v),
        y + h * v * cos(pitch),
        z - h * v * sin(pitch),
        pigment,
        bone,
        0.915 + 0.143 * v + 0.044 * sin(j * 1.07 + 3 * t),
      );
    },
    false,
    'start end',
  );
}

function leg(g, side, front, p) {
  const key = (side > 0 ? 'Left' : 'Right') + (front ? 'Front' : 'Hind');
  const top = key + 'UpLeg',
    calf = key + 'Leg',
    foot = key + 'Foot',
    hock = key + 'Hock';
  const { coat, dark, light, stock } = p;
  const pearl = 0xd2bc9c;
  const sock = p === dun && side === (front ? 1 : -1);
  const cannon = front ? calf : hock,
    ankle = sock ? pearl : stock;
  const z = front ? 0.455 : -0.597,
    x = front ? 0.12 : 0.137;
  // Flat hoof, coronet, sloping pastern, fetlock and long cannon.
  const rows = [
    [x, 0, z + 0.033, 0, 0, foot, 0x29231f],
    [x, 0, z + 0.033, 0.066, 0.084, foot, 0x312922],
    [x, 0.014, z + 0.031, 0.069, 0.087, foot, 0x42372e],
    [x, 0.065, z + 0.012, 0.059, 0.069, foot, sock ? 0x877364 : 0x503c2c],
    [x, 0.073, z + 0.011, 0.061, 0.067, foot, ankle],
    [x, 0.085, z + 0.007, 0.05, 0.057, foot, ankle],
    [x, 0.123, z - 0.009, 0.039, 0.042, foot, ankle],
    [x, 0.157, z - 0.009, 0.05, 0.057, [foot, cannon, 0.41], ankle],
    [x, 0.186, z - 0.006, 0.046, 0.049, cannon, ankle],
    [x, 0.227, z - 0.002, 0.033, 0.042, cannon, ankle],
    [x, 0.286, z - 0.001, 0.034, 0.043, cannon, stock],
  ];
  if (front)
    rows.push(
      [0.126, 0.365, 0.46, 0.039, 0.049, calf, stock],
      [0.13, 0.411, 0.461, 0.052, 0.063, calf, stock],
      [0.13, 0.449, 0.458, 0.056, 0.066, [calf, top, 0.53], dark],
      [0.131, 0.485, 0.453, 0.047, 0.055, top, dark],
      [0.136, 0.543, 0.445, 0.061, 0.077, top, coat],
      [0.142, 0.643, 0.431, 0.084, 0.118, top, coat],
      [0.145, 0.708, 0.425, 0.094, 0.124, [top, chest, 0.16], light],
      [0.143, 0.789, 0.428, 0.108, 0.153, [top, chest, 0.48], coat],
      [0.14, 0.867, 0.445, 0.129, 0.169, [top, chest, 0.78], coat],
      [0.147, 0.968, 0.455, 0.146, 0.177, chest, coat],
      [0.144, 1.067, 0.448, 0.146, 0.172, chest, coat],
      [0.138, 1.202, 0.391, 0.115, 0.116, chest, coat],
      [0.123, 1.299, 0.366, 0, 0, chest, coat],
    );
  else
    rows.push(
      [0.133, 0.364, -0.611, 0.037, 0.046, hock, stock],
      [0.13, 0.432, -0.619, 0.042, 0.057, hock, dark],
      [0.131, 0.482, -0.621, 0.058, 0.082, [hock, calf, 0.5], dark],
      [0.137, 0.53, -0.586, 0.063, 0.095, calf, coat],
      [0.144, 0.616, -0.519, 0.078, 0.125, calf, coat],
      [0.159, 0.703, -0.471, 0.092, 0.148, calf, coat],
      [0.161, 0.781, -0.441, 0.116, 0.186, [calf, top, 0.4], light],
      [0.165, 0.865, -0.437, 0.129, 0.237, top, coat],
      [0.158, 0.965, -0.464, 0.15, 0.269, [top, hips, 0.23], coat],
      [0.157, 1.057, -0.502, 0.153, 0.267, [top, hips, 0.54], coat],
      [0.152, 1.168, -0.518, 0.15, 0.237, [top, hips, 0.84], coat],
      [0.14, 1.271, -0.51, 0.128, 0.183, hips, coat],
      [0.103, 1.366, -0.493, 0.068, 0.099, hips, coat],
      [0.091, 1.39, -0.472, 0, 0, hips, coat],
    );
  g.strip(
    rows.length,
    11,
    (j, t) => {
      const [cx, y, cz, w, d, joint, color] = rows[j];
      const u = sin(t),
        v = cos(t);
      return g.point(
        side * cx + w * u,
        y,
        cz + d * v,
        color,
        joint,
        (j < 4 ? 0.83 : 0.936) + 0.058 * u * side + 0.074 * v + 0.037 * cos(t * 4),
      );
    },
    false,
    'start end',
  );
}

// Overlapping, tapered locks stay on the neck through a turn.
// Each lock shares its bend weights with the crest below it.
function mane(g, p) {
  const crest = barrel.slice(12, 21).map(([z, y, , h, a, j]) => [0, y + h * cos(a), z - h * sin(a), 0.032, 0.055, j]);
  crest[0][3] = 0.006;
  crest[0][4] = 0.008;
  crest[crest.length - 1][3] = 0.015;
  g.tube(neck, p.hair, crest);
  function section(j, t) {
    const mix = (a, b) => a + (b - a) * t;
    const y = mix(crest[j][1], crest[j + 1][1]),
      z = mix(crest[j][2], crest[j + 1][2]);
    const bone = t < 0.5 ? crest[j][5] : crest[j + 1][5];
    const width = mix(barrel[12 + j][2], barrel[13 + j][2]);
    return { y, z, bone, width };
  }
  // A shorter layer hugs the neck. Keep the ridge continuous between
  // the long locks, including where it turns over to the far side.
  for (const side of [-1, 1]) {
    let prev = [];
    for (let i = 0; i <= 24; i++) {
      const j = Math.min(7, 2 + Math.floor(i / 4)),
        t = i * 0.25 - (j - 2);
      const { y, z, bone, width } = section(j, t);
      const w = Math.min(0.186, width);
      const taper = Math.min(1, 0.19 + i * 0.261, (25 - i) * 0.388);
      const depth = (0.114 + 0.017 * cos(i * 2.17)) * taper;
      const row = [
        [0, 0.024, -0.021],
        [0.478, 0.016, -0.035],
        [0.816, -0.027, -0.057],
        [0.971, -depth * 0.71, -0.066],
        [1, -depth, -0.081],
      ];
      const col = row.map(([x, dy, dz], q) =>
        g.point(x * side * w, y + dy, z + dz, p.hair, bone, 0.77 + 0.15 * sin(1.27 * i + q * 0.31)),
      );
      if (i) {
        for (let k = 1; k < col.length; k++) {
          const [a, b] = side > 0 ? [k - 1, k] : [k, k - 1];
          g.face(prev[a], col[a], col[b]);
          g.face(prev[a], col[b], prev[b]);
        }
      }
      prev = col;
    }
  }
  // Follow the poll and the slope of the crest. A long side part
  // leaves a shorter fringe on the far side. The tips sweep back.
  for (let i = 0; i < 48; i++) {
    const j = 2 + Math.floor(i / 8),
      t = ((i % 8) + 0.27 + 0.23 * sin(1.61 * i)) * 0.125;
    const { y, z, bone, width: w } = section(j, t);
    const side = i % 5 < 2 ? -1 : 1;
    const lift = 0.038 + 0.01 * sin(1.47 * i) + 0.006 * cos(i * 0.29);
    const d = 0.82 + 0.12 * sin(2.367 * i) + 0.084 * cos(1.56 * i);
    const fall = (side < 0 ? 0.185 : 0.219) * d;
    const length = 0.148 * d + 0.017 * sin(i * 0.757);
    const wide = 0.014 + 0.003 * sin(2.161 * i);
    const color = i % 3 ? p.hair : p.lock;
    const sheen = i % 4 === 2 ? 0x60422c : p.lock;
    const edge = Math.min(0.196, w * (1.03 + cos(i * 3.267) * 0.053));
    const flick = 0.012 * cos(i * 5.1);
    g.tube(
      bone,
      color,
      [
        [0, y - 0.03, z, 0.011, 0.014],
        [side * 0.027, y + lift, z - 0.018, wide * 0.887, wide, bone, sheen],
        [side * edge * 0.632, y + 0.009, z - 0.047, wide, wide * 1.257],
        [side * edge * 0.986, y - fall * 0.26, z - length * 0.53, wide * 0.927, wide],
        [side * (edge + 0.018), y - fall * 0.71, z - length * 0.665 + flick, wide * 0.452, wide * 0.572, bone, p.lock],
        [side * (edge + 0.014 + flick), y - fall, z - length, 0.00082, 0.0007],
      ],
      3,
    );
  }
  for (let i = 0; i < 12; i++) {
    const x = (i - 6) * 0.009,
      d = cos(i * 5.7);
    g.tube(
      'Head',
      i % 3 ? p.hair : p.lock,
      [
        [x, 1.886, 0.887, 0.009],
        [x, 1.932, 0.944, 0.017],
        [x + 0.01, 1.915, 1.013, 0.015],
        [x + 0.035, 1.881 + d * 0.014, 1.058, 0.012],
        [x + 0.047, 1.802 + d * 0.026, 1.109, 0.001],
      ],
      3,
    );
  }
}
// Bend the 3d-maker tail over the dock, then let its locks fall to
// different lengths and spread around the two moving tail joints.
function tail(g, p) {
  const donor = recipe('winged-pegasus').getObjectByName('PegasusTail');
  const guide = donor.isMesh ? donor : donor.getObjectByProperty('isMesh', true);
  guide.updateWorldMatrix(true, false);
  const points = guide.geometry.parameters.path.getPoints(7).map((pt) => pt.applyMatrix4(guide.matrixWorld));
  const root = points[0];
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4,
      x = sin(a),
      z = cos(a),
      chunk = i === 0;
    const reach = chunk ? 1 : 0.91 + 0.109 * sin(i * 4.16);
    const rows = points.map((pt, j) => {
      const f = j / 7,
        drop = (root.y - pt.y) * 1.82 * reach;
      const spread = chunk ? 0 : 0.036 + 0.045 * sin(2.45 * f);
      const r = (chunk ? 0.087 : 0.027) * [0.4, 0.8, 1, 1, 0.93, 0.84, 0.63, 0.043][j];
      return [
        (pt.x - root.x) * 0.62 + spread * x + 0.013 * sin(a + 5 * f),
        1.336 - drop,
        -0.674 + (pt.z - root.z) * 0.94 + 0.018 * f + z * spread + 0.012 * cos(a + 8 * f),
        r,
        r * 1.12,
        ['Tail', 'TailTip', Math.min(1, f * 1.243)],
      ];
    });
    g.tube('Tail', i % 4 === 3 ? p.lock : p.hair, rows, chunk ? 10 : 4);
  }
}
const bay = { coat: 0x6a3925, light: 0x96634a, dark: 0x562c20, stock: 0x32211a, hair: 0x221817, lock: 0x36221c };
export function horse(bones, tack = 'saddle') {
  const armoured = tack === 'barding';
  const draft = tack === 'harness';
  const gear = draft ? draftGear(bones) : mounts(bones);
  const { g, seat, finish, finishes } = gear;
  const p = draft ? bay : armoured ? chestnut : dun;
  finish('fur', () => body(g, p, armoured));
  const harness = draft ? straps(gear) : undefined;
  if (!draft) drawSeat(g, gear, armoured);
  bridle(g, gear, armoured);
  const mesh = g.geometry();
  if (armoured) {
    seat.halfSpan *= 1.04;
    mesh.scale(1.04, 0.953, 0.946);
    mesh.translate(0, 0, -0.221);
    mesh.computeBoundingBox();
    for (const row of [seat.center, seat.left, seat.right, seat.reins]) {
      const i = row.length - 3;
      row[i] *= 1.04;
      row[i + 1] *= 0.953;
      row[i + 2] = row[i + 2] * 0.946 - 0.221;
    }
  }
  mesh.userData = harness ? { harness, finishes } : { saddle: seat, finishes };
  return mesh;
}

function body(g, p, armoured) {
  trunk(g, p);
  for (const side of [-1, 1]) {
    leg(g, side, true, p);
    leg(g, side, false, p);
  }
  horseHead(g, p, armoured);
  tail(g, p);
  mane(g, p);
}

// Bind the unsaddled coat to the studio horse's original idle clip.
// This horse never carries a rider or shares their stirrup joints.
export function paddockHorse(bones) {
  const g = new Anatomy(bones);
  body(g, chestnut, false);
  const model = g.geometry();
  // Keep the white blaze and all four soles. The horse shares the
  // building budget with its stalls, roof and yard.
  const fixed = (position, i) => position.getY(i) < 0.09 || position.getZ(i) > 0.89;
  model.setIndex(Array.from(reduceDetails(model, model.index.array, 4720 * 3, 0.008, fixed, true)));
  return model;
}
