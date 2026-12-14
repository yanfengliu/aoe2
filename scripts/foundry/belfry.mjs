import { recipe } from './studio.mjs';
import { box, brass, flag, group, round, timber, wood } from './joinery.mjs';
import { spire } from './spire.mjs';

function bell(g) {
  const bell = recipe('harbor-bell-tower').getObjectByName('HarborBell');
  bell.position.set(0, 0.583, 0);
  bell.scale.setScalar(0.84);
  for (const part of bell.children) {
    const bronze = part.geometry.type === 'LatheGeometry';
    part.material = part.material.clone();
    part.material.color.setHex(bronze ? (part.position.y < -0.3 ? 0x8e693c : 0xb8884e) : 0x473526);
  }
  g.add(bell);
  round(g, 0x49372a, 0, 0.133, 0, 0.031, 0.092, 0.019, 7);
  round(g, 0x836340, 0, 0.078, 0, 0.043, 0.064, 0.038, 8);
}

// Origin at the belfry floor, just below the lower ring of posts.
export function belfry(parent, x, y, z) {
  const g = group(parent, x, y, z);
  spire(g, 0, -0.231, 0, 0.747, 0.233, 0.469, 8, 2);
  round(g, 0x573928, 0, 0.021, 0, 0.501, 0.067, 0.483, 8);
  const post = 0.386;
  for (let i = 0; i < 8; i++) {
    const side = group(g, 0, 0, 0, (i * Math.PI) / 4);
    box(side, wood, 0, 0.354, post, 0.061, 0.607, 0.068);
    for (const h of [0.081, 0.601]) {
      box(side, 0x9b6240, 0, h, post, 0.081, 0.063, 0.078);
    }
    timber(side, 0x754834, [0, 0.423, post], [0.135, 0.627, post - 0.057], 0.035);
  }
  round(g, 0x492d1c, 0, 0.637, 0, 0.499, 0.056, 0.483, 8);
  box(g, 0x382524, 0, 0.603, 0, 0.786, 0.074, 0.113);
  bell(g);
  spire(g, 0, 0.728, 0, 0.69, 0.571, 0.081, 8, 5);
  round(g, brass, 0, 1.357, 0, 0.092, 0.101, 0.044);
  flag(g, 0, 1.368, 0, 0.821);
  return g;
}
