import { recipe } from './studio.mjs';
import { box, door, fit, flag, group, round, stone } from './joinery.mjs';
import { Faces } from './faces.mjs';
import { masonry } from './masonry.mjs';
import { spire } from './spire.mjs';
import { hanging, lancet } from './tracery.mjs';

function corner(root, x, z) {
  const g = group(root, x * 0.96, 0, z * 0.96);
  // Set five courses between the projecting turret's stone collars.
  // Corbels carry its weight to the walls.
  const tints = [0xa18c74, 0xbbab93, 0xb39f86, 0x9e9081, 0xb5a291];
  const wall = new Faces();
  for (let row = 0; row < 5; row++) {
    const start = 1.879 + row * 0.137;
    const point = (j, h, r) => [r * Math.sin((j * Math.PI) / 5), h, r * Math.cos((j * Math.PI) / 5)];
    for (let j = 0; j < 10; j++) {
      const r = 0.328 + 0.002 * Math.sin(row * 23 + j * 4.15);
      const a = j + 0.014,
        b = j + 0.986;
      wall.quad(
        tints[(j + row * 3) % 5],
        point(a, start, r),
        point(b, start, r),
        point(b, start + 0.126, r),
        point(a, start + 0.126, r),
      );
    }
  }
  wall.addTo(g);
  round(g, 0x947d65, 0, 1.495, 0, 0.165, 0.201, 0.296, 10);
  round(g, stone, 0, 1.625, 0, 0.297, 0.067, 0.324, 10);
  round(g, stone, 0, 1.868, 0, 0.324, 0.063, 0.343, 10);
  for (const a of [(x * Math.PI) / 2, z > 0 ? 0 : Math.PI]) {
    const opening = group(g, 0, 0, 0, a);
    lancet(opening, 0, 2.21, 0.331, 0.113, 0.347);
  }
  spire(g, 0, 2.661, 0, 0.438, 0.642, 0.024, 10, 6);
}

function curtain(g) {
  box(g, stone, 0, 0.417, 0, 2.376, 0.086, 2.196);
  box(g, 0x786957, 0, 2.314, 0, 2.14, 0.105, 2.14);
  for (let i = 0; i < 4; i++) {
    const face = group(g, 0, 0, 0, (i * Math.PI) / 2);
    masonry(face, 1.91, 0.98, 0.459, 1.803, 7, 12);
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 0.52;
      box(face, 0xcab59a, x, 2.726, 0.96, 0.337, 0.065, 0.245);
      box(face, 0x897159, x, 2.21, 1.035, 0.145, 0.126, 0.127);
      box(face, stone, x, 2.156, 1.013, 0.127, 0.093, 0.092);
    }
    for (const sign of [-1, 1]) {
      if (i) lancet(face, sign * 0.414, 1.065, 1.002, 0.155, 0.582);
      lancet(face, sign * 0.438, 1.784, 1.002, 0.131, 0.357);
      box(face, 0xab9987, sign * 0.854, 0.931, 0.935, 0.243, 0.946, 0.198);
      box(face, 0xc2af90, sign * 0.854, 0.563, 0.946, 0.279, 0.105, 0.269);
      box(face, 0x8d7c65, sign * 0.854, 1.372, 0.946, 0.267, 0.093, 0.226);
    }
    hanging(face, 0, 2.189, 1.116, 0.432, 0.79);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) corner(g, x, z);
}

export function stoneTower() {
  const source = recipe('mossy-stone-keep');
  const g = source.getObjectByName('StoneKeep');
  // Retain the studio keep, parapet, projecting entrance and round
  // corner drums. Replace the extra rear turret and old door fittings.
  for (const part of [...g.children]) {
    const { y, z } = part.position;
    const core = part.isMesh && ((part.position.x === 0 && z === 0 && y < 1.5) || (z > 1.05 && z < 1.1));
    const crown =
      y >= 1.7 && y < 2.9 && part.isMesh && [0x5c5e56, 0x7c7d73, 0x59676a].includes(part.material.color.getHex());
    if (!core && !crown) part.removeFromParent();
  }
  curtain(g);
  door(g, 0, 0.211, 1.309, 0.539, 0.837);
  for (let k = 0; k < 3; k++) {
    box(g, k === 2 ? stone : 0x92836e, 0, 0.036 + 0.071 * k, 1.493 - 0.089 * k, 0.944 - k * 0.073, 0.072, 0.228);
  }
  box(g, stone, 0, 2.532, 0, 0.47, 0.099, 0.47);
  flag(g, 0, 2.571, 0, 1.874);
  const tower = group();
  fit(tower, source, 0, 0, 1.476, 1.413, 2.84681);
  return tower;
}
