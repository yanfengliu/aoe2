import { box, fit, group, light, stone } from './joinery.mjs';
import { paving } from './masonry.mjs';
import { recipe } from './studio.mjs';

// Keep the civic footprint shared with the first town center. The
// bearing height comes from the paving so steps meet the curb.
export function plaza() {
  const root = group();
  const rise = paving(root, 3.86, 3.52);
  return { root, hall: group(root, 0, rise, 0) };
}

export function steps(root, x, z, width, height, n = 3, run = 0.118) {
  const g = group(root, x, 0, z);
  for (let j = 0; j < n; j++) {
    const h = height * (1 - j / n);
    box(g, j % 2 ? stone : light, 0, h / 2, (j + 0.5) * run - 0.004, width + j * 0.044, h, run + 0.001);
  }
}

export function clock(g, x, y, z, width) {
  const kit = recipe('town-clock-tower').getObjectByName('ClockTower');
  const dial = kit.children[10],
    hands = kit.children[14];
  if (!dial || dial.children.length !== 14 || hands?.name !== 'ClockHand') throw Error('Unexpected clock movement');
  const face = group();
  face.add(dial, hands);
  fit(g, face, x, z, width, 0.084, width, y - width * 0.5);
}
