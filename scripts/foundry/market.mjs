import { recipe, freeModel } from './studio.mjs';
import { barrel, beam, box, fit, flag, group, timber, wood } from './joinery.mjs';
import { canopy } from './canopy.mjs';

function rearTable(g) {
  const tent = recipe('desert-silk-caravan-tent');
  const rugs = tent.getObjectByName('CarpetRolls');
  const lamp = tent.getObjectByName('CampLantern');
  for (const x of [-0.692, -0.322]) for (const z of [-1.217, -0.911]) box(g, beam, x, 0.399, z, 0.055, 0.417, 0.052);
  for (let i = 0; i < 4; i++) box(g, wood, -0.514, 0.622, -1.229 + i * 0.113, 0.726, 0.057, 0.108);
  fit(g, rugs, -0.514, -1.057, 0.663, 0.37, 0.248, 0.647);
  fit(g, lamp, 0.551, 0.284, 0.119, 0.143, 0.363, 1.035);
}

function pavilion() {
  const g = recipe('market-pavilion');
  const structure = g.getObjectByName('MarketPavilion');
  // Save the timber arcade, trader sign and trays of fruit. Replace the
  // stepped canopy and the old hanging blocks together.
  for (const part of [...structure.children]) {
    if (part.isMesh && part.position.y >= 1.46) part.removeFromParent();
  }
  return g;
}

export async function tradingHall(g) {
  fit(g, pavilion(), 0, -0.377, 2.608, 1.934, 1.368, 0.072);
  for (const side of [-1, 1]) {
    fit(g, await freeModel('market-stall-94937d'), side * 0.877, 0.917, 1.116, 0.685, 1.145, 0.065, -side * 0.28);
    barrel(g, side * 0.339, 0.068, 1.13, 0.255);
    const frame = group(g, 0, 0, -0.377, side < 0 ? Math.PI : 0);
    box(frame, wood, 0, 1.407, 0.747, 2.619, 0.093, 0.099);
    box(frame, beam, 1.053, 1.418, 0, 0.126, 0.103, 1.916);
    for (const x of [-1.05, 1.05]) {
      timber(frame, wood, [x, 1.14, 0.72], [x * 1.186, 1.438, 0.935], 0.056);
    }
    box(frame, beam, 0.345, 1.424, 0, 0.062, 0.075, 1.538);
    box(frame, beam, 0.345, 1.717, 0.091, 0.076, 0.693, 0.059);
    timber(frame, wood, [0.348, 1.88, 0.091], [1.045, 1.39, 0.723], 0.054);
  }
  rearTable(g);
  canopy(g, -0.377);
  fit(g, recipe('tiered-spice-stall'), 1.093, -0.344, 0.829, 0.414, 0.957, 0.21, Math.PI / 2);
  flag(g, 0.02, 2.073, -0.339, 0.78);
  const root = group();
  fit(root, g, 0, -0.014816, 3.034, 2.830368, 2.66112);
  return root;
}
