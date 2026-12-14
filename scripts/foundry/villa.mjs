import { beam, box, fit, flag, group, light, round, stone, team, timber } from './joinery.mjs';
import { door, panel } from './windows.mjs';
import { frontage } from './dwellings.mjs';
import { lot, lantern, paving } from './houseLot.mjs';
import { hipTiles } from './hipTiles.mjs';
import { Faces } from './faces.mjs';
import { clay } from './tiles.mjs';
import { recipe } from './studio.mjs';

// Keep the kit's potted cypress as a dark inner crown, and carry
// fans of young shoots past the cone silhouette.
function cypress(g, x) {
  const tips = new Faces();
  const greens = [0x36512d, 0x425d33, 0x536837, 0x28432c, 0x3a5731];
  for (let row = 0; row < 8; row++) {
    const y = 0.206 + row * 0.051;
    const radius = 0.083 - 0.007 * row;
    for (let i = 0; i < 9; i++) {
      const a = ((i + row * 0.41) * Math.PI * 2) / 9;
      const point = (r, h, d) => [x + r * Math.cos(a + d), y + h, 0.357 + r * Math.sin(a + d)];
      const foot = point(0.51 * radius, -0.021, 0);
      const tip = point(radius * 1.26, 0.077 + 0.022 * Math.sin(i * 17 + row), 0.19);
      const outer = point(radius * 1.38, 0.023, 0.08);
      for (const side of [-1, 1]) {
        const edge = point(radius, 0.039, side * 0.52);
        const color = greens[(i + side * row + row + 9) % greens.length];
        tips.triangle(color, foot, side > 0 ? outer : edge, side > 0 ? edge : outer);
        tips.triangle(color, tip, side > 0 ? edge : outer, side > 0 ? outer : edge);
      }
    }
  }
  tips.addTo(g);
}

function loggia(g) {
  for (let i = -1; i <= 1; i += 2) {
    const x = -0.028 + i * 0.31;
    box(g, stone, x, 0.104, 0.38, 0.097, 0.069, 0.096);
    round(g, 0xcfc4b0, x, 0.284, 0.38, 0.034, 0.319, 0.029, 10);
    box(g, light, x, 0.444, 0.38, 0.092, 0.041, 0.093);
    box(g, stone, x, 0.464, 0.38, 0.113, 0.026, 0.132);
  }
  box(g, beam, -0.027, 0.48, 0.361, 0.882, 0.025, 0.094);
  const plane = group(g, -0.027, 0.498, 0.357);
  plane.rotation.x = 0.23;
  box(plane, 0x743d2a, 0, 0, 0, 0.922, 0.032, 0.228);
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 0.077;
    box(plane, clay[i % 8], x, 0.019, 0, 0.074, 0.011, 0.237);
    round(plane, clay[(i + 3) % 8], x - 0.038, 0.023, 0, 0.011, 0.241, 0.013, 6).rotation.x = Math.PI / 2;
  }
  door(g, -0.03, 0.077, 0.246, 0.221, 0.398);
  lantern(g, -0.224, 0.38, 0.25);
  paving(g, -0.03, 0.488, 0.373, 0.077, 2);
}

function facade(g, court) {
  const right = group(g, 0.706, 0, -0.098, Math.PI / 2);
  panel(right, 0, 0.986, 0, 0.138, 0.212);
  panel(right, 0, 0.536, 0, 0.162, 0.211);
  const left = group(g, -0.493, 0, -0.05, -Math.PI / 2);
  if (court) door(left, 0, 0.077, 0, 0.225, 0.398);
  else panel(left, 0.103, 0.328, 0.001, 0.16, 0.187);
  panel(left, -0.062, 0.651, 0.001, 0.171, 0.217);
  const back = group(g, -0.026, 0, -0.345, Math.PI);
  for (const x of [-0.285, 0, 0.285]) {
    panel(back, x, 0.673, 0.003, 0.139, 0.177);
    panel(back, x, 0.284, 0.003, 0.138, 0.174);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = 0.505 + s * 0.063;
      box(g, i % 2 ? 0x3a5235 : 0x546647, x, 0.93 + i * 0.035, 0.097, 0.105, 0.029, 0.018);
    }
  }
  for (const side of [-1, 1]) {
    const tower = group(g, 0.505, 0, -0.098, (side * Math.PI) / 2);
    box(tower, 0xc8a979, 0, 1.186, 0.203, 0.345, 0.029, 0.026);
  }
  const jamb = group(g, 0.505, 0.783, 0.085);
  box(jamb, team, 0, 0, 0, 0.153, 0.191, 0.02);
  box(jamb, 0xd7ab67, 0, -0.069, 0.011, 0.16, 0.019, 0.012);
}

function portico(g) {
  for (const s of [-1, 1]) {
    const x = -0.078 + s * 0.258;
    box(g, light, x, 0.063, 0.768, 0.078, 0.126, 0.078);
    box(g, beam, x, 0.316, 0.768, 0.049, 0.444, 0.051);
    timber(g, beam, [x, 0.389, 0.767], [x, 0.535, 0.593], 0.034);
    box(g, beam, x, 0.531, 0.56, 0.056, 0.042, 0.498);
  }
  box(g, beam, -0.078, 0.496, 0.764, 0.613, 0.056, 0.047);
  for (let i = 0; i < 6; i++) {
    const z = 0.361 + 0.086 * i;
    box(g, 0x815635, -0.078, 0.572, z, 0.67, 0.041, 0.037);
  }
  const strip = group(g, -0.078, 0.602, 0.568);
  for (let i = -2; i <= 2; i++) box(strip, i % 2 ? 0xe9cea2 : 0xb45333, i * 0.107, 0, 0, 0.106, 0.014, 0.49);
  paving(g, -0.078, 0.468, 0.365, 0.077, 4);
  fit(g, recipe('mediterranean-olive-urn'), 0.427, 0.658, 0.281, 0.281, 0.497);
}

export function villa(court) {
  const { root, house: g } = lot(court);
  if (court) {
    g.scale.set(1.023, 1, 1.171);
    g.position.set(-0.041, 0, -0.148);
  }
  const source = frontage('tuscan-stone-villa');
  fit(g, source, 0, -0.05, 1.925, 1.57, 1.445);
  const body = source.getObjectByName('TuscanVilla');
  const replace = [2, 3, 4, 5, 6, 7, 8, 11, 36, 37, 38].map((i) => body?.children[i]);
  if (!replace.every((m) => ['Siena travertine', 'Trim paint'].includes(m?.material?.name)))
    throw Error('Unexpected villa');
  body.remove(...replace);
  hipTiles(group(g, -0.027, 0.836, -0.05), 1.019, 0.775, 0.25, 0.081);
  hipTiles(group(g, 0.505, 1.259, -0.098), 0.464, 0.402, 0.179, 0.059);
  for (const x of [-0.455, 0.591]) cypress(g, x);
  loggia(g);
  facade(g, court);
  if (court) portico(root);
  else {
    box(root, beam, 0.696, 0.961, 0.021, 0.218, 0.048, 0.068);
    box(root, beam, 0.696, 1.074, 0.021, 0.218, 0.041, 0.058);
    flag(group(root, 0.778, 0.936, 0.011, 1.219), 0, 0, 0, 0.591);
    fit(root, recipe('mediterranean-olive-urn'), 0.488, 0.686, 0.29, 0.296, 0.488);
  }
  return root;
}
