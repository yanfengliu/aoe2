import { Faces } from './faces.mjs';
import { recipe } from './studio.mjs';
import { beam, box, fit, flag, group, oak, timber, wood } from './joinery.mjs';
import { blueSlate, tiledGable } from './tiles.mjs';
import { yard } from './paddock.mjs';
import { hanging } from './tracery.mjs';
import { fragment, windlass } from './winding.mjs';
const { sin, cos, atan2, hypot } = Math;
const ashlar = [0x94877b, 0xa59a88, 0x71675c, 0x867765, 0x989084];
const mid = -0.436,
  depth = -0.33;

function storehouse(g) {
  const tunnel = group(g, mid, 0, depth);
  for (const side of [-1, 1]) {
    box(tunnel, 0x47443e, 0.386 * side, 0.519, 0, 0.159, 0.878, 0.907);
    for (let row = 0; row < 7; row++) {
      const shift = (row % 2) * 0.5;
      const y = 0.073 + (row + 0.5) * 0.123;
      for (let i = 0; i < 4 + shift; i++) {
        const a = Math.max(0, i - shift),
          b = Math.min(4, i + 1 - shift);
        const seed = 5 * row + i;
        box(
          tunnel,
          ashlar[(row * 3 + i * 7) % 5],
          0.398 * side,
          y,
          (a + b - 4) * 0.115,
          0.179 + 0.015 * sin(seed * 5),
          0.119,
          0.23 * (b - a) - 0.006,
        );
      }
    }
  }
  // Back wall with stock doors at the rear of the open loading bay.
  box(tunnel, beam, 0, 0.524, -0.423, 0.827, 0.89, 0.079);
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 0.069;
    box(tunnel, i % 4 ? 0x563720 : 0x64402a, x, 0.527, -0.464, 0.067, 0.892, 0.036);
    box(tunnel, i % 4 ? 0x352822 : 0x412e21, x, 0.496, -0.363, 0.066, 0.804, 0.029);
  }
  for (const y of [0.279, 0.727]) {
    box(tunnel, beam, 0, y, -0.492, 0.761, 0.063, 0.039);
    box(tunnel, 0x241e1b, 0, y, -0.331, 0.692, 0.064, 0.042);
  }
  // Plank walk under the entrance, set between the jambs.
  for (let i = 0; i < 8; i++) {
    const z = -0.273 + i * 0.121;
    box(tunnel, i % 3 ? 0x78533a : 0x825c3e, 0, 0.099, z, 0.617, 0.051, 0.117);
  }
  for (const side of [-1, 1]) {
    for (const z of [-0.199, 0.164, 0.445]) {
      const x = side * 0.324;
      box(tunnel, z < 0 ? beam : wood, x, 0.526, z, 0.075, 0.901, 0.087);
      box(tunnel, 0x443f39, x, 0.168, z, 0.083, 0.083, 0.103);
      timber(tunnel, beam, [x, 0.665, z], [side * 0.094, 0.924, z], 0.047, 0.05);
    }
    box(tunnel, beam, side * 0.43, 0.956, 0, 0.116, 0.096, 1.037);
    box(tunnel, wood, side * 0.414, 0.518, 0.483, 0.104, 0.899, 0.074);
  }
  for (const z of [-0.199, 0.164, 0.465]) {
    box(tunnel, wood, 0, 0.929, z, 0.931, 0.089, 0.092);
  }
  const top = group(tunnel, 0, 0.992, 0),
    span = 1.134,
    half = 0.526,
    rise = 0.36;
  tiledGable(top, half * 2, span, rise, blueSlate, 0.097);
  for (const side of [-1, 1]) {
    const under = group(top, (side * half) / 2, rise / 2, 0);
    under.rotation.z = -side * atan2(rise, half);
    const l = hypot(rise, half);
    box(under, beam, 0, -0.031, 0, l + 0.029, 0.053, span);
    for (let j = -3; j <= 3; j++) box(under, wood, 0, -0.063, j * 0.172, l, 0.039, 0.041);
    for (const z of [-span * 0.5, span * 0.5]) box(under, oak, 0, -0.01, z, l + 0.026, 0.062, 0.043);
  }
  for (const face of [-1, 1]) {
    const z = face * 0.46;
    for (let i = -4; i <= 4; i++) {
      const h = rise * (1 - Math.abs(i) * 0.188);
      box(top, i % 3 ? 0x865b39 : oak, i * 0.092, h * 0.5 - 0.045, z, 0.09, h, 0.049);
    }
    box(top, beam, 0, -0.008, z + face * 0.03, 0.974, 0.061, 0.042);
    box(top, beam, 0, 0.137, z + face * 0.04, 0.061, 0.316, 0.043);
    for (const side of [-1, 1])
      timber(top, wood, [side * 0.298, 0, z + 0.039 * face], [side * 0.035, 0.193, z + 0.039 * face], 0.041);
  }
  hanging(tunnel, -0.404, 0.882, 0.538, 0.164, 0.321);
  flag(tunnel, 0, 1.364, -0.21, 0.703);
}

function scree(g) {
  // Loose stone grades into grit at the edges of the paths. Keep the
  // centre of the walkway and the space under the basket clear.
  for (let i = 0; i < 9; i++) {
    const size = 0.048 + 0.032 * (1 + sin(i * 7.1));
    const x = 0.072 + 0.092 * cos(i * 5.33);
    const z = 0.468 + 0.153 * sin(i * 5.33);
    fragment(g, x, 0.073 + size * 0.367, z, size, i + 23, i % 3 === 0);
  }
  const chips = new Faces();
  for (let i = 0; i < 82; i++) {
    const r = 0.007 + 0.009 * (1 + sin(i * 55));
    const x = i % 3 ? 0.079 + 0.162 * cos(i * 0.113) + 0.092 * sin(i * 44) : -0.706 + 0.149 * cos(i * 15);
    const z = i % 3 ? 0.477 + 0.293 * sin(i * 4) : 0.566 + 0.244 * sin(i * 19);
    const a = [x - r, 0.072, z + r * 0.337],
      b = [x + r, 0.072, z + r],
      c = [x + r * 0.513, 0.072, z - r];
    const top = [x, 0.073 + 0.66 * r, z];
    const hue = ashlar[i % 5];
    chips.triangle(hue, a, b, top);
    chips.triangle(hue, b, c, top);
    chips.triangle(hue, c, a, top);
  }
  chips.addTo(g);
}

function sorting(g) {
  const barrow = recipe('vintage-garden-wheelbarrow');
  barrow.getObjectByName('SoilSack').removeFromParent();
  const cart = fit(g, barrow, -0.758, 0.544, 0.327, 0.732, 0.329, 0.073, 0.218);
  for (let i = 0; i < 11; i++) {
    const x = 0.055 * ((i % 3) - 1);
    const z = 0.072 * (Math.floor(i / 3) - 1);
    fragment(cart, x, 0.291 + 0.017 * cos(i * 11), z, 0.064 + 0.011 * sin(i * 3), i, i % 3 !== 1);
  }
  fragment(cart, 0.01, 0.337, 0, 0.064, 19);
  fit(g, recipe('wooden-soil-sifter-bench'), 0.56, -0.602, 0.65, 0.457, 0.552, 0.073);
  for (let i = 0; i < 8; i++)
    fragment(g, 0.57 + 0.066 * cos(i * 7), 0.581 + (i ? 0 : 0.046), -0.6 + 0.084 * sin(i * 7), 0.046, i + 14);
}
export function mining() {
  const g = yard(2.14, 1.94);
  windlass(g);
  storehouse(g);
  sorting(g);
  scree(g);
  return g;
}
