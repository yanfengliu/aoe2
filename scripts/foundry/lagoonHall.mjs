import { markSurface } from './finishes.mjs';
import { verdigris } from './copper.mjs';
import { Faces } from './faces.mjs';
import { box, door, fit, flag, group, light, panel, round, stone } from './joinery.mjs';
import { hipTiles } from './hipTiles.mjs';
import { frontage } from './dwellings.mjs';
import { masonry } from './masonry.mjs';
import { drape } from './drape.mjs';
import { plaza, steps } from './council.mjs';

const stonework = 0xe7d7b6;

// Each pier carries half the spring of two adjoining arches.
// Turn the soffit under the balcony so it reads from below.
function arch(parent, x, w) {
  const face = group(parent, x, 0.74, 0.991);
  const f = new Faces();
  const p = (u, z, r) => [0.5 * w * Math.sin(u), r * Math.cos(u), z];
  const top = (u, z) => [0.5 * w * Math.sin(u), 0.255, z];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11 - 0.5) * Math.PI,
      b = a + Math.PI / 11;
    const h = i === 5 ? 0.249 : 0.226;
    for (const sign of [-1, 1]) {
      const z = sign * 0.069;
      f.quad(i % 2 ? 0xc7af8d : 0xd4bea2, p(a, z, 0.166), p(b, z, 0.166), p(b, z, h), p(a, z, h), sign < 0);
      f.quad(stonework, p(a, z, h), p(b, z, h), top(b, z), top(a, z), sign < 0);
    }
    f.quad(0x856850, p(a, -0.069, 0.166), p(b, -0.069, 0.166), p(b, 0.069, 0.166), p(a, 0.069, 0.166));
  }
  f.addTo(face);
}

function arcade(g) {
  box(g, 0xae997d, 0, 0.091, 0.818, 2.25, 0.182, 0.713);
  box(g, stonework, 0, 0.172, 0.892, 2.33, 0.037, 0.604);
  for (let i = -1; i <= 1; i++) arch(g, 0.74 * i, 0.74);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.74;
    round(g, 0xd7b894, x, 0.461, 0.991, 0.07, 0.526, 0.056, 9);
    box(g, light, x, 0.235, 0.991, 0.159, 0.098, 0.171);
    box(g, stonework, x, 0.701, 0.991, 0.161, 0.081, 0.183);
    round(g, stone, x, 0.651, 0.991, 0.061, 0.059, 0.094, 8);
    box(g, stonework, x, 1.151, 1.003, 0.108, 0.273, 0.114);
  }
  box(g, 0x9b7758, 0, 0.985, 0.865, 2.36, 0.076, 0.445);
  box(g, stonework, 0, 1.023, 0.875, 2.428, 0.047, 0.471);
  for (let j = -8; j <= 8; j++) {
    box(g, 0x8d5744, j * 0.127, 1.134, 0.994, 0.038, 0.19, 0.048);
  }
  box(g, light, 0, 1.246, 0.985, 2.296, 0.049, 0.132);
  for (const sign of [-1, 1]) {
    box(g, light, sign * 1.11, 1.246, 0.841, 0.108, 0.049, 0.39);
    box(g, stonework, sign * 1.11, 1.135, 0.748, 0.098, 0.232, 0.111);
    for (let j = 0; j < 2; j++) box(g, 0x845239, sign * 1.11, 1.13, 0.827 + j * 0.078, 0.051, 0.202, 0.039);
    box(g, stonework, sign * 1.11, 0.904, 0.872, 0.107, 0.148, 0.253);
    box(g, stonework, sign * 1.11, 0.54, 0.758, 0.124, 0.743, 0.141);
    drape(g, 0.738 * sign, 1.238, 1.119, 0.249, 0.523);
  }
  steps(g, 0, 1.182, 1.731, 0.186);
}

function palace(g) {
  const kit = frontage('venetian-canal-palazzo');
  fit(g, kit, 0, -0.096, 3.612, 3.692, 3.104, -0.112);
  const block = kit.getObjectByName('VenetianPalazzo');
  const gone = [0, 2, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 47, 48].map((j) => block.children[j]);
  if (gone.at(-1)?.name !== 'MooringPoles' || !block.getObjectByName('CanalGate')) throw Error('Unexpected palazzo');
  // Leave the projecting dentils below the tiles. The studio
  // model set the parapet up through the old unpitched surface.
  const trim = block.children.slice(49);
  if (trim.length !== 9 || !trim.every((c) => c.material?.name === 'Istrian marble'))
    throw Error('Unexpected palazzo trim');
  block.remove(...gone, ...trim);
  box(g, stonework, 0, 2.601, 0.639, 2.259, 0.075, 0.082);
  for (let j = -8; j <= 8; j++) box(g, 0xb89c79, j * 0.125, 2.643, 0.671, 0.068, 0.074, 0.126);
  // The middle storey opens onto a glazed gallery.
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.346;
    box(g, 0x855031, x, 1.424, 0.648, 0.022, 0.642, 0.024);
    for (let j = 0; j < 2; j++) {
      box(g, 0x855031, x, 1.326 + j * 0.229, 0.654, 0.282, 0.026, 0.026);
    }
  }
  box(g, 0xd6c0a0, 0, 0.821, 0.53, 2.072, 1.422, 0.219);
  // Keep the main entrance visible beneath the balcony from overhead.
  box(g, 0xdac8aa, 0, 0.552, 0.699, 0.722, 0.797, 0.172);
  door(g, 0, 0.189, 0.762, 0.498, 0.717);
  for (const s of [-1, 1]) {
    panel(g, s * 0.694, 0.581, 0.634, 0.232, 0.383);
    const side = group(g, 1.034 * s, 0, -0.13, (s * Math.PI) / 2);
    for (const y of [0.57, 1.397, 2.217]) {
      for (const z of [-0.49, 0, 0.49]) panel(side, z, y, 0.002, 0.241, 0.367);
    }
    for (let j = 0; j < 3; j++) {
      box(side, 0xb18e65, 0, 0.285 + j * 0.818, 0, 1.472, 0.041, 0.025);
    }
    masonry(side, 1.658, 0.081, 0.014, 0.167, 9, 2);
  }
  const back = group(g, 0, 0, -0.838, Math.PI);
  for (const y of [0.556, 1.412, 2.204]) {
    for (const x of [-0.71, 0, 0.71]) panel(back, x, y, 0, 0.279, 0.354);
  }
  masonry(back, 2.219, 0.098, 0.019, 0.159, 11, 2);
  hipTiles(group(g, 0, 2.69, -0.128), 2.447, 1.86, 0.421, 0.183);
  arcade(g);
}

function tower(g) {
  const kit = frontage('town-clock-tower');
  fit(g, kit, 0, 0, 1.439, 1.53, 3.503);
  const body = kit.getObjectByName('ClockTower');
  const cap = body.children[16],
    pendulum = body.getObjectByName('Pendulum');
  if (!cap || !pendulum) throw Error('Unexpected clock tower');
  body.remove(pendulum, cap);
  box(g, 0xb59673, 0, 0.673, 0, 0.852, 1.056, 0.901);
  box(g, 0xc6ab80, 0, 0.643, 0.49, 0.605, 0.977, 0.164);
  door(g, 0, 0.169, 0.562, 0.422, 0.724);
  steps(g, 0, 0.575, 0.647, 0.161);
  box(g, 0xe4d1a2, 0, 1.082, 0.551, 0.675, 0.081, 0.193);
  for (let i = 0; i < 4; i++) {
    const side = group(g, 0, 0, 0, (i * Math.PI) / 2);
    if (i !== 0) {
      panel(side, 0, 0.687, i % 2 ? 0.42 : 0.445, 0.278, 0.421);
      panel(side, 0, 1.657, i % 2 ? 0.402 : 0.427, 0.227, 0.377);
    }
    for (const s of [-1, 1]) {
      box(side, 0xdbca9e, s * 0.338, 1.678, i % 2 ? 0.4 : 0.422, 0.074, 0.626, 0.073);
    }
  }
  const roof = group(g, 0, 2.697, 0);
  hipTiles(roof, 1.025, 1.084, 0.701, 0.175, verdigris);
  markSurface(roof, 'metal');
  flag(g, 0, 3.446, 0, 0.921);
}

export function lagoonHall() {
  const { root, hall } = plaza();
  palace(group(hall, -0.396, 0, 0.01));
  tower(group(hall, 1.174, 0, -0.219));
  return root;
}
