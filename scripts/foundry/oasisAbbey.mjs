import { box, brass, door, fit, group, light, round, stone } from './joinery.mjs';
import { masonry, paving } from './masonry.mjs';
import { recipe } from './studio.mjs';
import { steps } from './council.mjs';
import { drape } from './drape.mjs';
import { screen } from './reedwork.mjs';
import { Faces } from './faces.mjs';
import { dome } from './copper.mjs';

const azurite = 0x306471,
  glaze = 0x298284,
  ivory = 0xe7cea5,
  field = 0xc6a374;

function minaret(root) {
  const g = group(root, -1.322, 0, -0.715);
  const n = 12;
  for (const [c, y, w, h, t] of [
    [stone, 0.148, 0.402, 0.296, 0.376],
    [ivory, 0.829, 0.358, 1.187, 0.309],
    [azurite, 1.426, 0.338, 0.094, 0.34],
    [ivory, 1.918, 0.314, 0.958, 0.269],
    [light, 2.383, 0.281, 0.137, 0.382],
    [field, 2.466, 0.407, 0.058, 0.432],
    [ivory, 2.941, 0.213, 0.926, 0.201],
    [glaze, 3.354, 0.254, 0.139, 0.232],
    [light, 3.454, 0.295, 0.062, 0.276],
  ])
    round(g, c, 0, y, 0, w, h, t, n);
  for (let i = 0; i < n; i++) {
    const face = group(g, 0, 0, 0, (Math.PI * (2 * i + 1)) / n);
    box(face, field, 0, 2.555, 0.372, 0.209, 0.151, 0.058);
    box(face, light, 0, 2.646, 0.376, 0.214, 0.042, 0.061);
    box(face, azurite, 0, 2.554, 0.402, 0.128, 0.068, 0.012);
    box(face, 0x483733, 0, 3.019, 0.198, 0.058, 0.262, 0.019);
    box(face, 0xbf976c, 0, 1.825, 0.292, 0.069, 0.691, 0.031).rotation.x = -0.044;
    box(face, ivory, 0, 1.427, 0.324, 0.057, 0.057, 0.033).rotation.z = Math.PI / 4;
  }
  dome(g, 0, 3.48, 0, 0.265, 0.412, 10, 5);
}

function mosaic(g) {
  const f = new Faces();
  // A continuous row of glazed stars. Inset the eight ceramic points
  // around a raised ochre centre and bind the strip with two stone rails.
  for (let j = -4; j <= 4; j++) {
    const x = j * 0.14,
      y = 1.505;
    const at = (i, r, z) => [x + r * Math.cos((i * Math.PI) / 8), y + r * Math.sin((i * Math.PI) / 8), z];
    for (let k = 0; k < 16; k++) {
      f.triangle(
        k % 2 ? 0x7eb6af : 0xf2d694,
        [x, y, 0.043],
        at(k, k % 2 ? 0.032 : 0.066, 0.017),
        at(k + 1, k % 2 ? 0.066 : 0.032, 0.017),
      );
    }
  }
  f.addTo(g);
}

function portal(root) {
  const g = group(root, -0.063, 0, 1.049);
  box(g, field, 0, 0.814, -0.366, 1.439, 1.609, 0.724);
  box(g, azurite, 0, 0.917, -0.005, 1.299, 1.379, 0.049);
  box(g, ivory, 0, 0.816, 0.022, 0.956, 1.111, 0.032);
  box(g, stone, 0, 0.141, -0.296, 1.534, 0.282, 0.756);
  door(g, 0, 0.287, 0.026, 0.579, 1.043);
  for (const s of [-1, 1]) {
    box(g, ivory, s * 0.685, 0.826, 0.028, 0.097, 1.543, 0.113);
    box(g, glaze, s * 0.718, 1.502, 0.047, 0.133, 0.188, 0.172);
    drape(g, s * 0.687, 1.48, 0.135, 0.244, 0.825);
  }
  box(g, light, 0, 1.654, -0.331, 1.594, 0.109, 0.934);
  for (const y of [1.402, 1.608]) box(g, ivory, 0, y, 0.03, 1.341, 0.034, 0.057);
  mosaic(g);
  steps(g, 0, 0.063, 1.042, 0.28, 4, 0.138);
}

export function oasisAbbey() {
  const root = group();
  const rise = paving(root, 3.869, 3.787);
  const g = group(root, 0, rise, 0);
  const kit = recipe('turkish-domed-hammam');
  fit(g, kit, -0.063, -0.328, 2.544, 2.474, 2.922);
  const drum = kit.getObjectByName('TurkishHammam');
  if (drum?.children[1]?.geometry?.parameters?.radialSegments !== 8) throw Error('Unexpected sanctuary walls');
  drum.remove(drum.children[0], ...drum.children.slice(3));
  const apse = group(g, -0.063, 0, -0.414);
  round(apse, stone, 0, 0.094, 0, 1.271, 0.188, 1.219);
  round(apse, light, 0, 0.199, 0, 1.237, 0.044, 1.213);
  for (let i = 0; i < 8; i++) {
    const wall = group(apse, 0, 0, 0, (Math.PI * (2 * i + 1)) / 8);
    // Follow each facet of the tapered drum. Bed the grille in a
    // projecting frame so the window remains attached at every corner.
    box(wall, field, 0, 0.848, 1.027, 0.782, 1.268, 0.108);
    masonry(wall, 0.781, 1.081, 0.212, 0.308, 5, 4);
    screen(wall, 0, 0.962, 1.079, 0.445, 0.602, true);
    box(wall, azurite, 0, 1.371, 1.096, 0.806, 0.113, 0.056);
    for (let j = -2; j <= 2; j++)
      box(wall, j % 2 ? 0xb78846 : ivory, j * 0.146, 1.368, 1.126, 0.064, 0.064, 0.031).rotation.z = 0.785;
  }
  round(apse, azurite, 0, 1.635, 0, 1.053, 0.129, 1.048, 16);
  round(apse, light, 0, 1.714, 0, 1.081, 0.047, 1.073, 16);
  dome(apse, 0, 1.746, 0, 1.022, 1.04, 16, 7);
  round(apse, brass, 0, 2.982, 0, 0.039, 0.193, 0.018);
  portal(g);
  minaret(g);
  return root;
}
