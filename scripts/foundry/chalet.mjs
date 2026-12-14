import { barrel, beam, box, fit, flag, group, team, timber } from './joinery.mjs';
import { panel } from './windows.mjs';
import { masonry, stack } from './masonry.mjs';
import { lot, paving, lantern } from './houseLot.mjs';
import { frontage, boards } from './dwellings.mjs';
import { recipe } from './studio.mjs';
import { tiledGable, blueSlate } from './tiles.mjs';

function balcony(g, court) {
  for (const sign of [-1, 1]) {
    const side = group(g, 0.721 * sign, 0, 0, (sign * Math.PI) / 2);
    for (let i = -7; i <= 7; i++) box(side, 0x7c4c2a, i * 0.087, 0.703, 0, 0.044, 0.247, 0.043);
    box(side, beam, 0, 0.616, 0, 1.32, 0.041, 0.054);
    const storey = group(side, 0, 0, -0.043);
    storey.scale.z = 0.61;
    for (const x of [-0.41, -0.037, 0.355]) {
      panel(storey, x, 0.887, 0, 0.177, 0.192);
    }
    const face = group(g, sign * 0.676, 0.322, 0, (sign * Math.PI) / 2);
    if (sign === -1 && court) {
      const q = group(face, 0, -0.232, -0.055);
      box(q, 0x523827, 0, 0.216, 0.013, 0.341, 0.461, 0.046);
      boards(q, 0, 0.217, 0.043, 0.274, 0.435, 0x845433);
      box(q, 0x34251b, 0, 0.217, 0.048, 0.004, 0.431, 0.007);
      lantern(q, 0.237, 0.313, 0.007);
    } else {
      for (const x of [-0.255, 0.269]) panel(face, x, 0.002, -0.046, 0.208, 0.196);
    }
    masonry(face, 1.022, -0.054, -0.232, 0.442, 8, 6);
    for (const z of [-0.552, 0.297]) timber(side, beam, [z, 0.437, -0.115], [z, 0.56, 0.009], 0.047);
  }
  box(g, beam, 0, 0.614, 0.628, 1.46, 0.047, 0.042);
  for (let i = -8; i <= 8; i++) {
    box(g, i % 2 ? 0x8e5930 : 0x734127, i * 0.085, 0.699, 0.627, 0.043, 0.251, 0.04);
  }
  box(g, team, 0, 0.719, 0.66, 0.224, 0.217, 0.019);
  box(g, 0xd6aa56, 0, 0.643, 0.671, 0.231, 0.018, 0.009);
}

function shelter(g) {
  // The covered porch opens off the side entrance. Its posts reach
  // all the way to the paving below, outside the door swing.
  for (const s of [-1, 1]) {
    box(g, beam, -0.039 + s * 0.285, 0.303, 0.805, 0.046, 0.606, 0.046);
    timber(g, 0x77492a, [-0.039 + s * 0.285, 0.451, 0.802], [-0.039 + s * 0.285, 0.579, 0.663], 0.031);
  }
  box(g, beam, -0.039, 0.568, 0.801, 0.678, 0.052, 0.062);
  const roof = group(g, -0.039, 0.591, 0.642);
  for (const dir of [-1, 1]) {
    const plank = box(roof, beam, dir * 0.183, 0.079, 0, 0.419, 0.031, 0.526);
    plank.rotation.z = -dir * 0.424;
    timber(roof, 0x69422d, [0, 0.158, 0.27], [dir * 0.369, 0, 0.27], 0.038);
  }
  tiledGable(roof, 0.744, 0.545, 0.174, blueSlate, 0.074);
}

export function chalet(court) {
  const { root, house: g } = lot(court);
  const chalet = frontage('swiss-alpine-chalet');
  fit(g, chalet, 0, -0.05, 1.925, 1.57, 1.445);
  const body = chalet.getObjectByName('SwissChalet');
  const replace = [4, 7, 10, 18].map((i) => body?.children[i]);
  if (!replace.every((m, i) => m?.material?.name === (i === 3 ? 'Alpine stone' : 'Primary paint')))
    throw Error('Unexpected chalet');
  body.remove(...replace);
  balcony(g, court);
  for (const side of [-1, 1]) {
    const end = group(g, 0, 0, side > 0 ? 0.382 : -0.639, side > 0 ? 0 : Math.PI);
    masonry(end, 1.245, 0, 0.092, 0.444, 9, 6);
    if (side < 0) {
      for (const x of [-0.36, 0.36]) {
        panel(end, x, 0.314, 0.004, 0.181, 0.199);
        panel(end, x, 0.802, 0.028, 0.189, 0.206);
      }
    }
    panel(end, 0, 1.151, side < 0 ? 0.093 : 0.146, 0.176, 0.158);
    timber(end, beam, [0, 1.387, side > 0 ? 0.238 : 0.109], [0.772, 1.065, side > 0 ? 0.238 : 0.109], 0.043);
    timber(end, beam, [0, 1.387, side > 0 ? 0.238 : 0.109], [-0.772, 1.065, side > 0 ? 0.238 : 0.109], 0.043);
  }
  boards(g, 0, 0.314, 0.445, 0.27, 0.434, 0x945830);
  lantern(g, -0.19, 0.403, 0.393);
  box(g, 0x865336, 0, 0.53, 0.422, 0.367, 0.033, 0.068);
  paving(g, 0, 0.607, 0.342, 0.091);
  tiledGable(group(g, 0, 1.04, -0.102), 1.947, 1.493, 0.405, blueSlate, 0.114);
  const c = group(g, 0.381, 1.116, -0.311);
  c.scale.set(0.656, 0.405, 0.72);
  stack(c, 0, 0, 0);
  if (court) {
    shelter(root);
    paving(root, -0.033, 0.527, 0.348, 0.091, 4);
    fit(root, recipe('lavender-barrel-planter'), 0.492, 0.667, 0.208, 0.205, 0.285);
  } else {
    box(root, beam, 0.659, 0.729, 0.667, 0.054, 0.232, 0.104);
    flag(root, 0.659, 0.815, 0.704, 0.777);
    barrel(root, -0.602, 0, 0.753, 0.256);
  }
  return root;
}
