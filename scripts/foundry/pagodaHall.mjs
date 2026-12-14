import { post, screen } from './shoji.mjs';
import { box, beam, brass, fit, flag, group, light, timber } from './joinery.mjs';
import { drape } from './drape.mjs';
import { masonry } from './masonry.mjs';
import { plaza, steps } from './council.mjs';
import { recipe } from './studio.mjs';
import { sweptTiles } from './sweptTiles.mjs';
const lintel = 0x346057;

function gallery(g, y, x, z, w, d, base, height) {
  const row = group(g, 0, 0, -0.147);
  box(row, post, 0, y - 0.039, 0, w * 0.793, 0.065, d * 0.806);
  box(row, lintel, 0, y - 0.021, 0, w * 0.854, 0.057, d * 0.857);
  box(row, 0x593625, 0, y + 0.057, 0, w * 0.641, 0.079, d * 0.457);
  for (let i = 0; i < 4; i++) {
    const side = group(row, 0, 0, 0, (i * Math.PI) / 2);
    const a = i % 2 ? z : x,
      b = i % 2 ? x : z;
    for (const sign of [-1, 1]) {
      const cap = group(side, sign * a, 0, b);
      if (i % 2 === 0) box(cap, post, 0, y - 0.131, 0, 0.162, 0.148, 0.139);
      box(cap, 0xb76b3a, 0, y - 0.108, 0.052, 0.268, 0.041, 0.186);
      timber(cap, post, [0, y - 0.218, 0.008], [0, y - 0.04, 0.212], 0.062);
      if (y > 1.2 || i !== 0) screen(side, sign * a * 0.404, base, b - 0.067, a * 0.531, height);
    }
  }
}

function threshold(g) {
  const entry = group(g, 0, 0.241, 0.69);
  box(entry, beam, 0, 0.308, -0.101, 0.689, 0.636, 0.163);
  for (const s of [-1, 1]) {
    const panel = group(entry, 0.147 * s, 0.312, 0.014);
    box(panel, post, 0, 0, -0.029, 0.283, 0.628, 0.087);
    screen(panel, 0, 0.06, 0.011, 0.209, 0.417);
    box(panel, brass, -0.103 * s, -0.071, 0.072, 0.021, 0.07, 0.019);
    box(entry, post, s * 0.364, 0.348, 0.228, 0.077, 0.667, 0.082);
    box(entry, brass, s * 0.364, 0.051, 0.228, 0.103, 0.103, 0.11);
    drape(g, s * 0.821, 0.845, 1.067, 0.229, 0.559);
    box(g, beam, s * 0.821, 0.824, 0.926, 0.088, 0.051, 0.323);
  }
  box(entry, 0x34251b, 0, 0.312, 0.047, 0.016, 0.617, 0.029);
  box(entry, lintel, 0, 0.657, 0.159, 0.92, 0.05, 0.323);
  box(entry, 0xae8748, 0, 0.643, 0.316, 0.431, 0.072, 0.023);
  steps(g, 0, 1.018, 1.219, 0.197, 4);
}

export function pagodaHall() {
  const { root, hall } = plaza();
  const kit = recipe('kyoto-tiered-pagoda');
  const frame = group(hall);
  fit(frame, kit, 0, -0.092, 2.469, 2.412, 3.31);
  frame.scale.x = 1.265;
  const pagoda = kit.getObjectByName('KyotoPagoda');
  const bell = pagoda?.getObjectByName('TempleBell');
  if (!bell || pagoda.children[10]?.material.name !== 'Trim paint') throw Error('Unexpected pagoda');
  const old = [bell];
  // Preserve the plaster core, posts, lamps, red lintels and finial.
  for (let layer = 0; layer < 3; layer++) old.push(...pagoda.children.slice(10 + 20 * layer, 23 + 20 * layer));
  pagoda.remove(...old);
  const tiers = [
    [0.943, 1.034, 0.769, 3.35, 2.221, 0.57, 0.347, 0.402, 0.275],
    [1.746, 0.848, 0.625, 2.793, 2.034, 1.427, 0.257, 0.355, 0.259],
    [2.486, 0.657, 0.493, 2.198, 1.741, 2.194, 0.207, 0.291, 0.22],
  ];
  for (const [y, x, z, w, d, base, h, rise, gauge] of tiers) {
    gallery(hall, y, x, z, w, d, base, h);
    sweptTiles(group(hall, 0, y, -0.147), w, d, rise, gauge);
  }
  for (const sign of [-1, 1]) {
    const face = group(hall, 1.562 * sign, 0, -0.147, (sign * Math.PI) / 2);
    masonry(face, 2.241, 0, 0, 0.183, 12, 2);
    const end = group(hall, 0, 0, sign > 0 ? 1.002 : -1.295, sign > 0 ? 0 : Math.PI);
    masonry(end, 3.074, 0, 0, 0.184, 17, 2);
    const col = group(hall, sign * 0.858, 0, 0.908);
    box(col, post, 0, 0.544, 0, 0.098, 0.724, 0.098);
    box(col, light, 0, 0.278, 0, 0.172, 0.175, 0.177);
  }
  threshold(hall);
  flag(hall, 0, 3.158, -0.147, 0.96);
  return root;
}
