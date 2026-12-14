import { rollingStock } from './axles.mjs';
import { barrel, beam, box, fit, flag, group, oak, team, timber, wood } from './joinery.mjs';
import { clay } from './tiles.mjs';
import { yard } from './paddock.mjs';
import { recipe } from './studio.mjs';
import { lantern, loft, planking, upright, wall } from './craftYards.mjs';
import { shavings } from './roundwood.mjs';
import { hanging } from './tracery.mjs';

const { PI, cos } = Math;
function shed(g) {
  loft(g, 1.928, 1.944, 1.419, 0.647, clay, 0.15);
  for (const x of [-0.81, 0.81]) {
    for (const z of [-0.832, 0.832]) upright(g, x, z, 1.358, -Math.sign(x), -Math.sign(z));
    wall(g, x, 0, 1.652, 3, 6, PI / 2);
    planking(g, x, 0, 1.642, 1.343, PI / 2, 0.451);
    timber(g, beam, [x, 0.466, -0.76], [x, 1.321, 0.757], 0.083, 0.114);
    hanging(g, x, 1.221, 0.901, 0.205, 0.435);
  }
  wall(g, 0, -0.825, 1.626, 3, 6);
  planking(g, 0, -0.822, 1.623, 1.348, 0, 0.45);
  box(g, wood, 0, 1.307, 0.826, 1.716, 0.109, 0.124);
  flag(g, 0, 2.075, -0.13, 0.787);
  const bench = recipe('trestle-workbench');
  fit(g, bench, -0.104, -0.446, 1.092, 0.554, 0.812, 0.073);
  lantern(g, -0.463, 1.276, 0.822);
  for (let i = 0; i < 6; i++) {
    box(g, i % 2 ? wood : oak, 0.667 - i * 0.019, 0.104 + 0.062 * i, -0.145, 0.13, 0.061, 1.185);
  }
  for (const z of [-0.22, 0.27]) box(g, beam, 0.525, 0.234, z, 0.062, 0.317, 0.052);
}
function stock(g) {
  const rack = group(g, -1.079, 0, 0.902, PI / 2 + 0.073);
  for (const s of [-1, 1]) box(rack, beam, s * 0.229, 0.148, 0, 0.073, 0.152, 0.518);
  for (let j = 0; j < 3; j++) {
    const y = 0.254 + j * 0.063;
    for (let i = 0; i < 3; i++) {
      const length = 0.796 + 0.074 * cos(j * 4 + i * 3);
      box(rack, [oak, 0x985935, 0x8d663b][(i + j) % 3], -0.016, y, (i - 1) * 0.154, length, 0.063, 0.143);
    }
  }
  barrel(g, -0.098, 0.073, 0.863, 0.448);
  shavings(g, -0.633, 0.813, 0.514, 92, 7);
}
export function workshop() {
  const g = yard(3.373, 2.992);
  const bay = group(g, -0.632, 0, -0.335);
  shed(bay);
  const model = rollingStock();
  // Keep the same accent as the mobile model. The signal color
  // in the source is local to the cloth on this particular cart.
  model.catapult.traverse((part) => {
    if (part.material?.color?.getHex() !== 0xc84b31) return;
    part.material = part.material.clone();
    part.material.color.setHex(team);
  });
  fit(g, model.catapult, 0.897, 0.33, 1.177, 1.628, 1.655, 0.073, -0.191);
  stock(g);
  return g;
}
