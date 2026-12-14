import * as T from 'three';
import { recipe } from './studio.mjs';
import { group, round, oak, beam } from './joinery.mjs';

const { sin, cos, PI } = Math;
const palette = new Map();
function surface(parent, geometry, color) {
  if (!palette.has(color)) palette.set(color, new T.MeshStandardMaterial({ color, roughness: 0.81 }));
  const m = new T.Mesh(geometry, palette.get(color));
  parent.add(m);
  return m;
}
function curved(parent, path, radius, color, samples) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
  return surface(parent, new T.TubeGeometry(curve, samples, radius, 6, false), color);
}

function willow(parent) {
  // Rest the weave on the uprights of the 3d-maker trug. Keep the underframe,
  // wooden shell and rivets. Fit a higher bent handle and a load of orchard fruit.
  const trug = recipe('harvest-wicker-garden-trug');
  trug.updateMatrixWorld(true);
  const off = [];
  trug.traverse((m) => {
    if (!m.isMesh) return;
    const extent = new T.Box3().setFromObject(m).getSize(new T.Vector3());
    if (extent.x < 0.4 && m.name !== 'StaticMetal') off.push(m);
  });
  for (const m of off) m.removeFromParent();
  const body = group(parent);
  body.add(trug);
  body.scale.set(0.688, 1.59, 1.126);
  const ribs = 24;
  const levels = [0.057, 0.078, 0.099, 0.12, 0.141, 0.162, 0.183, 0.204];
  const radius = (y) =>
    y < 0.067 ? 0.042 + 0.96 * y : y < 0.13 ? 0.102 + 0.637 * (y - 0.067) : 0.142 + 0.317 * (y - 0.13);
  for (let i = 0; i < ribs; i++) {
    const t = (i * PI * 2) / ribs;
    curved(
      parent,
      levels.map((y, j) => {
        const d = radius(y) + 0.003 + 0.0022 * cos((i + j) * PI);
        return [d * sin(t), y, d * 0.928 * cos(t)];
      }),
      0.0045,
      i % 2 ? 0x976039 : 0xbe894c,
      7,
    );
  }
  for (let i = 0; i < levels.length; i++) {
    const y = levels[i];
    const path = Array.from({ length: ribs * 2 + 1 }, (_, j) => {
      const a = (PI * j) / ribs;
      const r = radius(y) + 0.004 - 0.0034 * cos((j / 2 + i) * PI);
      return new T.Vector3(sin(a) * r, y - 0.002 * sin(a * 4), cos(a) * r * 0.927);
    });
    path.pop();
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(path, true), ribs * 2, 0.009, 5, true);
    surface(parent, g, [0xc28849, 0xbd8542, 0xb57442, 0xcf9554][i % 4]);
  }
}
function fruit(parent, i, x, y, z, r) {
  const tray = group(parent, x, y, z, i * 2.38);
  tray.rotation.z = 0.13 + 0.25 * cos(37 * i);
  const points = [
    [0, -0.74],
    [0.44, -0.9],
    [0.793, -0.6],
    [0.969, -0.1],
    [0.982, 0.306],
    [0.789, 0.689],
    [0.46, 0.835],
    [0, 0.64],
  ];
  const shape = new T.LatheGeometry(
    points.map(([x, y]) => new T.Vector2(r * x, r * y)),
    9,
  );
  const p = shape.attributes.position;
  for (let n = 0; n < p.count; n++) {
    const t = Math.atan2(p.getX(n), p.getZ(n));
    const lobe = 1 + 0.027 * sin(t * 5);
    p.setXYZ(n, p.getX(n) * lobe, p.getY(n), p.getZ(n) * lobe);
  }
  surface(tray, shape, [0x952d1b, 0xdb4923, 0x8e9e38, 0xb6291a, 0xca2f21, 0xda8b2c][i % 6]);
  const stalk = round(tray, beam, 0, 0.897 * r, 0, 0.0026, 0.52 * r, 0.0017, 5);
  stalk.rotation.x = 0.217;
  if (i % 2) {
    const blade = surface(tray, new T.SphereGeometry(1, 6, 3), i % 3 ? 0x54652d : 0x657938);
    blade.position.set(r * 0.319, r * 0.984, r * 0.147);
    blade.scale.set(0.415 * r, 0.057 * r, 0.194 * r);
    blade.rotation.z = 0.294;
  }
}
export function basket() {
  const r = group();
  willow(r);
  for (let i = 0; i < 9; i++) {
    const a = (2 * PI * i) / 9;
    fruit(r, i, 0.111 * sin(a), 0.207 + 0.007 * sin(a * 5), 0.098 * cos(a), 0.039 - 0.004 * sin(a));
  }
  for (let i = 0; i < 4; i++)
    fruit(r, i + 9, 0.049 * sin(i * 1.57), 0.252 + 0.008 * sin(i * 7), 0.044 * cos(i * 1.57), 0.041);
  for (const sign of [-1, 1]) {
    const h = group(r);
    h.rotation.y = sign === 1 ? 0 : PI;
    curved(
      h,
      [
        [0, 0.167, 0.144],
        [0, 0.22, 0.156],
        [0, 0.318, 0.151],
        [0, 0.408, 0.121],
        [0, 0.461, 0.081],
        [0, 0.469, 0],
      ],
      0.0088,
      oak,
      15,
    );
    curved(
      h,
      [
        [0.006, 0.228, 0.151],
        [0.006, 0.319, 0.144],
        [0.006, 0.404, 0.115],
        [0.005, 0.452, 0.078],
        [0.004, 0.463, 0.031],
      ],
      0.0046,
      0xc68b52,
      13,
    );
  }
  const hold = round(r, 0x673e28, 0, 0.469, 0, 0.0135, 0.156, 0.0135, 12);
  hold.rotation.x = PI / 2;
  for (let i = -4; i <= 4; i++) {
    const coil = surface(r, new T.TorusGeometry(0.0136, 0.0018, 4, 10), i % 3 ? 0x875136 : 0xaa7844);
    coil.position.set(0, 0.469, 0.0166 * i);
    coil.rotation.y = 0.144;
  }
  return r;
}

// Turn the shaft and the swollen end as one continuous piece. The
// grip stays narrow inside the hand, even with the raised binding.
export function haft(root) {
  const profile = [
    [0.001, 0],
    [0.001, 0.018],
    [0.007, 0.021],
    [0.018, 0.022],
    [0.031, 0.022],
    [0.044, 0.019],
    [0.079, 0.017],
    [0.123, 0.0154],
    [0.171, 0.0153],
    [0.242, 0.0157],
    [0.279, 0.017],
    [0.443, 0.018],
    [0.589, 0.022],
    [0.687, 0.022],
    [0.744, 0.02],
    [0.747, 0.017],
    [0.747, 0],
  ];
  const body = new T.LatheGeometry(
    profile.map(([y, r]) => new T.Vector2(r, y)),
    12,
  );
  surface(root, body, oak);
  round(root, 0x70452d, 0, 0.16, 0, 0.0174, 0.186, 0.0169, 12);
  for (let i = -6; i <= 6; i++) {
    const turn = surface(root, new T.TorusGeometry(0.0174, 0.00167, 4, 11), i % 4 ? 0x885a38 : 0x9e6c45);
    turn.rotation.x = PI / 2 + 0.21;
    turn.position.y = 0.16 + 0.0148 * i;
  }
  for (const y of [0.058, 0.262, 0.566, 0.591])
    round(root, y > 0.5 ? 0x4a4033 : 0x523425, 0, y, 0, y > 0.5 ? 0.0242 : 0.0197, 0.012, undefined, 12);
}
