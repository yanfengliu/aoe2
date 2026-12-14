import { Faces } from './faces.mjs';
import { beam, box, fit, flag, group, oak, round, team, wood } from './joinery.mjs';
import { blueSlate } from './tiles.mjs';
import { yard } from './paddock.mjs';
import { recipe } from './studio.mjs';
import { loft, planking, upright, wall } from './craftYards.mjs';
import { hanging } from './tracery.mjs';

const { PI, cos, sin } = Math;

// Alternate the bend at each upright. Both sides of the thin
// withies show through gaps when the yard is seen across the field.
function hurdle(g, side) {
  const rail = group(g, side * 1.343, 0.073, 0.617);
  const willow = new Faces();
  for (let i = 0; i <= 8; i++) {
    const z = (i - 4) * 0.154;
    const r = i % 4 ? 0.02 : 0.037;
    round(rail, wood, 0, 0.226, z, r, 0.461, r * 0.76, 5);
    if (!(i % 4)) round(rail, oak, 0, 0.466, z, r * 0.86, 0.021, r * 0.77, 5);
  }
  box(rail, beam, 0, 0.415, 0, 0.064, 0.046, 1.314);
  for (let j = 0; j < 8; j++) {
    const point = (i, t) => {
      const x = (0.035 + 0.009 * cos(i * 1.57)) * cos(PI * (i + j));
      return [x, 0.046 + 0.044 * j + 0.007 * sin(i * 3 + j * 8) + t, (i - 4) * 0.154];
    };
    for (let i = 0; i < 8; i++) {
      const hue = [0x985935, 0x8d663b, 0xaa7140, 0x99603f][(i + j * 3) % 4];
      const a = point(i, 0),
        b = point(i, 0.041),
        c = point(i + 1, 0.041),
        d = point(i + 1, 0);
      willow.quad(hue, a, b, c, d);
      willow.quad(hue, d, c, b, a);
    }
  }
  willow.addTo(rail);
}
function bale(g, x, z, s) {
  const roll = group(g, x, 0.073, z, s * 0.051);
  const shade = [0xc8a366, 0xddaf68, 0x9f7441, 0xc99555];
  for (let j = 0; j < 3; j++) {
    const y = 0.123 + j * 0.241;
    box(roll, shade[(j + s + 1) % 4], 0, y, 0, 0.722, 0.233, 0.376);
    for (let i = -1; i <= 1; i += 2) box(roll, 0x635641, i * 0.204, y, 0, 0.021, 0.241, 0.389);
    for (let i = 0; i < 13; i++) {
      const h = 0.046 + 0.063 * cos(i * 2.99 + j);
      box(roll, shade[(i + j) % 4], (i - 6) * 0.055, y + h, 0.192, 0.049, 0.012, 0.016).rotation.z =
        0.294 * sin(i * 76 + j);
    }
  }
}
function practice(g, i) {
  const stand = recipe('archery-target-stand');
  const hoop = stand.getObjectByName('TargetButt').children.filter((p) => p.isMesh);
  if (hoop.length !== 7) throw Error('Missing target face');
  const rings = [0xc8a366, 0x8d663b, 0xebd6a8, 0x995437, 0xe8ca92, 0x443730, 0xb7482c];
  hoop.forEach((part, j) => {
    part.material = part.material.clone();
    part.material.color.setHex(rings[j]);
  });
  const pennant = stand.getObjectByName('WindFlag');
  for (const part of pennant.children)
    if (part.material.color.getHex() === 0xd93b32) {
      part.material = part.material.clone();
      part.material.color.setHex(team);
    }
  fit(g, stand, 0.868 * i, 0.633 + 0.06 * cos(i * 3), 0.568, 0.563, 1.044, 0.073, 0.238 - i * 0.131);
}
export function range() {
  const g = yard(2.94, 2.76);
  loft(group(g, 0, 0, -0.571, PI / 2), 1.418, 2.763, 1.199, 0.55, blueSlate, 0.141);
  wall(g, 0, -1.128, 2.505, 2, 9);
  planking(g, 0, -1.128, 2.462, 1.104, 0, 0.329);
  for (const x of [-1.242, -0.434, 0.434, 1.242]) {
    const d = x < 0 ? 1 : -1;
    upright(g, x, -1.127, 1.132, d, 1);
    upright(g, x, -0.009, 1.132, d, -1);
  }
  for (let i = -1; i <= 1; i++) {
    bale(g, 0.863 * i, -0.66, i);
    practice(g, i);
  }
  for (const s of [-1, 1]) {
    wall(g, s * 1.246, -0.57, 1.091, 3, 4, PI / 2);
    planking(g, s * 1.245, -0.562, 1.079, 0.742, PI / 2, 0.452);
    hanging(g, s * 1.238, 1.074, 0.055, 0.197, 0.388);
    hurdle(g, s);
  }
  flag(g, -0.32, 1.768, -0.571, 0.724);
  return g;
}
