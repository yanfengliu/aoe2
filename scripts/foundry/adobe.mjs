import { box, fit, flag, group, round, team } from './joinery.mjs';
import { frontage, boards } from './dwellings.mjs';
import { lot, lantern, paving } from './houseLot.mjs';
import { screen, spread, shade } from './reedwork.mjs';
import { recipe } from './studio.mjs';
import { masonry } from './masonry.mjs';

function entrance(g, x, y, z, w, h) {
  const q = group(g, x, y, z);
  box(q, 0x342c25, 0, h / 2, -0.016, w + 0.036, h + 0.02, 0.058);
  for (const sign of [-1, 1]) {
    box(q, 0x624229, sign * (w / 2 + 0.017), h / 2, -0.012, 0.032, h + 0.016, 0.08);
  }
  boards(q, 0, h / 2, 0.016, w, h, 0x785033);
  box(q, 0x34251b, 0, h / 2, 0.023, 0.005, h * 0.993, 0.006);
  box(q, 0x66452e, 0, h + 0.016, 0, w + 0.085, 0.039, 0.09);
}

function bothSides(g, court, terraced) {
  const span = terraced ? 0.818 : 0.853;
  for (const sign of [-1, 1]) {
    const side = group(g, sign * span, 0, -0.026, (sign * Math.PI) / 2);
    const h = terraced ? 0.454 : 0.538;
    if (court && sign < 0) entrance(side, 0, 0.091, 0.026, 0.335, h);
    else screen(side, 0, terraced ? 0.378 : 0.461, 0, 0.241, 0.236, terraced);
    for (const s of [-1, 1]) {
      screen(side, s * 0.419, terraced ? 0.38 : 0.463, 0, 0.134, 0.207, terraced);
    }
    const step = terraced ? 0.626 : 0.802;
    for (let i = -2; i <= 2; i++) {
      if (court && sign < 0 && Math.abs(i) < 2) continue;
      box(side, 0x68402a, i * 0.246, step - 0.039, 0.028, 0.057, 0.061, 0.124);
    }
    if (court && sign < 0) {
      for (const s of [-1, 1]) {
        masonry(group(side, s * 0.391, 0, 0), 0.347, 0, 0.091, 0.142, 3, 2);
      }
    } else masonry(side, 1.122, 0, 0.09, 0.163, 9, 2);
    const end = group(g, 0, 0, terraced ? -0.632 : -0.688, Math.PI);
    screen(end, 0.391 * sign, 0.376, 0.002, 0.251, 0.216, terraced);
    const base = group(g, 0, 0, sign > 0 ? 0.738 : -0.835, sign === 1 ? 0 : Math.PI);
    masonry(base, 1.89, sign > 0 && !terraced ? -0.065 : 0, 0, 0.083, 13, 1);
    const foot = group(g, 0.962 * sign, 0, terraced ? -0.05 : -0.082, (sign * Math.PI) / 2);
    masonry(foot, terraced ? 1.55 : 1.488, 0, 0, 0.085, 10, 1);
  }
}

function oasis(g) {
  entrance(g, -0.282, 0.092, 0.573, 0.348, 0.538);
  lantern(g, -0.576, 0.562, 0.524);
  paving(g, -0.282, 0.713, 0.448, 0.089, 2);
  screen(g, -0.344, 1.094, 0.17, 0.257, 0.208);
  screen(group(g, -0.79, 0, -0.233, -Math.PI / 2), 0, 1.091, 0, 0.276, 0.204);
  screen(group(g, 0.104, 0, -0.326, Math.PI / 2), 0, 1.088, 0, 0.224, 0.182);
  screen(group(g, -0.345, 0, -0.63, Math.PI), 0, 1.109, 0.001, 0.207, 0.167);
  for (const sign of [-1, 1]) {
    const line = group(g, 0, 0.909, sign > 0 ? 0.523 : -0.686, sign === 1 ? 0 : Math.PI);
    const upper = group(g, -0.344, 1.393, sign > 0 ? 0.13 : -0.587);
    box(upper, 0xe3b984, 0, 0, 0, 0.919, 0.026, 0.098);
    box(g, 0xe3b984, -0.344 + sign * 0.406, 1.393, -0.228, 0.089, 0.026, 0.64);
    box(line, 0xe2b781, 0, 0, 0, 1.7, 0.031, 0.096);
    for (let j = -6; j <= 6; j++) {
      box(line, j % 2 ? 0xc28452 : 0xc68a53, j * 0.126, -0.054, 0.024, 0.107, 0.047, 0.024);
    }
  }
  spread(g, 0.483, 0.929, 0.578, 0.411, 0.216, 0.243, false);
  fit(g, recipe('olive-oil-amphora-rack'), 0.438, -0.352, 0.52, 0.288, 0.41, 0.83);
}

function terrace(g) {
  // Low clay curb at the high roof, vigas and a shallow stepped frieze.
  for (const sign of [-1, 1]) {
    box(g, 0xbd8e67, 0.13, 1.461, -0.276 + sign * 0.283, 0.735, 0.043, 0.057);
    box(g, 0xbd8e67, 0.13 + sign * 0.34, 1.461, -0.276, 0.055, 0.043, 0.511);
    const face = group(g, 0.13, 1.34, -0.276 + sign * 0.291, sign > 0 ? 0 : Math.PI);
    box(face, 0x9f502d, 0, 0.013, 0, 0.697, 0.018, 0.012);
    for (let j = -3; j <= 3; j++) {
      box(face, 0xd7ae6a, j * 0.088, -0.005, 0.002, 0.058, 0.017, 0.012);
      if (j % 2 === 0) box(face, 0x7f472b, j * 0.088, 0.04, 0.019, 0.031, 0.029, 0.084);
    }
  }
  entrance(g, 0.043, 0.093, 0.642, 0.289, 0.454);
  paving(g, 0.043, 0.777, 0.39, 0.087, 2);
  lantern(g, -0.208, 0.413, 0.58);
  screen(group(g, -0.688, 0, -0.116, -Math.PI / 2), 0, 0.847, 0, 0.142, 0.219, true);
  screen(group(g, 0.486, 0, -0.13, Math.PI / 2), 0, 0.824, 0, 0.173, 0.192, true);
  screen(group(g, 0.479, 0, -0.239, Math.PI / 2), 0, 1.241, 0, 0.142, 0.148, true);
  screen(group(g, 0.118, 0, -0.567, Math.PI), 0, 1.251, 0, 0.184, 0.138, true);
  screen(group(g, -0.118, 0, -0.588, Math.PI), 0, 0.84, 0, 0.244, 0.182, true);
  spread(g, -0.25, 0.681, 0.702, 0.272, 0.217, 0.221, true);
  fit(g, recipe('floor-weaving-loom'), -0.466, -0.262, 0.311, 0.257, 0.333, 1.101, -Math.PI / 2);
  fit(g, recipe('harvest-wicker-garden-trug'), 0.642, -0.249, 0.277, 0.162, 0.164, 0.672, Math.PI / 2);
}

export function adobe(court, terraced) {
  const { root, house: g } = lot(court);
  const source = frontage(terraced ? 'taos-terraced-pueblo' : 'desert-adobe-house');
  fit(g, source, 0, -0.05, 1.925, 1.57, 1.445);
  bothSides(g, court, terraced);
  if (terraced) {
    // Replace the kit's three isolated blue swatches with a shaded window
    // above and leave the lantern and owner hanging clear of the jamb.
    const body = source.getObjectByName('TaosPueblo');
    const trim = [43, 44, 45].map((i) => body?.children[i]);
    if (!trim.every((m) => m?.material?.name === 'Trim paint')) throw Error('Unexpected pueblo trim');
    body.remove(...trim);
    screen(g, 0.014, 0.86, 0.288, 0.124, 0.176, true);
    terrace(g);
  } else oasis(g);
  if (court) {
    shade(root, terraced ? 0.644 : 0.746, 0.36, !terraced);
    paving(root, -0.052, 0.724, 0.416, 0.089, 3);
  } else {
    const z = terraced ? -0.46 : -0.54;
    round(g, 0xb77947, 0.707, terraced ? 0.701 : 0.866, z, 0.081, 0.089, 0.066);
    flag(group(g, 0.707, terraced ? 0.715 : 0.885, z, 0.897), 0, 0, 0, terraced ? 0.854 : 0.651);
  }
  const marker = group(g, terraced ? 0.351 : -0.023, terraced ? 0.48 : 0.633, terraced ? 0.597 : 0.55);
  box(marker, team, 0, 0, 0, 0.084, 0.155, 0.026);
  box(marker, 0xe6be71, 0, -0.042, 0.014, 0.088, 0.017, 0.008);
  box(marker, 0x6e4929, 0, 0.084, -0.014, 0.113, 0.017, 0.096);
  return root;
}
