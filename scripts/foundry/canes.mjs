import { Vector3 } from 'three';
import { Branches, joint, radial, sprig } from './leaves.mjs';

const up = new Vector3(0, 1, 0);
const angle = 2.399963;

// Let both scales grow from the same shoots. The two-triangle leaves
// have the same vein axes and tips as the fully serrated blades.
export function canes(clumps, colors) {
  const plant = new Branches();
  // Last season's bent canes and the darker shoots under the crown.
  const low = new Branches();
  const top = Math.max(...clumps.map((c) => c[1]));
  const base = new Vector3(0, 0.032, 0);
  const fork = new Vector3(0, top * 1.115, 0);
  for (const g of [plant, plant.outline]) joint(g, base, fork, 0.023, 0.011, 0x624330, 5);
  const centers = clumps.map(([x, y, z, w, h, d, hue], i) => {
    // Each cane starts within the shared woody base.
    const root = new Vector3(x * 0.05, 0.041 + 0.009 * Math.cos(i * angle), z * 0.05);
    const crown = new Vector3(x * 0.918, y * 1.398, z * 0.915);
    const foot = root
      .clone()
      .lerp(crown, 0.237)
      .addScaledVector(radial(angle * i, 0.35), 0.021);
    const knee = root
      .clone()
      .lerp(crown, 0.552)
      .addScaledVector(up, 0.024)
      .addScaledVector(radial(angle * i + 0.72, 0.16), 0.032);
    joint(plant, root, foot, 0.018, 0.014, 0x584333, 3);
    joint(plant, foot, knee, 0.014, 0.008, 0x624731);
    joint(plant, knee, crown, 0.009, 0.005, 0x775339, 3);
    joint(plant.outline, root, crown, 0.015, 0.006, 0x6f5237, 3);
    for (let j = 0; j < 4; j++) {
      const seed = i * 4 + j + 0.61;
      const a = i * angle + (j * Math.PI) / 2;
      const dir = radial(a, 0.29 + 0.69 * Math.sin(seed * 4.3));
      const offset = dir.multiply(new Vector3(w, h, d)).multiplyScalar(0.311);
      const bud = crown.clone().add(offset);
      sprig(plant, 'bramble', crown, bud, seed, 7, colors[hue], 0.195, 0.392);
    }
    const bud = new Vector3(x * 1.271, y * 0.485, z * 1.271);
    sprig(low, 'bramble', knee, bud, 44 + i, 8, colors[0], 0.185, 0.385);
    sprig(low, 'elm', fork, crown, 71 + i, 7, colors[1], 0.186, 0.351);
    const right = new Vector3(0.055, 0, 0);
    plant.outline.blade(fork.clone().add(right), fork.clone().sub(right), crown, colors[0]);
    return crown;
  });
  return { plant, centers, low };
}

// Split a short bearing cane and give each berry a stalk and a leaf.
// Keep the leaf after harvest so the bush itself stays still.
export function raceme(plant, center, bearing, size, index) {
  const out = radial(bearing, 0.12);
  const side = out.clone().cross(up).normalize();
  const node = center.clone().addScaledVector(out, 0.139).addScaledVector(up, 0.074);
  joint(plant, center, node, 0.005, 0.003, 0x586427);
  plant.outline.blade(
    center.clone().addScaledVector(side, 0.011),
    center.clone().addScaledVector(side, -0.011),
    node,
    0x525529,
  );
  return [-1, 0, 1].map((sign, i) => {
    const r = size * (i === 1 ? 1.13 : i === 0 ? 0.915 : 1.019);
    const fruit = node
      .clone()
      .addScaledVector(side, 1.89 * sign * size)
      .addScaledVector(out, (i === 1 ? 2.25 : 1.142) * size)
      .addScaledVector(up, (i === 1 ? -1.57 : 0.314 * sign) * size);
    const stem = fruit.clone().lerp(node, 0.32);
    joint(plant, node, stem, 0.0022, 0.0015, 0x799331, 3);
    const wide = side.clone().multiplyScalar(1.34 * r);
    const a = stem.clone().add(wide),
      b = stem.clone().sub(wide);
    const tip = fruit
      .clone()
      .addScaledVector(out, 1.42 * r)
      .addScaledVector(up, 0.32 * r);
    const color = (index + i) % 2 ? 0x6d922b : 0x608835;
    for (const group of [plant, plant.outline]) {
      group.blade(a, b, tip, color);
      group.blade(b, a, node, color);
    }
    return { fruit, stem, r };
  });
}
