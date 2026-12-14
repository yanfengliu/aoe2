import { Color } from 'three';
import { freeModel, recipe } from './studio.mjs';
import { box, dark, beam, group, fit, round, timber } from './joinery.mjs';
import { thatch } from './thatch.mjs';

function stripCover(g) {
  const shade = new Color();
  let removed = 0;
  g.traverse((node) => {
    const geo = node.geometry;
    if (!geo) return;
    const color = geo.getAttribute('color');
    const keep = [];
    for (let i = 0; i < geo.index.count; i += 3) {
      const a = geo.index.getX(i);
      if (shade.fromBufferAttribute(color, a).getHex() === 0xb89b72) removed++;
      else keep.push(a, geo.index.getX(i + 1), geo.index.getX(i + 2));
    }
    geo.setIndex(keep);
  });
  if (removed !== 540) throw new Error('Unexpected cottage roof');
}
function windowLight(w) {
  box(w, beam, 0, -0.399, 0.051, 0.848, 0.074, 0.235);
  box(w, 0x83572d, 0, 0.351, 0.026, 0.76, 0.066, 0.156);
  for (const s of [-1, 1]) {
    box(w, 0x935f36, 0.338 * s, 0, 0.022, 0.062, 0.657, 0.095);
    box(w, 0x58402d, 0.245 * s, -0.473, 0.052, 0.061, 0.106, 0.131);
    for (const t of [-1, 1]) {
      box(w, t > 0 ? (s === 1 ? 0x52636a : 0x495659) : 0x333b39, 0.164 * s, 0.164 * t, 0.013, 0.268, 0.27, 0.041);
    }
  }
  box(w, 0x906039, 0, 0, 0.03, 0.047, 0.608, 0.042);
  box(w, 0x906039, 0, 0, 0.03, 0.61, 0.048, 0.042);
}

function fittings(g) {
  // Align the stone foundation, sills and step with the pinned frame.
  box(g, dark, 0, 0.07, -0.041, 4.896, 0.14, 3.247);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      if (sign === 1 && (i === 3 || i === 4)) continue;
      box(g, [0x988770, 0xab9479, 0xb49d83][i % 3], (i - 3.5) * 0.616, 0.086, sign * 1.622, 0.599, 0.172, 0.15);
    }
    for (let i = 0; i < 5; i++)
      box(g, [0x897e68, 0x988770, 0xab9479][i % 3], sign * 2.394, 0.084, (i - 2) * 0.61, 0.188, 0.168, 0.588);
    const w = group(g, sign * 1.55, 1.66, 1.645);
    windowLight(w);
    windowLight(group(g, sign * 2.405, 1.72, -0.85 * sign, (sign * Math.PI) / 2));
    for (const x of [-0.83, 0.83]) {
      const bracket = group(g, sign * 2.434, 3.531, x, (sign * Math.PI) / 2);
      timber(bracket, 0x6f4e37, [0, -0.438, 0], [0, 0.108, 0.418], 0.08);
      box(bracket, 0x704931, 0, 0.116, 0.201, 0.131, 0.081, 0.518);
    }
    for (const s of [-1, 1]) {
      const shutter = group(w, s * 0.488, 0, 0.029, s * 0.09);
      for (let j = -1; j <= 1; j++) box(shutter, j ? 0x875431 : 0x73442b, j * 0.092, 0, 0, 0.084, 0.716, 0.05);
      for (const t of [-1, 1]) box(shutter, beam, 0, t * 0.232, 0.03, 0.276, 0.037, 0.032);
    }
  }
  for (let j = -1; j <= 1; j++)
    box(g, [0x948570, 0xb8a288, 0xa2957f][j + 1], j * 0.49, 0.046, 1.864, 0.476, 0.092, 0.56);
  for (const h of [0.44, 1.687]) {
    box(g, 0x443f39, -0.252, h, 1.695, 0.717, 0.053, 0.046);
    round(g, 0x443f39, -0.588, h, 1.696, 0.048, 0.213, 0.048, 7);
    for (let i = 0; i < 3; i++)
      round(g, 0xb49871, -0.485 + i * 0.256, h, 1.726, 0.021, 0.024, 0.018, 5).rotation.x = Math.PI / 2;
  }
  fit(g, recipe('lavender-barrel-planter'), 1.588, 2.068, 0.795, 0.771, 1.01);
}

export async function cottage() {
  const g = await freeModel('thatched-cottage-0e63f5');
  stripCover(g);
  thatch(g);
  fittings(g);
  return g;
}
