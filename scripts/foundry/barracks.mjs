import { recipe } from './studio.mjs';
import { barrel, beam, box, fit, flag, group, panel, roof, stone, wood } from './joinery.mjs';
import { masonry } from './masonry.mjs';
import { spire } from './spire.mjs';
import { hanging, lancet } from './tracery.mjs';
import { Faces } from './faces.mjs';

// Spring the stone arch between the 3d-maker gate towers. Line its
// underside so the depth of the masonry reads across the open passage.
function passage(g) {
  const arch = new Faces();
  const pi = Math.PI,
    courses = 15;
  const stonework = [0xb5a284, 0xc7b399, 0xbca88b, 0xd0bca4, 0xb29e83];
  const point = (a, r, z) => [r * Math.cos(a), 0.916 + 0.913 * r * Math.sin(a), z];
  for (let i = 0; i < courses; i++) {
    const a = (i * pi) / courses,
      b = ((i + 1) * pi) / courses;
    const key = i === 7;
    const depth = key ? 0.917 : 0.891,
      r = key ? 0.755 : 0.714;
    const outerA = point(a, r, depth),
      outerB = point(b, r, depth);
    const innerA = point(a, 0.543, depth),
      innerB = point(b, 0.543, depth);
    arch.quad(stonework[(i * 3) % 5], innerA, outerA, outerB, innerB);
    arch.quad(0x796d59, innerA, innerB, point(b, 0.543, -0.512), point(a, 0.543, -0.512));
    arch.quad(0x968065, outerA, point(a, r, 0.759), point(b, r, 0.759), outerB);
    if (key) {
      arch.quad(0x886e58, innerA, point(a, 0.543, 0.884), point(a, r, 0.884), outerA);
      arch.quad(0x886e58, innerB, outerB, point(b, r, 0.884), point(b, 0.543, 0.884));
    }
  }
  arch.addTo(g);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      box(g, stonework[i], s * 0.616, 0.231 + i * 0.152, 0.799, 0.149, 0.146, 0.185);
    }
    box(g, 0xd4bf9a, s * 0.618, 0.924, 0.794, 0.201, 0.078, 0.209);
  }
  for (let j = 0; j < 6; j++) box(g, j % 2 ? 0x927d63 : 0x94846a, 0, 0.158, 0.79 - j * 0.273, 1.091, 0.028, 0.262);
}

function strongHouse() {
  const source = recipe('castle-gatehouse');
  const g = source.getObjectByName('Gatehouse');
  // The solid inset left behind the original ironwork hid the hall.
  // Retain the sliding lattice, bridge and two square flanking towers.
  g.getObjectByName('Portcullis').position.y += 0.803;
  g.getObjectByName('BrazierPair').removeFromParent();
  for (const part of [...g.children]) {
    if (!part.isMesh) continue;
    const hex = part.material.color.getHex();
    if ([0x161c20, 0x9e3832, 0xf3efdb].includes(hex) || part.position.y === 2.58) part.removeFromParent();
  }
  passage(g);
  for (const s of [-1, 1]) {
    const turret = group(g, s * 1.06, 0, 0);
    for (let i = 0; i < 4; i++) {
      const wall = group(turret, 0, 0, 0, (i * Math.PI) / 2);
      const w = i % 2 ? 1.518 : 0.928,
        z = i % 2 ? 0.48 : 0.78;
      masonry(wall, w, z, 0.273, 1.974, i % 2 ? 6 : 4, 13);
      if (i % 2 === 0) {
        lancet(wall, 0, 0.785, z + 0.024, 0.196, 0.602);
        hanging(wall, 0, 2.197, z + 0.061, 0.426, 0.729);
      } else if ((i === 1) === (s === 1)) {
        for (const sign of [-1, 1]) {
          lancet(wall, sign * 0.397, 1.651, z + 0.023, 0.187, 0.494);
          lancet(wall, sign * 0.397, 0.805, z + 0.023, 0.187, 0.484);
        }
        hanging(wall, 0, 2.192, z + 0.064, 0.337, 0.95);
      }
      for (let j = -1; j <= 1; j++) {
        box(wall, 0x877362, j * w * 0.341, 2.221, z + 0.038, 0.121, 0.106, 0.129);
      }
    }
    box(turret, stone, 0, 0.237, 0, 1.027, 0.155, 1.636);
    box(turret, 0xa8957c, 0, 1.191, 0, 1.011, 0.069, 1.618);
    box(turret, stone, 0, 2.46, 0, 1.11, 0.108, 1.711);
    const hip = group(turret, 0, 0, 0, Math.PI / 4);
    spire(hip, 0, 2.566, 0, 0.858, 0.561, 0.041, 4, 6);
    for (const z of [-0.784, 0.784]) {
      for (let i = -1; i <= 1; i++) {
        box(turret, 0x9f907a, i * 0.413, 2.607, z, 0.202, 0.203, 0.154);
        box(turret, stone, i * 0.413, 2.718, z, 0.241, 0.045, 0.189);
      }
    }
    flag(turret, 0, 3.119, 0, 0.792);
  }
  masonry(g, 1.125, 0.65, 1.447, 0.832, 5, 6);
  hanging(g, 0, 2.288, 0.728, 0.548, 0.66);
  for (const x of [-0.48, -0.16, 0.16, 0.48]) {
    box(g, stone, x, 2.627, 0.639, 0.202, 0.049, 0.176);
  }
  return source;
}

function lodgings() {
  const source = recipe('viking-turf-longhouse');
  const hall = source.getObjectByName('VikingLonghouse');
  for (const part of [...hall.children]) {
    if (!part.isMesh) continue;
    if (part.position.y > 1.09 || part.geometry.type === 'ExtrudeGeometry') part.removeFromParent();
  }
  const rafters = group(hall, 0, 0.962, 0, Math.PI / 2);
  roof(rafters, 0, 0, 0, 1.773, 3.046, 0.672, 0xb85b3d);
  for (const s of [-1, 1]) {
    const side = group(hall, s * 1.447, 0, 0, (s * Math.PI) / 2);
    for (let i = -4; i <= 4; i++) {
      box(side, i % 2 ? wood : 0x966039, i * 0.113, 0.528, 0.007, 0.108, 0.741, 0.059);
    }
    panel(side, 0, 0.642, 0.044, 0.394, 0.29);
    box(side, beam, 0, 0.915, 0, 1.144, 0.129, 0.134);
    for (const x of [-0.505, 0.505]) box(side, beam, x, 0.522, 0.015, 0.071, 0.773, 0.114);
  }
  for (const x of [-0.351, 0.351]) {
    const end = group(hall, x, 0, -0.697, Math.PI);
    panel(end, 0, 0.568, 0.001, 0.371, 0.357);
    box(end, wood, 0, 0.36, 0.058, 0.434, 0.062, 0.13);
  }
  return source;
}

export function gateCourt(g) {
  fit(g, strongHouse(), 0, 0.552, 2.891, 1.653, 2.557644, 0.07);
  fit(g, lodgings(), 0, -0.769, 2.407, 1.331, 1.614, 0.072);
  // Supplies in the space between the sloping eaves and the edge of
  // the yard. Keep the arched entrance and the side windows clear.
  barrel(g, 1.326, 0.071, -0.413, 0.326);
  barrel(g, 1.37, 0.071, -0.665, 0.243);
  for (const x of [-1.337, 1.33]) {
    box(g, 0x744326, x, 0.164, -1.119, 0.28, 0.187, 0.346);
    for (let k = -2; k <= 2; k++)
      box(g, k % 2 ? 0x94613b : 0xa57243, x, 0.268, -1.119 + 0.065 * k, 0.285, 0.025, 0.063);
    for (const s of [-1, 1]) {
      const at = -1.119 + 0.108 * s;
      box(g, 0x594233, x, 0.283, at, 0.293, 0.012, 0.039);
      for (const sign of [-1, 1]) box(g, 0x483b31, x + 0.141 * sign, 0.179, at, 0.013, 0.212, 0.039);
    }
  }
  return g;
}
