import { box, beam, door, fit, flag, group, light, panel, roof, timber, wood } from './joinery.mjs';
import { frontage, boards } from './dwellings.mjs';
import { hipTiles } from './hipTiles.mjs';
import { masonry, stack } from './masonry.mjs';
import { blueSlate, tiledGable } from './tiles.mjs';
import { drape } from './drape.mjs';
import { plaza, steps, clock } from './council.mjs';

function wing(g, sign) {
  const side = group(g, sign * 1.21 + 0.041, 0, 0.168);
  const kit = frontage('nordic-timber-cabin');
  fit(side, kit, 0, 0, 1.256, 1.786, 1.713);
  const cabin = kit.getObjectByName('TimberCabin');
  const panel = cabin.getObjectByName('CabinDoor');
  if (!panel) throw Error('Unexpected log cabin entrance');
  panel.removeFromParent();
  // The left shed abuts the main hall. Clear the firewood and
  // shelter enclosed by the shared wall.
  if (sign < 0) {
    const stack = cabin.getObjectByName('FirewoodStack');
    const leanTo = cabin.children.slice(38, 41);
    if (leanTo[2] !== stack) throw Error('Unexpected cabin side');
    cabin.remove(...leanTo);
  }
  const [shaft, cap] = cabin.children.slice(34, 36);
  if (shaft?.material?.name !== 'Machined edge') throw Error('Unexpected chimney');
  cabin.remove(cap);
  if (sign > 0) cabin.remove(shaft);
  else {
    const chimney = group(side, -0.452, 1.19, -0.279);
    chimney.scale.set(0.832, 0.794, 1.586);
    stack(chimney, 0, 0, 0);
  }
  const trim = group(side, -0.174, 0.156, 0.439);
  boards(trim, 0, 0.296, 0.003, 0.229, 0.591, 0x754632);
  box(trim, 0x34251b, 0, 0.296, 0.016, 0.004, 0.587, 0.005);
  box(trim, beam, 0, 0.619, -0.007, 0.329, 0.052, 0.059);
  steps(side, -0.168, 0.778, 0.338, 0.149, 3, 0.09);
  const cover = group(side, -0.041, 0.913, -0.041);
  tiledGable(cover, 1.196, 1.706, 0.708, blueSlate, 0.194);
  for (const edge of [-1, 1]) {
    timber(cover, beam, [0, 0.737, 0.845], [edge * 0.618, -0.009, 0.845], 0.05);
    const back = group(side, 0, 0, edge > 0 ? 0.775 : -0.892, edge === 1 ? 0 : Math.PI);
    masonry(back, 1.153, 0, 0.002, 0.147, 8, 2);
  }
}

function tower(g) {
  const loft = group(g, 0, 0, -0.455);
  box(loft, 0xdec694, 0, 1.592, 0, 1.259, 2.65, 1.326);
  for (const y of [1.668, 2.055, 2.828, 2.939]) {
    box(loft, y === 2.939 ? beam : wood, 0, y, 0, 1.412, 0.089, 1.454);
  }
  for (let i = 0; i < 4; i++) {
    const side = group(loft, 0, 0, 0, (i * Math.PI) / 2);
    const face = i % 2 ? 0.628 : 0.662;
    for (const sign of [-1, 1]) {
      box(side, beam, sign * 0.579, 2.487, face, 0.074, 0.921, 0.073);
      box(side, wood, sign * 0.391, 2.49, face, 0.057, 0.746, 0.063);
      timber(side, beam, [sign * 0.37, 2.113, face], [sign * 0.546, 2.38, face], 0.044);
      timber(side, wood, [sign * 0.505, 2.706, face], [sign * 0.505, 2.914, face + 0.157], 0.065);
      if (i !== 0) panel(side, sign * 0.173, 2.443, face, 0.211, 0.427);
    }
    if (i === 0) clock(side, 0, 2.512, face + 0.039, 0.542);
    if (i % 2 === 1) drape(side, 0.34, 2.027, face + 0.093, 0.279, 0.477);
  }
  hipTiles(group(loft, 0, 2.97, 0), 1.672, 1.694, 0.573, 0.18, blueSlate);
  flag(loft, 0, 3.494, 0, 0.873);
}

function timberwork(g, s) {
  const face = group(g, 0, 0, s > 0 ? 0.968 : -1.231, s > 0 ? 0 : Math.PI);
  for (const y of [0.107, 0.933, 1.649]) box(face, wood, 0, y, 0, 1.492, 0.095, 0.091);
  for (const side of [-1, 1]) {
    box(face, beam, 0.629 * side, 0.937, 0.017, 0.095, 1.656, 0.092);
    box(face, wood, 0.313 * side, 1.312, 0.019, 0.058, 0.702, 0.061);
    panel(face, 0.157 * side, 1.33, 0.022, 0.211, 0.424);
    timber(face, wood, [0.338 * side, 1.033, 0.03], [0.577 * side, 1.544, 0.03], 0.05);
    if (s > 0) drape(face, 0.494 * side, 0.912, 0.116, 0.241, 0.604);
    else panel(face, 0.323 * side, 0.556, 0.014, 0.246, 0.363);
  }
  box(face, beam, 0, 1.324, 0.035, 0.073, 0.738, 0.058);
}

export function alpineHall() {
  const { root, hall: g } = plaza();
  box(g, light, 0, 0.877, -0.13, 1.387, 1.661, 2.195);
  box(g, wood, 0, 1.702, -0.487, 1.458, 0.075, 1.614);
  for (const sign of [-1, 1]) {
    box(g, beam, 0.677 * sign, 0.874, -0.231, 0.069, 1.659, 0.069);
    box(g, wood, 0.677 * sign, 0.925, -0.163, 0.081, 0.079, 2.151);
  }
  box(g, 0x876f52, 0, 0.092, -0.13, 1.446, 0.184, 2.283);
  tower(g);
  roof(g, 0, 1.706, 0.63, 1.517, 1.138, 0.389);
  for (const s of [-1, 1]) {
    wing(g, s);
    timberwork(g, s);
  }
  door(g, 0, 0.159, 1.009, 0.472, 0.618);
  steps(g, 0, 1.034, 1.035, 0.154);
  return root;
}
