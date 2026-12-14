import { recipe } from './studio.mjs';
import { beam, box, brass, cream, dark, fit, group, light, oak, stone, team, timber, trim, wood } from './joinery.mjs';

// Share the survey stakes and stonework across the three silhouettes.
// Keep the side facing the camera open so the worker remains visible.
function footing(site, tier) {
  box(site, dark, 0, 0.038, 0, 2, 0.076, 2);
  box(site, 0x926943, 0, 0.08, 0, 1.94, 0.026, 1.94);
  for (let side = 0; side < 4; side++) {
    const face = group(site, 0, 0, 0, (side * Math.PI) / 2);
    const height = [0.345, 0.84, 1.12][tier];
    // One corner post per side. The dark band is a rope lashing.
    box(face, wood, -0.772, 0.09 + height / 2, 0.772, 0.088, height, 0.088);
    box(face, beam, -0.772, height - 0.026, 0.772, 0.098, 0.069, 0.098);
    box(face, light, -0.772, height + 0.094, 0.772, 0.089, 0.015, 0.089);
    const rows = tier + (side >= 2 ? 1 : 0);
    for (let row = 0; row <= rows; row++) {
      const count = row % 2 === 0 ? 4 : 5;
      for (let j = 0; j < count; j++) {
        if (side === 0 && j >= 1 && j <= count - 2) continue;
        const x = 1.45 * ((j + 0.5) / count - 0.5);
        const color = [stone, 0xbaac95, light, 0xcdbb9e][(j + row * 2 + side) % 4];
        box(face, color, x, 0.153 + row * 0.118, 0.735, 1.45 / count - 0.009, 0.115, 0.143);
      }
    }
    box(face, tier ? wood : cream, 0, height + 0.005, 0.772, 1.54, tier ? 0.07 : 0.023, tier ? 0.068 : 0.021);
    if (tier) {
      const start = side === 0 ? 0.36 : -0.032;
      timber(face, oak, [start, 0.15, 0.809], [0.76, height, 0.809], 0.068, 0.046);
      timber(face, oak, [-start, 0.15, 0.809], [-0.76, height, 0.809], 0.068, 0.046);
      if (tier === 2) box(face, wood, 0, 0.593, 0.811, 1.58, 0.065, 0.061);
    }
  }
  const clothTop = [0.37, 0.85, 1.14][tier];
  box(site, team, 0.455, clothTop - 0.129, 0.844, 0.337, 0.293, 0.024);
  box(site, trim, 0.455, clothTop + 0.015, 0.825, 0.341, 0.03, 0.094);
  box(site, brass, 0.455, clothTop - 0.23, 0.859, 0.339, 0.032, 0.014);
}

function yard(tier) {
  const site = group();
  footing(site, tier);
  const lumber = group(site, -0.334, 0.094, 0.125, -0.13);
  for (let j = 0; j < 5; j++) {
    box(lumber, j % 2 ? oak : wood, ((j % 3) - 1) * 0.149, 0.059 + Math.floor(j / 3) * 0.13, 0, 0.135, 0.12, 0.957);
  }
  for (const z of [-0.283, 0.271]) box(lumber, beam, -0.074, 0.256, z, 0.3, 0.027, 0.046);
  if (tier === 0) {
    // Leave a stack of the next courses ready for the mason.
    for (let row = 0; row < 3; row++) {
      for (let j = 0; j < 2; j++)
        box(site, (j + row) % 2 ? stone : light, 0.235 + j * 0.223, 0.152 + row * 0.117, -0.09, 0.208, 0.109, 0.471);
    }
  } else if (tier === 1) {
    fit(site, recipe('orchard-tripod-ladder'), 0.26, -0.093, 0.536, 0.716, 0.964, 0.095, -0.31);
  } else {
    fit(site, recipe('slate-quarry-crane'), 0.057, -0.035, 1.43, 1.13, 1.39, 0.112, -0.46);
    for (const edge of [-1, 1]) {
      for (let j = 0; j < 2; j++) box(site, j ? wood : oak, edge * (0.781 + j * 0.127), 0.674, 0, 0.12, 0.048, 1.924);
    }
  }
  return site;
}

export function workSites() {
  return { footings: yard(0), framing: yard(1), hoist: yard(2) };
}
