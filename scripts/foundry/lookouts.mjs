import { recipe } from './studio.mjs';
import { beam, box, brass, group, round, timber, wood } from './joinery.mjs';
import { spire } from './spire.mjs';
import { clay } from './tiles.mjs';
import { hanging } from './tracery.mjs';

const boards = [0x8e5c36, 0x825332, 0x956135, 0x795237, 0x875332];

// The three sides of the deck around the ladder are planked separately.
// Take the ladder up past the cross braces and through a real opening.
function platform(g) {
  const board = (n, x1, x2, z1, z2) =>
    box(g, boards[n % boards.length], (x1 + x2) / 2, 2.14, (z1 + z2) / 2, x2 - x1, 0.09, z2 - z1);
  for (let j = 0; j < 12; j++) {
    const left = -0.92 + (j * 1.84) / 12;
    const right = left + 1.84 / 12 - 0.003;
    board(j, left, right, -0.92, 0.558);
  }
  for (let j = 0; j < 3; j++) {
    const start = 0.56 + 0.12 * j;
    board(j + 2, -0.92, 0.273, start, start + 0.118);
    board(j + 4, 0.664, 0.92, start, start + 0.118);
  }
  box(g, beam, 0.467, 2.14, 0.888, 0.402, 0.09, 0.064);
  for (const x of [0.295, 0.643]) {
    box(g, beam, x, 2.111, 0.708, 0.054, 0.128, 0.361);
    timber(g, wood, [x, 0.018, 0.855], [x, 2.378, 0.772], 0.041);
    box(g, brass, x, 2.335, 0.773, 0.047, 0.04, 0.048);
  }
  for (let k = 1; k <= 11; k++) {
    const y = k * 0.19;
    box(g, boards[(k * 3) % 5], 0.469, y, 0.855 - 0.035 * y, 0.363, 0.031, 0.034);
  }
}

// The studio's spotting glass has a solid accent swatch. Finish it in
// aged brass with dark glass and a lip that sits behind the lens face.
function glass(frame) {
  const scope = frame.getObjectByName('SpotterScope');
  for (const part of scope.children) {
    const hex = part.material.color.getHex();
    if (hex !== 0xc95a3e && hex !== 0x3e878e) continue;
    part.material = part.material.clone();
    part.material.color.setHex(hex === 0xc95a3e ? 0xb18042 : 0x2b4751);
  }
  for (const z of [-0.052, 0.04, 0.26, 0.335]) {
    round(scope, z === 0.335 ? 0xcd994b : 0x7b502a, 0, 0.1, z, 0.073, 0.029, 0.074, 14).rotation.x = Math.PI * 0.5;
  }
}

function cabin(g) {
  const roof = group(g, 0, 0, 0, Math.PI / 4);
  spire(roof, 0, 3.226, 0, 1.022, 0.632, 0.023, 4, 7, clay);
  for (let k = 0; k < 4; k++) {
    const wall = group(g, 0, 0, 0, (k * Math.PI) / 2);
    for (let i = -4; i <= 4; i++) {
      box(wall, boards[(i + 5 + k) % 5], i * 0.11, 2.415, 0.505, 0.107, 0.47, 0.038);
    }
    box(wall, beam, 0.493, 2.414, 0.495, 0.082, 0.518, 0.08);
    box(wall, wood, 0, 2.642, 0.513, 1.135, 0.071, 0.123);
    box(wall, beam, 0, 2.217, 0.514, 1.138, 0.051, 0.098);
    for (const s of [-1, 1]) {
      timber(wall, beam, [s * 0.51, 2.928, 0.51], [s * 0.318, 3.139, 0.51], 0.057);
      timber(wall, wood, [s * 0.51, 3.045, 0.51], [s * 0.51, 3.18, 0.671], 0.055);
      box(wall, 0x543723, s * 0.51, 2.716, 0.511, 0.084, 0.041, 0.091);
    }
    box(wall, beam, 0, 3.12, 0.509, 1.1, 0.049, 0.064);
    if (k === 0) {
      box(wall, beam, -0.312, 2.057, 0.82, 1.192, 0.079, 0.089);
      box(wall, beam, 0.784, 2.057, 0.82, 0.248, 0.079, 0.089);
    } else box(wall, beam, 0, 2.057, 0.82, 1.816, 0.079, 0.089);
    for (const s of [-1, 1]) {
      if (k === 0 && s === 1) continue;
      timber(wall, boards[2], [0.501 * s, 1.705, 0.511], [0.501 * s, 2.06, 0.854], 0.078);
      box(wall, wood, s * 0.51, 2.045, 0.685, 0.092, 0.118, 0.465);
    }
    hanging(wall, 0, 2.041, 0.864, 0.332, 0.532);
    for (const x of [-0.84, -0.42, 0.42, 0.84]) {
      box(wall, wood, x, 2.344, 0.878, 0.031, 0.321, 0.031);
    }
  }
}

export function lookout() {
  const root = recipe('fire-watchtower');
  const frame = root.getObjectByName('FireWatchtower');
  // Retain the four piers, both stories of cross bracing, railings, scope,
  // corner posts and finial. Replace the sealed cabin, deck and ladder.
  for (const part of [...frame.children]) {
    if (part.name === 'TrapHatch') {
      part.removeFromParent();
      continue;
    }
    if (!part.isMesh) continue;
    const { x, y } = part.position;
    const pigment = part.material.color.getHex();
    const ladder = pigment === 0x9aaba9 && y < 2.1;
    const cabinOrDeck = x === 0 && [0xb98956, 0x3e878e, 0xc95a3e].includes(pigment);
    if (ladder || cabinOrDeck || pigment === 0x161c20) part.removeFromParent();
  }
  glass(frame);
  platform(frame);
  cabin(frame);
  for (const x of [-0.68, 0.68])
    for (const z of [-0.68, 0.68]) {
      box(frame, 0xa29681, x, 0.214, z, 0.268, 0.047, 0.268);
      round(frame, beam, x * 0.981, 0.273, z * 0.981, 0.077, 0.057, 0.069, 8);
    }
  return root;
}
