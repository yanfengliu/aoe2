import { workDress } from './dress.mjs';
import { fabricQuad } from './apron.mjs';
import { Anatomy } from './anatomy.mjs';
import { team, trim, slate } from './joinery.mjs';

const { sin, cos, abs, PI } = Math;
const hip = 'Hips',
  chest = 'Spine2',
  spine = 'Spine',
  top = 'Spine1',
  panel = 'Apron';
const body = (y) =>
  y < 976
    ? hip
    : y < 1050
      ? [hip, spine, (y - 976) / 74]
      : y < 1133
        ? [spine, top, (y - 1050) / 83]
        : y < 1228
          ? [top, chest, (y - 1133) / 95]
          : chest;
const flax = 0xe4c99d,
  turned = 0xc2a070,
  oak = 0x674329,
  gilt = 0xb99154;
function shirt(g, c, short) {
  const rows = [
    [735, 239, 171, 9],
    [744, 240, 172, 10],
    [756, 237, 170, 10],
    [836, 233, 175, 8],
    [929, 218, 160, 4],
    [962, 199, 145, 2],
    [998, 198, 145, 3],
    [1023, 194, 138, 10],
    [1042, 200, 144, 12],
    [1078, 183, 135, 4],
    [1159, 193, 137, 2],
    [1234, 200, 142, 4],
    [1302, 203, 124, 3],
    [1355, 210, 116, 3],
    [1387, 170, 92, 2],
    [1412, 87, 74, 0],
  ];
  if (short) rows.splice(0, 5);
  g.strip(rows.length, 20, (i, t) => {
    const [y, w, d, fold] = rows[i];
    const ripple = sin(t * 8 + sin(t * 3 + 1) + y * 0.004);
    const u = sin(t),
      v = cos(t);
    const sag = y > 1008 && y < 1100 ? 8 * sin(t * 3 + i * 0.7) : y < 809 ? 8 * cos(t * 4) : 0;
    const bind =
      y < 937
        ? [hip, (u > 0 ? 'Left' : 'Right') + 'UpLeg', Math.min(0.97, (950 - y) / 219) * Math.min(1, abs(u) * 2.45)]
        : body(y);
    return g.point(
      u * (w + fold * ripple) * (short ? 0.841 : 1),
      y + sag + (y === 1387 ? 10 * abs(u) : 0),
      v * (d + fold * ripple) * (short ? 0.889 : 1),
      y < 750 ? turned : c,
      bind,
      0.919 + 0.087 * ripple - 0.055 * cos(t * 3),
    );
  });
}
function sleeve(g, sign, c) {
  const arm = sign > 0 ? 'LeftArm' : 'RightArm';
  const rows = [
    [115, -2, 71],
    [148, -2, 83],
    [178, -4, 85],
    [208, -7, 83],
    [241, -6, 80],
    [289, -4, 78],
    [332, -1, 74],
    [347, 0, 77],
    [361, 0, 73],
    [372, 0, 68],
    [377, 0, 77],
    [393, 0, 74],
    [410, 0, 72],
    [416, 0, 66],
    [411, 0, 50],
  ];
  g.strip(
    rows.length,
    12,
    (i, t) => {
      const [x, y, r] = rows[i];
      const fold = sin(5 * t - i * 0.15);
      const ru = r + fold * (i < 10 ? 5 : 1);
      const b = i < 5 ? [chest, arm, [0.012, 0.11, 0.24, 0.52, 0.85][i]] : arm;
      return g.point(
        sign * (x + sin(t) * (i < 4 ? 6 : 4)),
        1343 + y + sin(t) * ru,
        -cos(t) * ru * 0.984,
        i > 9 ? turned : c,
        b,
        0.87 + 0.088 * fold + 0.087 * sin(t),
      );
    },
    sign < 0,
  );
}
function waist(g, wide) {
  const rows = [
    [941, 201, 147],
    [944, 210, 163],
    [951, 210, 163],
    [990, 208, 163],
    [997, 207, 163],
    [999, 194, 144],
  ];
  g.strip(rows.length, 20, (i, t) => {
    const [y, w, d] = rows[i];
    return g.point(
      sin(t) * (w + (wide ? 7 : 0)),
      y + 3 * sin(2 * t + 0.2),
      cos(t) * (d + (wide ? 4 : 0)),
      i === 1 || i === 4 ? 0x925d34 : oak,
      hip,
      0.84 + 0.081 * i,
    );
  });
}
function buckle(g, wide) {
  for (let s of [-1, 1]) {
    g.tube(
      hip,
      gilt,
      [
        [s * 38, 951, wide ? 174 : 170, 4.3],
        [s * 38, 993, wide ? 174 : 170, 4.3],
      ],
      6,
    );
    g.tube(
      hip,
      gilt,
      [
        [-38, 975 + s * 20, wide ? 174 : 170, 4.3],
        [38, 975 + s * 20, wide ? 174 : 170, 4.3],
      ],
      6,
    );
  }
  g.tube(
    hip,
    gilt,
    [
      [-31, 974, wide ? 174 : 170, 4],
      [10, 974, wide ? 177 : 173, 3],
    ],
    5,
  );
}
function apron(g) {
  // A folded hem and a band joined to the belt at the waist.
  const rows = [
    [509, 173, 197, 12, turned],
    [516, 174, 199, 12, turned],
    [525, 175, 197, 12, slate],
    [533, 175, 196, 12, trim],
    [540, 175, 195, 12, team],
    [609, 177, 192, 13, team],
    [735, 173, 203, 11, team],
    [840, 171, 196, 9, team],
    [908, 165, 179, 6, team],
    [962, 160, 152, 2, slate],
  ];
  const n = 16;
  for (const inside of [false, true])
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, r, c] = rows[j];
      for (let i = 0; i <= n; i++) {
        const u = (2 * i) / n - 1,
          fold = cos(u * PI * 3.2 + (y - 700) * 0.0015 + sin(2 * u) * 0.6);
        const x = u * w;
        const z = d - (y < 903 ? 36 : 50) * u * u + fold * r;
        const bind =
          y < 908 ? [panel, (u > 0 ? 'Left' : 'Right') + 'UpLeg', abs(u) * 0.27] : [hip, panel, y < 960 ? 0.6 : 0];
        const k = g.point(
          x,
          y + (1 - (y - 490) / 475) * (sin(u * 6) * 7 - u * 7),
          z - (inside ? 4 : 0),
          i === 0 || i === n ? slate : c,
          bind,
        );
        if (j && i) fabricQuad(g, k, n + 1, inside);
      }
    }
}
function bib(g) {
  const rows = [
    [979, 88, 149],
    [1041, 86, 159],
    [1111, 92, 153],
    [1167, 102, 153],
    [1173, 103, 155],
    [1183, 102, 155],
  ];
  for (let j = 0; j < rows.length; j++) {
    const [y, w, d] = rows[j];
    for (let i = 0; i <= 10; i++) {
      const u = i * 0.2 - 1;
      const k = g.point(
        u * w,
        y + 4 * cos(3 * u + j * 0.3),
        d - 19 * u * u + 2.6 * cos(10 * u - 0.9 * j),
        j === 4 ? trim : j === 5 || i === 0 || i === 10 ? slate : team,
        body(y),
      );
      if (j && i) fabricQuad(g, k, 11);
    }
  }
}
function braces(g) {
  for (let s of [-1, 1]) {
    const path = [
      [78, 985, 148],
      [85, 1058, 157],
      [87, 1167, 150],
      [98, 1272, 129],
      [105, 1352, 102],
      [113, 1398, 82],
      [115, 1426, 12],
      [113, 1391, -91],
      [107, 1355, -104],
      [100, 1284, -129],
      [84, 1224, -139],
      [73, 1152, -141],
      [60, 1090, -148],
      [50, 1041, -161],
      [47, 1022, -158],
      [41, 979, -155],
    ];
    for (let j = 0; j < path.length; j++) {
      const [x, y, z] = path[j];
      for (let side of [-1, 1]) {
        const k = g.point(x * s + side * 13, y, z - side * s * (z < 0 ? -4 : 5), j > 7 && j < 14 ? team : oak, body(y));
        if (j && side === 1) fabricQuad(g, k, 2);
      }
    }
    g.blob(top, gilt, s * 87, 1167, 155, 8, 8, 5, 6, 4);
  }
}
function breeches(g, side) {
  const name = side > 0 ? 'Left' : 'Right',
    thigh = name + 'UpLeg',
    shin = name + 'Leg';
  const rows = [
    [308, 104, 55, 62],
    [350, 104, 64, 68],
    [368, 104, 73, 79],
    [375, 104, 80, 84],
    [389, 104, 83, 83],
    [402, 104, 76, 78],
    [419, 104, 84, 87],
    [442, 104, 79, 80],
    [470, 104, 78, 83],
    [504, 104, 89, 91],
    [585, 103, 95, 103],
    [720, 103, 107, 119],
    [854, 99, 111, 134],
    [942, 92, 103, 114],
    [989, 91, 85, 85],
  ];
  g.strip(rows.length, 12, (i, t) => {
    const [y, x, w, d] = rows[i];
    const pleat = sin(5 * t - 0.34 * i);
    const joint =
      y < 424
        ? shin
        : y < 509
          ? [shin, thigh, (y - 424) / 85]
          : y < 841
            ? thigh
            : [thigh, hip, Math.min(1, (y - 841) / 103)];
    return g.point(
      x * side + (w + pleat * 3) * sin(t),
      y + sin(3 * t + i) * 4,
      (d + 3 * pleat) * cos(t),
      i === 3 ? 0x563920 : 0x80613c,
      joint,
      0.89 + 0.086 * pleat + 0.055 * sin(i * 1.65),
    );
  });
}
function vest(g) {
  const rows = [
    [934, 210, 159],
    [945, 211, 159],
    [966, 206, 150],
    [1023, 197, 146],
    [1040, 203, 150],
    [1086, 190, 140],
    [1150, 193, 139],
    [1212, 202, 146],
    [1280, 193, 134],
    [1340, 165, 122],
    [1385, 143, 103],
    [1419, 112, 85],
    [1426, 88, 75],
  ];
  g.strip(rows.length, 20, (i, t, k) => {
    const [y, w, d] = rows[i];
    const crease = sin(7 * t + i * 0.52);
    const chestOpen = k === 0 && i >= 7;
    const edge = k === 0 || i === 0 || i === rows.length - 1;
    return g.point(
      (w + 3 * crease) * sin(t),
      chestOpen ? y - (y - 1212) * 0.53 : y + 3 * sin(5 * t + i * 0.32),
      (d + 4 * crease) * cos(t) + (chestOpen ? 16 : 0),
      edge ? slate : i === 1 ? trim : team,
      body(chestOpen ? y - (y - 1212) * 0.53 : y),
    );
  });
  for (const [y, z] of [
    [1047, 154],
    [1111, 147],
    [1170, 154],
    [1233, 167],
  ]) {
    g.tube(
      body(y),
      oak,
      [
        [-28, y - 2, z, 4.5],
        [1, y, z + 4, 6],
        [27, y + 2, z, 5],
      ],
      5,
    );
    g.blob(body(y), gilt, 27, y + 2, z + 3, 8, 8, 6, 6, 4);
  }
}
function pouch(g) {
  const sections = [
    [797, 21, 14],
    [802, 54, 25],
    [818, 60, 34],
    [894, 61, 36],
    [923, 61, 31],
    [950, 52, 25],
    [959, 41, 14],
  ];
  g.strip(sections.length, 10, (i, t) => {
    const [y, w, d] = sections[i];
    const x = w * Math.sign(sin(t)) * abs(sin(t)) ** 0.68;
    const z = d * Math.sign(cos(t)) * abs(cos(t)) ** 0.65;
    return g.point(
      -112 - x * 0.88 - z * 0.476,
      y + 12 * sin(t),
      -152 - z * 0.88 + x * 0.476,
      i === 3 ? 0x482912 : i < 3 ? 0x774420 : 0x88502d,
      hip,
    );
  });
  g.blob(hip, gilt, -128, 886, -184, 10, 10, 9, 6, 5);
}
export function clothing(id, bones) {
  if (!['villager', 'farmer', 'matron'].includes(id)) return;
  const g = new Anatomy(bones);
  if (id === 'matron') {
    workDress(g);
    return { mesh: g.geometry().scale(0.001, 0.001, 0.001), cloth: g.indexCount, leather: g.indexCount };
  }
  const farmer = id === 'farmer',
    color = farmer ? 0xcba061 : flax;
  shirt(g, color, farmer);
  sleeve(g, 1, color);
  sleeve(g, -1, color);
  if (farmer) {
    breeches(g, 1);
    breeches(g, -1);
    vest(g);
  } else {
    apron(g);
    bib(g);
  }
  const cloth = g.indexCount;
  waist(g, farmer);
  if (farmer) pouch(g);
  else braces(g);
  const leather = g.indexCount;
  buckle(g, farmer);
  const mesh = g.geometry().scale(0.001, 0.001, 0.001);
  return { mesh, cloth, leather };
}
