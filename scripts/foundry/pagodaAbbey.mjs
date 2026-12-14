import { markSurface } from './finishes.mjs';
import { beam, box, brass, fit, group, light, round, stone, timber } from './joinery.mjs';
import { masonry, paving } from './masonry.mjs';
import { post, screen } from './shoji.mjs';
import { recipe } from './studio.mjs';
import { sweptTiles } from './sweptTiles.mjs';
import { drape } from './drape.mjs';
import { steps } from './council.mjs';

const green = 0x31565a;
function torii(root) {
  const portal = recipe('torii-shrine');
  fit(root, portal, 0, 1.346, 2.286, 0.949, 1.876);
  const gate = portal.getObjectByName('ToriiShrine');
  const chime = gate.getObjectByName('ShrineBell');
  if (!chime || !gate.getObjectByName('LanternPair')) throw Error('Unexpected shrine fittings');
  // Seat the gate and lampposts on a continuous stone landing.
  gate.remove(...gate.children.slice(0, 2));
  box(root, stone, 0, 0.042, 1.315, 2.142, 0.084, 1.012);
  for (let i = -2; i <= 2; i++) box(root, i % 2 ? 0xb4a694 : 0xc1b398, i * 0.414, 0.077, 1.315, 0.405, 0.023, 1.008);
  const shell = chime.children.find((p) => p.material?.name === 'Satin alloy');
  if (!shell) throw Error('Missing shrine bell casting');
  markSurface(shell, 'metal');
  chime.removeFromParent();
  return chime;
}
function gallery(g, y, x, z) {
  box(g, green, 0, y - 0.05, 0, x * 2 + 0.493, 0.097, z * 2 + 0.51);
  box(g, beam, 0, y + 0.046, 0, x * 2 + 0.182, 0.114, z * 2 + 0.244);
  for (let i = 0; i < 4; i++) {
    const side = group(g, 0, y, 0, (i * Math.PI) / 2);
    const u = i % 2 ? z : x,
      v = i % 2 ? x : z;
    for (const s of [-1, 1]) {
      const corner = group(side, u * s, 0, v);
      box(corner, post, 0, -0.151, 0, 0.174, 0.173, 0.163);
      timber(corner, post, [0, -0.248, 0.021], [0, -0.062, 0.324], 0.073, 0.092);
      box(corner, 0xcea361, 0, -0.12, 0.17, 0.279, 0.04, 0.16);
    }
  }
}
function tower(g, chime) {
  box(g, post, 0, 1.784, 0, 1.21, 0.601, 1.168);
  for (let k = 0; k < 4; k++) {
    const side = group(g, 0, 1.885, 0, (k * Math.PI) / 2);
    const z = k % 2 ? 0.606 : 0.585;
    for (let j = -1; j <= 1; j++) {
      const p = group(side, j * 0.36, 0, z);
      box(p, green, 0, 0, 0, 0.316, 0.208, 0.038);
      for (let i = -2; i <= 2; i++) box(p, 0xbd8b59, i * 0.054, 0, 0.023, 0.024, 0.181, 0.031);
    }
  }
  box(g, beam, 0, 2.064, 0, 1.519, 0.106, 1.292);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      round(g, post, s * 0.559, 2.457, t * 0.504, 0.071, 0.812, 0.061);
      round(g, brass, s * 0.559, 2.139, t * 0.504, 0.094, 0.094, 0.096);
    }
  box(g, beam, 0, 2.741, 0, 1.28, 0.072, 0.072);
  fit(g, chime, 0, 0, 0.421, 0.421, 0.657, 2.098);
  gallery(g, 2.878, 0.559, 0.504);
  sweptTiles(group(g, 0, 2.878), 2.219, 1.981, 0.504, 0.185);
  for (let i = 0; i < 4; i++)
    round(g, i === 2 ? 0x8b643a : brass, 0, 3.436 + i * 0.086, 0, 0.164 - 0.021 * i, 0.092, 0.094 - 0.014 * i, 10);
  round(g, brass, 0, 3.87, 0, 0.048, 0.389, 0.007, 10);
}

export function pagodaAbbey() {
  const root = group(),
    rise = paving(root, 3.912, 3.9);
  const g = group(root, 0, rise, 0);
  const chime = torii(g);
  const nave = group(g, 0, 0, -0.466);
  box(nave, stone, 0, 0.139, 0, 2.637, 0.278, 2.141);
  box(nave, light, 0, 0.274, 0, 2.734, 0.069, 2.201);
  box(nave, 0xe5cea7, 0, 0.889, 0, 2.391, 1.192, 1.911);
  for (let i = 0; i < 4; i++) {
    const wall = group(nave, 0, 0, 0, (i * Math.PI) / 2);
    const x = i % 2 ? 0.948 : 1.189,
      z = i % 2 ? 1.194 : 0.955;
    masonry(wall, x * 2 + 0.228, z + 0.116, 0.006, 0.227, 9, 3);
    for (let k = -1; k <= 1; k++) {
      if (k || i !== 0) screen(wall, k * x * 0.619, 0.88, z, 0.433, 0.634);
    }
    for (let k = -2; k <= 1; k++) {
      const p = (k + 0.5) * 0.646 * x;
      box(wall, post, p, 0.897, z, 0.104, 1.195, 0.116);
    }
    box(wall, post, 0, 1.328, z, x * 2 + 0.098, 0.079, 0.125);
    box(wall, green, 0, 0.415, z, x * 2 + 0.073, 0.077, 0.135);
  }
  for (const s of [-1, 1]) {
    const leaf = group(nave, 0.184 * s, 0.305, 1.018);
    box(leaf, post, 0, 0.486, 0, 0.363, 0.972, 0.079);
    screen(leaf, 0, 0.579, 0.039, 0.248, 0.518);
    box(leaf, brass, -s * 0.111, 0.396, 0.099, 0.023, 0.112, 0.022);
    box(nave, beam, s * 0.893, 1.278, 1.057, 0.079, 0.082, 0.271);
    drape(nave, s * 0.893, 1.313, 1.157, 0.274, 0.683);
  }
  box(nave, 0x34251b, 0, 0.791, 1.062, 0.013, 0.972, 0.017);
  steps(nave, 0, 1.084, 1.008, 0.309, 4, 0.103);
  gallery(nave, 1.462, 1.173, 0.94);
  sweptTiles(group(nave, 0, 1.462), 3.406, 2.831, 0.473, 0.217);
  tower(group(nave, 0, 0.117), chime);
  return root;
}
