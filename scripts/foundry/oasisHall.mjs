import { box, door, fit, flag, group, light, round, stone } from './joinery.mjs';
import { plaza, steps } from './council.mjs';
import { dome } from './copper.mjs';
import { masonry } from './masonry.mjs';
import { drape } from './drape.mjs';
import { screen } from './reedwork.mjs';
import { recipe } from './studio.mjs';
const sand = 0xe3bc8b,
  plaster = 0xd8ac77,
  teal = 0x38746e;
function gallery(g) {
  const drum = group(g, 0, 1.334, -0.242);
  const n = 12;
  round(drum, stone, 0, 0.097, 0, 1.123, 0.161, 1.066, n);
  round(drum, sand, 0, 0.474, 0, 1.029, 0.704, 0.997, n);
  round(drum, teal, 0, 0.811, 0, 1.049, 0.109, 1.067, n);
  round(drum, light, 0, 0.887, 0, 1.092, 0.067, 1.079, n);
  for (let i = 0; i < n; i++) {
    const wall = group(drum, 0, 0, 0, ((i + 0.5) * 2 * Math.PI) / n);
    box(wall, teal, 0, 0.402, 0.985, 0.247, 0.377, 0.048);
    box(wall, 0x443026, 0, 0.407, 1.012, 0.19, 0.315, 0.016);
    box(wall, light, 0, 0.202, 1.002, 0.322, 0.039, 0.132);
    for (let j = 0; j < 2; j++) box(wall, 0x9f6137, 0, 0.356 + j * 0.102, 1.034, 0.202, 0.015, 0.022);
    for (let j = -1; j <= 1; j++) box(wall, 0xb48552, j * 0.051, 0.408, 1.023, 0.014, 0.319, 0.019);
    for (let j = -2; j <= 2; j++)
      box(wall, 0xc28942, j * 0.109, 0.816, 1.026, 0.071, 0.071, 0.026).rotation.z = Math.PI / 4;
  }
  dome(drum, 0, 0.928, 0, 1.014, 0.943);
  flag(drum, 0, 1.978, 0, 0.91);
}
function tower(g, s) {
  const p = group(g, s * 1.237, 0, 0.042);
  box(p, plaster, 0, 0.644, 0, 0.893, 1.207, 1.732);
  box(p, 0xb19c84, 0, 0.109, 0, 0.941, 0.218, 1.891);
  box(p, teal, 0, 1.167, 0, 0.934, 0.084, 1.778);
  box(p, sand, 0, 1.261, 0, 0.983, 0.116, 1.86);
  door(p, 0, 0.226, 0.859, 0.363, 0.729);
  steps(p, 0, 0.921, 0.565, 0.212, 4);
  drape(p, 0, 1.265, 0.967, 0.276, 0.227);
  for (const j of [-1, 1]) {
    box(p, 0x896242, j * 0.351, 0.726, 0.875, 0.072, 0.912, 0.089);
    box(p, light, j * 0.351, 1.085, 0.886, 0.103, 0.076, 0.139);
    box(p, light, j * 0.351, 0.273, 0.886, 0.115, 0.088, 0.129);
  }
  const side = group(p, s * 0.446, 0, 0.011, (s * Math.PI) / 2);
  masonry(side, 1.699, 0.008, 0.213, 0.286, 12, 3);
  for (let i = -1; i <= 1; i++) screen(side, i * 0.526, 0.827, 0.002, 0.294, 0.358);
  for (let j = -5; j <= 5; j++) box(side, j % 2 ? 0xcd9261 : 0xd8b679, j * 0.148, 1.099, 0.022, 0.099, 0.045, 0.085);
  const base = group(p, s * 0.471, 0, 0.04, (s * Math.PI) / 2);
  masonry(base, 1.862, 0.001, 0.003, 0.212, 13, 2);
  const back = group(p, 0, 0, -0.865, Math.PI);
  screen(back, 0, 0.74, 0.001, 0.348, 0.446);
  round(p, 0xebca99, 0, 1.421, 0.439, 0.416, 0.209, 0.402, 12);
  dome(p, 0, 1.522, 0.439, 0.367, 0.356, 9, 4);
}

function court(g) {
  const kit = recipe('turkish-domed-hammam');
  fit(g, kit, 0, -0.218, 2.207, 2.008, 2.499);
  const core = kit.getObjectByName('TurkishHammam');
  const parts = core.children;
  if (!core.getObjectByName('BathPortal') || parts[3]?.material.name !== 'Trim paint') throw Error('Unexpected hammam');
  // Keep the marble plinth, walls and central bay. The neighbouring
  // rooms share their walls and the doors sit on a single face.
  core.remove(...parts.filter((_, i) => ![0, 1, 2, 10, 11].includes(i)));
  box(g, sand, 0, 0.911, 0.843, 1.214, 1.525, 0.503);
  box(g, teal, 0, 0.847, 1.101, 0.953, 1.189, 0.051);
  box(g, plaster, 0, 0.721, 1.139, 0.799, 0.966, 0.056);
  box(g, 0xbda690, 0, 0.133, 0.886, 1.296, 0.266, 0.738);
  box(g, light, 0, 1.606, 0.846, 1.36, 0.104, 0.61);
  door(g, 0, 0.27, 1.156, 0.512, 0.718);
  steps(g, 0, 1.227, 1.066, 0.254, 4, 0.103);
  screen(g, 0, 1.32, 1.122, 0.457, 0.144);
  for (let j = -4; j <= 4; j++)
    box(g, j % 2 ? 0x786045 : 0xe5c38c, j * 0.125, 1.518, 1.107, 0.067, 0.066, 0.058).rotation.z = Math.PI / 4;
  for (const s of [-1, 1]) {
    box(g, plaster, s * 0.541, 0.94, 1.086, 0.133, 1.34, 0.17);
    screen(group(g, 0, 0, -1.213, Math.PI), s * 0.523, 0.818, 0, 0.38, 0.428);
  }
  // Tie the flat screen wall into the octagonal room. The corners
  // continue behind the two wings, under the projecting cornice.
  const end = group(g, 0, 0, -1.217, Math.PI);
  box(end, sand, 0, 0.672, -0.299, 1.988, 1.344, 0.598);
  box(end, light, 0, 1.296, -0.19, 2.112, 0.127, 0.554);
  box(end, 0xb19c84, 0, 0.072, -0.22, 2.027, 0.144, 0.515);
  for (const s of [-1, 1]) {
    const returnWall = group(end, 0.994 * s, 0, -0.193, (s * Math.PI) / 2);
    masonry(returnWall, 0.381, 0.001, 0.152, 0.344, 3, 4);
  }
  masonry(end, 1.941, 0.001, 0.152, 0.344, 14, 4);
  for (let j = -6; j <= 6; j++) box(end, teal, j * 0.149, 1.195, 0.003, 0.097, 0.08, 0.084);
}
export function oasisHall() {
  const { root, hall } = plaza();
  court(hall);
  gallery(hall);
  for (const s of [-1, 1]) tower(hall, s);
  return root;
}
