import { Mesh, Vector3, TubeGeometry, TorusGeometry, CatmullRomCurve3, MeshStandardMaterial } from 'three';
import { recipe } from './studio.mjs';
import { beam, box, barrel, flag, group, wood, oak, timber, fit, round } from './joinery.mjs';
import { blueSlate, tiledGable } from './tiles.mjs';
import { yard } from './paddock.mjs';
import { hanging } from './tracery.mjs';
import { shavings, trunk } from './roundwood.mjs';

const mid = -0.267;
const { sin, cos } = Math;
const hemp = new MeshStandardMaterial({ color: 0xd0ac72 });
function frame(g) {
  // Separate the six posts, three bents and two wall plates of the
  // sawmill from the original platform, motor and steel roof.
  const shed = recipe('rural-sawmill-shed').getObjectByName('SawmillShed');
  const timbers = shed.children.filter((part) => part.material?.color.getHex() === 0x9e734c && part.position.y > 0.4);
  if (timbers.length !== 26) throw new Error('Missing sawmill framing');
  const fitted = group(g, 0, 0.073 - 0.2 * 0.632, mid);
  fitted.scale.set(0.667, 0.632, 0.619);
  fitted.add(...timbers);
  for (const x of [-0.827, 0, 0.827]) {
    for (const side of [-1, 1]) {
      const z = mid + side * 0.52;
      box(g, 0x443f39, x, 0.113, z, 0.091, 0.079, 0.083);
      box(g, beam, x, 0.817, z, 0.089, 0.028, 0.083);
      for (const end of [-1, 1]) {
        if (Math.abs(x + end * 0.181) > 0.841) continue;
        timber(g, wood, [x, 0.703, z], [x + end * 0.213, 0.925, z], 0.039, 0.037);
      }
    }
  }
  hanging(g, -0.826, 0.909, 0.307, 0.186, 0.347);
  hanging(g, 0.824, 0.909, 0.307, 0.186, 0.347);
}

function roof(g) {
  const rise = 0.524,
    run = 0.641,
    span = 2.034;
  const eave = 0.943;
  const pitch = Math.atan2(rise, run);
  const top = group(g, 0, eave, mid, Math.PI / 2);
  tiledGable(top, 2 * run, span, rise, blueSlate, 0.117);
  for (const side of [-1, 1]) {
    const lining = group(top, side * run * 0.5, rise * 0.5, 0);
    lining.rotation.z = -side * pitch;
    const length = Math.hypot(run, rise);
    box(lining, beam, 0, -0.028, 0, length + 0.031, 0.049, span);
    for (let i = -5; i <= 5; i++) box(lining, wood, 0, -0.069, 0.19 * i, length + 0.013, 0.045, 0.04);
    for (const z of [-span * 0.5, span * 0.5]) box(lining, oak, 0, -0.009, z, length + 0.029, 0.067, 0.041);
    box(top, wood, side * (run - 0.027), -0.029, 0, 0.049, 0.083, span);
  }
  flag(g, 0.26, eave + rise + 0.024, mid, 0.584);
}
function logStack(g) {
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3 - row; i++) {
      const seed = row * 3 + i;
      const z = 0.637 + (i - (2 - row) * 0.5) * 0.174;
      trunk(
        g,
        -0.351 + 0.036 * Math.sin(seed * 9),
        0.162 + row * 0.148,
        z,
        1.221 + 0.103 * Math.cos(seed * 6.61),
        0.089,
        seed,
      );
    }
  }
}

// Straight boards dry in courses with stickers between layers.
function dryingRack(g) {
  const timberColors = [0xd5a367, 0xbc8552, 0xd29659, 0xa57448, 0xc9925d];
  const rack = group(g, 0.475, 0.073, -0.296);
  for (const s of [-1, 1]) box(rack, beam, s * 0.281, 0.043, 0, 0.084, 0.086, 0.754);
  for (let row = 0; row < 7; row++) {
    const y = 0.086 + row * 0.062;
    if (row) for (const s of [-1, 1]) box(rack, wood, s * 0.274, y - 0.01, 0, 0.041, 0.02, 0.662);
    for (let col = 0; col < 4; col++) {
      const n = row * 4 + col;
      const length = 0.744 + 0.093 * cos(n * 13);
      const x = 0.035 * sin(n * 2.43);
      const material = timberColors[(row + col * 3) % timberColors.length];
      const z = (col - 1.5) * 0.153;
      box(rack, material, x, y + 0.021, z, length, 0.042, 0.144);
      box(rack, 0xe0ab68, x + length * 0.5, y + 0.021, z, 0.002, 0.039, 0.142);
    }
  }
}

function binding(g, x) {
  const string = group(g, x, 0, 0);
  const r = 0.095;
  const path = [];
  for (const [y, z, start] of [
    [0.162, 0.811, -Math.PI / 2],
    [0.458, 0.637, Math.PI / 6],
    [0.162, 0.463, (5 * Math.PI) / 6],
  ]) {
    for (let j = 0; j <= 6; j++) {
      const a = start + (j * Math.PI) / 9;
      path.push(new Vector3(0, y + r * sin(a), z + r * cos(a)));
    }
  }
  const cord = new Mesh(new TubeGeometry(new CatmullRomCurve3(path, true), 36, 0.009, 5, true), hemp);
  string.add(cord);
}

function finish(g) {
  dryingRack(g);
  for (const x of [-0.745, 0.034]) binding(g, x);
  trunk(g, 0.492, 0.237, 0.555, 0.328, 0.132, 38, true);
  box(g, 0xe0ab68, 0.475, 0.421, 0.56, 0.168, 0.039, 0.082).rotation.y = 0.17;
  for (let i = 0; i < 6; i++) {
    const p = group(g, 0.412 + 0.141 * cos(i * 6.92), 0.085, 0.715 + 0.056 * sin(i * 9.03), i * 1.89);
    box(p, i % 2 ? 0xc5884a : 0xe8b86f, 0, 0, 0, 0.067 + 0.046 * cos(i * 9), 0.026, 0.021);
  }
  const peg = group(g, 0.829, 0.696, 0.255);
  round(peg, oak, 0.064, 0, 0, 0.019, 0.122, 0.016, 6).rotation.z = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const roll = new Mesh(new TorusGeometry(0.102 + i * 0.009, 0.009, 5, 16), hemp);
    roll.scale.y = 1.46;
    roll.rotation.y = Math.PI / 2;
    roll.position.set(0.044 + 0.017 * i, -0.021 - roll.scale.y * (0.102 + i * 0.009), 0);
    peg.add(roll);
  }
  const plank = group(g, -0.409, 0.435, -0.091, -0.07);
  box(plank, 0xd5a367, 0, 0.019, 0, 0.702, 0.038, 0.13);
  box(plank, 0xe0ab68, -0.143, 0.049, 0, 0.217, 0.022, 0.099);
  box(plank, 0x443f39, -0.091, 0.071, 0, 0.047, 0.032, 0.087);
  shavings(g, 0.469, 0.57, 0.321, 106, 3);
  shavings(g, -0.322, 0.15, 0.312, 56, 1);
}
export function logging() {
  const g = yard(2.26, 1.97);
  frame(g);
  roof(g);
  logStack(g);
  const bench = recipe('trestle-workbench');
  fit(g, bench, -0.373, -0.143, 0.604, 0.452, 0.521, 0.073);
  barrel(g, 0.84, 0.073, 0.649, 0.327);
  finish(g);
  return g;
}
