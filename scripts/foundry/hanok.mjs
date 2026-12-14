import { Vector3 } from 'three';
import { Branches, joint, radial, sprig } from './leaves.mjs';
import { beam, box, brass, fit, flag, group, round, team, timber } from './joinery.mjs';
import { frontage } from './dwellings.mjs';
import { lot, paving } from './houseLot.mjs';
import { masonry } from './masonry.mjs';
import { sweptTiles } from './sweptTiles.mjs';
import { recipe } from './studio.mjs';

const pine = 0x764326;
function lattice(g, x, y, z, w, h) {
  const frame = group(g, x, y, z);
  box(frame, pine, 0, 0, 0.011, w + 0.04, h + 0.04, 0.042);
  box(frame, 0xead9b9, 0, 0, 0.036, w, h, 0.013);
  for (let i = -1; i <= 1; i++) {
    box(frame, 0x855031, (i * w) / 4, 0, 0.046, 0.009, h, 0.011);
    box(frame, 0x855031, 0, (i * h) / 4, 0.046, w, 0.009, 0.011);
  }
  box(frame, beam, 0, -h * 0.5 - 0.03, 0.031, w + 0.098, 0.026, 0.099);
}

function entry(g, w) {
  box(g, 0x432a1e, 0, 0.315, 0, w + 0.076, 0.047, 0.112);
  for (const s of [-1, 1]) {
    box(g, beam, s * (w * 0.5 + 0.017), 0.608, -0.021, 0.034, 0.576, 0.099);
    box(g, brass, s * 0.046, 0.556, 0.029, 0.021, 0.068, 0.019);
  }
  box(g, 0x34251b, 0, 0.598, 0.021, 0.018, 0.517, 0.017);
  box(g, pine, 0, 0.89, 0, w + 0.12, 0.063, 0.114);
}

function facade(g, door, court) {
  // The studio supplies the left sliding screen. Close its companion
  // on a second track, retaining the grid, paper and wooden stiles.
  const other = door.clone();
  door.position.x = -0.245;
  other.position.x = 0.245;
  other.position.z += 0.006;
  door.parent.add(other);
  entry(group(g, 0, 0, 0.236), 0.68);
  paving(g, 0, 0.518, 0.403, 0.222, 4);
  for (const s of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      box(g, pine, 0.503 * s + i * 0.041, 0.612, 0.226, 0.01, 0.224, 0.012);
      box(g, pine, 0.503 * s, 0.612 + i * 0.058, 0.227, 0.167, 0.009, 0.012);
    }
    const side = group(g, 0.651 * s, 0, -0.17, (s * Math.PI) / 2);
    const back = group(g, 0.36 * s, 0, -0.561, Math.PI);
    lattice(back, 0, 0.621, 0, 0.327, 0.326);
    box(back, pine, 0.293 * s, 0.622, 0.004, 0.064, 0.727, 0.048);
    if (court && s < 0) {
      box(side, beam, 0, 0.586, 0.007, 0.505, 0.579, 0.037);
      for (const j of [-1, 1]) fit(side, door.clone(), 0.122 * j, 0.039, 0.244, 0.051, 0.521, 0.338);
      entry(group(side, 0, 0, 0.061), 0.481);
      paving(side, 0, 0.163, 0.46, 0.222, 4);
    } else {
      lattice(side, 0, 0.598, 0, 0.398, 0.352);
      box(side, pine, 0, 0.338, 0, 0.776, 0.063, 0.035);
    }
    for (const dir of [-1, 1]) {
      box(side, pine, 0.321 * dir, 0.617, 0, 0.045, 0.73, 0.054);
    }
  }
}

function porch(g) {
  const sill = group(g, 0, 0.297, 0.443);
  box(sill, 0x553520, 0, -0.133, -0.494, 1.531, 0.048, 1.076);
  // Butt the boards together. Subpixel gaps break up into dark dots at game scale.
  for (let i = -2; i <= 2; i++) {
    box(sill, i % 2 ? 0x855031 : 0x935e3b, 0, -0.024, i * 0.051 - 0.078, 1.557, 0.031, 0.051);
  }
  for (const sign of [-1, 1]) {
    const side = group(g, 0.93 * sign, 0, -0.066, (sign * Math.PI) / 2);
    masonry(side, 1.411, 0, 0, 0.155, 10, 2);
    const face = group(g, 0, 0, sign > 0 ? 0.655 : -0.788, sign > 0 ? 0 : Math.PI);
    masonry(face, 1.851, 0, 0, 0.154, 12, 2);
    for (const x of [-0.713, -0.237, 0.237, 0.713]) {
      if (sign < 0 && Math.abs(x) < 0.3) continue;
      const cap = group(g, x, 0.909, sign > 0 ? 0.429 : -0.561);
      box(cap, pine, 0, -0.042, 0, 0.128, 0.067, 0.11);
      box(cap, 0x965439, 0, 0.007, 0, 0.179, 0.044, 0.189);
      box(cap, 0x39665a, 0, 0.038, 0, 0.142, 0.037, 0.23);
      timber(cap, 0x764126, [0, -0.089, 0], [0.14 * Math.sign(x), 0.061, 0], 0.039);
    }
    box(g, pine, 0, 0.969, sign > 0 ? 0.43 : -0.561, 1.624, 0.083, 0.111);
    box(g, pine, 0.712 * sign, 0.965, -0.065, 0.107, 0.085, 1.201);
    const light = group(g, sign * 0.456, 0.796, 0.479);
    round(light, beam, 0, 0.097, 0, 0.008, 0.124, 0.008, 5);
    round(light, 0xb03724, 0, 0.041, 0, 0.068, 0.067, 0.041, 9);
    round(light, 0xc64623, 0, -0.024, 0, 0.046, 0.067, 0.068, 9);
    round(light, 0xe4b15c, 0, 0.008, 0, 0.069, 0.01, 0.069, 9);
    for (const y of [-0.059, 0.075]) round(light, brass, 0, y, 0, 0.048, 0.024, 0.049, 7);
    round(light, team, 0, -0.091, 0, 0.021, 0.041, 0.016, 6);
  }
}

// Continue the studio trunk into the five original maple pads. Each
// spray begins at the nearest wood and each blade has a petiole.
function maple() {
  const tree = recipe('japanese-maple-planter');
  const crown = tree.getObjectByName('MapleCanopy');
  const [wood, pads] = crown.children;
  if (pads?.material.name !== 'Static Accent') throw Error('Unexpected maple canopy');
  const p = wood.geometry.attributes.position;
  const branches = new Branches();
  const centers = [
    [-0.34, 0.16, 0.16],
    [0.3, 0.27, -0.11],
    [-0.12, 0.37, -0.25],
    [0.16, 0.33, 0.22],
    [-0.02, 0.5, -0.02],
  ];
  const colors = [0xb74222, 0x972b22, 0xd35d2e, 0xa73e1c, 0x852621];
  const v = new Vector3();
  for (const [i, xyz] of centers.entries()) {
    const bud = new Vector3(...xyz);
    const start = new Vector3();
    let min = Infinity;
    for (let j = 0; j < p.count; j++) {
      v.fromBufferAttribute(p, j);
      const distance = v.distanceToSquared(bud);
      if (distance < min) {
        start.copy(v);
        min = distance;
      }
    }
    joint(branches, start, bud, 0.022, 0.011);
    for (let j = 0; j < 7; j++) {
      const angle = (2 * Math.PI * j) / 7 + i * 1.958;
      const end = bud
        .clone()
        .addScaledVector(radial(angle, 0.354 * Math.cos(j * 2.4 + i) - 0.102), 0.168 + 0.03 * Math.sin(j * 4.23));
      sprig(branches, 'maple', bud, end, i * 27 + j, 6, colors[(i * 3 + j) % 5], 0.229, 0.51, true);
    }
  }
  crown.remove(pads);
  crown.add(branches.mesh());
  return tree;
}

export function hanok(court) {
  const { root, house: g } = lot(court, 2.044);
  const source = frontage('korean-hanok-pavilion');
  fit(g, source, 0, -0.05, 1.925, 1.57, 1.445);
  const frame = source.getObjectByName('KoreanHanok');
  const parts = frame?.children.slice(13, 27);
  const door = frame?.getObjectByName('LatticeDoor');
  if (
    !door ||
    parts?.length !== 14 ||
    !parts.every((part, i) => part.material?.name === (i > 4 && i % 2 === 0 ? 'Hanok pine' : 'Trim paint'))
  )
    throw Error('Unexpected hanok frame');
  frame.remove(...parts);
  facade(g, door, court);
  porch(g);
  sweptTiles(group(g, 0, 1.012, -0.066), 1.969, 1.601, 0.409, 0.106);
  if (court) {
    fit(root, recipe('bamboo-shishi-odoshi-basin'), 0.529, 0.718, 0.337, 0.312, 0.477);
  } else {
    fit(g, maple(), -0.61, 0.689, 0.567, 0.482, 0.697, 0.15);
    box(g, 0x9c8e7b, -0.586, 0.073, 0.71, 0.339, 0.146, 0.198);
    box(g, 0xb2a289, -0.586, 0.144, 0.711, 0.371, 0.014, 0.222);
    const staff = group(g, 1.037, 0, -0.736, 3.03);
    round(staff, 0x615143, 0, 0.109, 0, 0.073, 0.218, 0.064);
    round(staff, 0x66422c, 0, 0.576, 0, 0.018, 0.867, 0.016);
    flag(staff, 0, 0.986, 0, 0.715);
  }
  box(g, team, -0.714, 0.676, 0.475, 0.081, 0.235, 0.022);
  box(g, brass, -0.714, 0.599, 0.488, 0.084, 0.013, 0.008);
  return root;
}
