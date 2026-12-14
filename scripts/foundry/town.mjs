import { drape } from './drape.mjs';
import { paving, stack, drum, masonry, walk } from './masonry.mjs';
import { belfry } from './belfry.mjs';
import { spire } from './spire.mjs';
import {
  barrel,
  beam,
  box,
  brass,
  dark,
  door,
  flag,
  group,
  light,
  lodge,
  oak,
  roof,
  round,
  shadow,
  stone,
  team,
  timber,
  wood,
} from './joinery.mjs';

export function town() {
  const g = group();
  const rise = paving(g, 3.82, 3.5, true);
  const block = group(g, 0, rise, -0.12);
  const hall = lodge(block, -0.17, -0.075, 1.78, 1.86, 1.59, 0.69, team, [0, 2]);
  for (const side of [-1, 1]) {
    // Two tile-red wings with exposed roof trusses and functional entrances.
    const wing = lodge(block, side * 1.156, 0.05, 0.94, 1.54, 1.07, 0.426, 0xac542d, [0, side > 0 ? 1 : 3, 2]);
    for (const yy of [0.22, 0.32]) box(wing, light, side * 0.488, yy, 0.39, 0.075, 0.061, 0.28);
  }
  // Octagonal bell cupola with open arches, a tiered timber frame and a gilded needle.
  const tower = group(block, 0.42, 0, -0.24);
  box(tower, light, 0, 1.21, 0, 0.82, 2.36, 0.82);
  for (const yy of [2.04, 2.32]) box(tower, yy === 2.32 ? stone : wood, 0, yy, 0, 0.886, 0.08, 0.886);
  for (let i = 0; i < 4; i++) {
    const side = group(tower, 0, 0, 0, i * Math.PI * 0.5);
    box(side, beam, 0.353, 1.975, 0.411, 0.075, 0.763, 0.076);
    if (i !== 3) drape(side, 0, 2.297, 0.487, 0.448, i === 1 ? 0.641 : 0.435);
  }
  belfry(tower, 0, 2.604, 0);

  // Covered entrance on stone stairs. Pennants hang clear of the double doors.
  const portico = group(block, -0.17, 0, 1.063);
  box(portico, dark, 0, 0.064, -0.023, 1.379, 0.128, 0.382);
  for (let step = 0; step < 3; step++)
    box(portico, step === 1 ? stone : light, 0, 0.023 + step * 0.042, 0.44 - step * 0.124, 1.38, 0.044, 0.336);
  for (const sign of [-1, 1]) {
    const x = sign * 0.577;
    box(portico, stone, x, 0.235, 0.274, 0.205, 0.262, 0.205);
    box(portico, wood, x, 0.652, 0.274, 0.121, 0.666, 0.121);
    timber(portico, oak, [x, 0.71, 0.273], [x * 0.55, 0.968, 0.273], 0.074);
    drape(portico, x, 0.933, 0.344, 0.185, 0.596);
  }
  box(portico, beam, 0, 0.964, 0.27, 1.415, 0.132, 0.127);
  roof(portico, 0, 1.01, 0.038, 1.51, 0.89, 0.421);
  for (const sign of [-1, 1]) {
    const x = sign * 0.58;
    drape(hall, x, 1.135, 0.971, 0.224, 0.682);
  }
  // Side bay visible from the skirmish camera.
  const gallery = group(block, 1.61, 0, 0.05, Math.PI / 2);
  door(gallery, 0, 0.052, 0.038, 0.355, 0.747);
  box(gallery, stone, 0, 0.026, 0.112, 0.493, 0.052, 0.186);
  stack(block, -1.352, 1.26, -0.427);
  // Leave a clear path to all three entrances.
  barrel(block, 1.609, 0.003, 1.093, 0.332);
  barrel(block, 1.559, 0.002, 1.413, 0.276);
  barrel(block, -1.57, 0.007, 1.137, 0.351);
  return g;
}

export function keep() {
  const g = group();
  box(g, 0x66574b, 0, 0.047, 0, 3.865, 0.094, 3.8);
  box(g, 0x958576, 0, 0.114, 0, 3.78, 0.042, 3.64);
  box(g, 0xa9947d, 0, 0.144, 1.778, 1.222, 0.034, 0.241);
  box(g, 0x877264, 0, 0.086, 1.923, 1.36, 0.074, 0.116);
  box(g, 0x695745, 0, 0.038, 1.984, 1.43, 0.076, 0.086);
  walk(g);
  box(g, 0x736c5d, 0, 0.914, 0, 3.22, 1.54, 3.22);
  const hall = group(g, 0, 0.183, -0.47);
  lodge(hall, 0, 0, 1.76, 1.471, 2.35, 0.82);
  for (let i = 0; i < 4; i++) {
    const wall = group(g, 0, 0, 0, (Math.PI * i) / 2);
    for (let k = -3; k <= 3; k++) {
      box(wall, light, k * 0.32, 1.782, 1.603, 0.189, 0.326, 0.24);
      box(wall, 0xc5b298, k * 0.32, 1.944, 1.603, 0.215, 0.048, 0.283);
    }
    masonry(wall, 2.391, 1.61, 0.334, 1.134, 9, 7);
    box(wall, 0xb1a48c, 0, 1.595, 1.606, 2.426, 0.109, 0.224);
    box(wall, dark, 0, 1.498, 1.602, 2.431, 0.098, 0.193);
    box(wall, light, 0, 0.268, 1.625, 2.443, 0.157, 0.156);
    for (const side of [-1, 1]) {
      box(wall, 0xb7ae9a, side * 0.884, 0.785, 1.643, 0.104, 0.986, 0.119);
      box(wall, light, side * 0.884, 1.322, 1.658, 0.149, 0.112, 0.151);
      if (i !== 0) {
        box(wall, dark, side * 0.326, 1.121, 1.627, 0.137, 0.416, 0.083);
        box(wall, shadow, side * 0.326, 1.121, 1.682, 0.061, 0.277, 0.044);
        box(wall, light, side * 0.326, 0.885, 1.681, 0.203, 0.072, 0.145);
      }
    }
    const tower = group(wall, 1.453, 0, 1.436);
    drum(tower);
    round(tower, 0x62594c, 0, 1.126, 0, 0.476, 2.234, 0.422, 10);
    for (const y of [0.16, 0.91, 1.941, 2.127])
      round(tower, y < 0.18 ? dark : light, 0, y, 0, y > 1.9 ? 0.53 : 0.482, 0.115, undefined, 10);
    spire(tower, 0, 2.222, 0, 0.611, 0.681, 0.075, 10, 4);
    round(tower, brass, 0, 2.9, 0, 0.092, 0.179, 0.01);
    for (let j = 0; j < 5; j++) {
      const side = group(tower, 0, 0, 0, Math.PI * (j * 0.4 + 0.1));
      box(side, shadow, 0, 1.58, 0.441, 0.083, 0.309, 0.028);
      box(side, 0xb8ac99, 0, 1.768, 0.44, 0.179, 0.063, 0.069);
      box(side, 0x978772, 0, 1.404, 0.446, 0.157, 0.05, 0.081);
    }
    drape(wall, 0.689, 1.48, 1.716, 0.284, 0.885);
  }
  door(g, 0, 0.161, 1.655, 0.795, 1.17);
  flag(g, 0, 3.35, -0.412, 1.12);
  return g;
}
