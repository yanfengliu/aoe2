import { Faces } from './faces.mjs';
import { box, brass, door, fit, group, light, round, timber } from './joinery.mjs';
import { recipe } from './studio.mjs';
import { masonry, paving } from './masonry.mjs';
import { steps } from './council.mjs';
import { drape } from './drape.mjs';
import { clay, tiledGable } from './tiles.mjs';
import { markSurface } from './finishes.mjs';

const marble = 0xe1d6bc,
  rust = 0x9d452b,
  blue = 0x375160;

// Each shaft narrows toward its neck. Paired faces make a recessed
// channel between adjacent ribs, so the flutes follow the light.
function columns(g) {
  const shafts = new Faces();
  for (const s of [-1, 1]) {
    const row = [-1.314, -0.748, -0.181, 0.385, 0.952].map((z) => [s * 1.236, z]);
    for (const z of [-1.314, 0.952]) row.push([s * 0.416, z]);
    for (const [x, z] of row) {
      const at = (i, y, r) => [x + r * Math.cos((i * Math.PI) / 14), y, z + r * Math.sin((i * Math.PI) / 14)];
      for (let i = 0; i < 28; i++) {
        const end = i % 2 === 1;
        const point = (q, y, r) => at(q, y, q % 2 ? r * 0.887 : r);
        for (const [y, b, h, a] of [
          [0.517, 0.129, 1.011, 0.127],
          [1.011, 0.127, 1.871, 0.11],
        ]) {
          shafts.quad(
            end ? 0xcfbda2 : 0xe0d0b4,
            point(i, y, b),
            point(i, h, a),
            point(i + 1, h, a),
            point(i + 1, y, b),
          );
        }
      }
      round(g, light, x, 0.503, z, 0.145, 0.069, 0.139, 12);
      round(g, marble, x, 1.899, z, 0.108, 0.119, 0.149, 12);
      round(g, 0xb5a389, x, 1.842, z, 0.118, 0.026, 0.118, 12);
    }
  }
  shafts.addTo(g);
}

function pediment(g, side) {
  const front = group(g, 0, 0, side > 0 ? 1.085 : -1.448, side > 0 ? 0 : Math.PI);
  const f = new Faces();
  f.triangle(blue, [-1.324, 2.503, 0.009], [1.324, 2.503, 0.009], [0, 3.076, 0.009]);
  for (let i = 0; i < 16; i++) {
    const ray = (j, r, z) => [r * Math.cos((j * Math.PI) / 8), 2.724 + r * Math.sin((j * Math.PI) / 8), z];
    f.triangle(
      i % 2 ? 0xc38945 : 0xefba64,
      ray(i - 0.248, 0.089, 0.029),
      ray(i, 0.167, 0.054),
      ray(i + 0.248, 0.089, 0.029),
    );
  }
  f.addTo(front);
  round(front, brass, 0, 2.724, 0.035, 0.094, 0.067, 0.085, 16).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    timber(front, marble, [0, 3.15, 0.028], [s * 1.546, 2.465, 0.028], 0.061, 0.133);
    for (let j = 0; j < 5; j++) {
      const u = j * 0.145 + 0.252;
      box(front, j % 2 ? marble : light, s * u, 2.623 - u * 0.084, 0.016, 0.097, 0.081, 0.033).rotation.z = 0.7;
    }
  }
}

function cornice(g) {
  for (let k = 0; k < 4; k++) {
    const wall = group(g, 0, 0, -0.181, (k * Math.PI) / 2);
    const end = k % 2 === 0,
      z = end ? 1.297 : 1.45;
    const n = end ? 7 : 6;
    box(wall, blue, 0, 2.279, z, 2 * (end ? 1.436 : 1.276), 0.149, 0.027);
    for (let j = -n; j <= n; j++) {
      const x = ((end ? 1.337 : 1.187) * j) / n;
      box(wall, j % 2 ? light : marble, x, 2.278, z + 0.02, 0.104, 0.166, 0.041);
      box(wall, marble, x, 2.365, z + 0.031, 0.137, 0.034, 0.068);
    }
    box(wall, rust, 0, 2.197, z + 0.011, 2 * (end ? 1.451 : 1.304), 0.035, 0.055);
  }
  for (const s of [-1, 1]) {
    pediment(g, s);
    box(g, 0x965033, s * 1.598, 2.43, -0.181, 0.125, 0.117, 2.765);
    const wall = group(g, s * 0.818, 0, -0.243, (s * Math.PI) / 2);
    masonry(wall, 1.597, 0.005, 0.529, 1.365, 7, 9);
    drape(g, s * 1.237, 2.024, 1.125, 0.353, 0.925);
  }
  tiledGable(group(g, 0, 2.468, -0.181), 3.357, 2.843, 0.748, clay, 0.205);
}

export function lagoonAbbey() {
  const root = group();
  const rise = paving(root, 3.874, 3.825);
  const g = group(root, 0, rise, 0);
  const building = recipe('greek-doric-temple');
  fit(g, building, 0, -0.161, 3.465, 3.11, 3.236);
  const kit = building.getObjectByName('GreekDoricTemple');
  if (!kit?.getObjectByName('SanctumDoor') || kit.children[38]?.geometry?.type !== 'ExtrudeGeometry')
    throw Error('Unexpected temple pediment');
  // Retain the chamber, three stone courses, capitals, architraves and pediments.
  kit.remove(...kit.children.filter((_, i) => i >= 39 || (i >= 4 && i <= 6) || (i >= 7 && i <= 34 && i % 2 === 1)));
  // Seat the projecting upper stone course on the full frieze.
  box(g, marble, 0, 2.347, -0.182, 2.928, 0.052, 2.645);
  columns(g);
  steps(g, 0, 1.097, 1.153, 0.485, 7, 0.092);
  markSurface(g, 'stone');
  door(g, 0, 0.49, 0.567, 0.469, 0.797);
  for (const x of [-0.679, 0.679]) box(g, light, x, 1.183, 0.559, 0.084, 1.424, 0.066);
  box(g, marble, 0, 1.457, 0.58, 0.802, 0.106, 0.201);
  const back = group(g, 0, 0, -1.047, Math.PI);
  masonry(back, 1.624, 0.006, 0.531, 1.373, 7, 9);
  cornice(g);
  return root;
}
