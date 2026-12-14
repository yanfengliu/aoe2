import { recipe } from './studio.mjs';
import { Vector3 } from 'three';

// Fit the studio stag’s curves to this skull. Join each tine to the
// nearest point on its beam so widening the rack leaves no gaps.
export function antlers(g) {
  const stag = recipe('mountain-stag');
  stag.updateMatrixWorld(true);
  const rack = stag.getObjectByName('Antlers');
  const beams = [];
  for (const mesh of rack.children) {
    const { path, radius } = mesh.geometry.parameters;
    const source = (t) => path.getPointAt(t).applyMatrix4(mesh.matrixWorld);
    const point = (t) => {
      const p = source(t);
      const height = p.y - 1.7;
      const z = 0.378 + 0.88 * (p.z - 0.5) - 0.36 * height + 0.16 * height * height;
      return new Vector3(p.x * 0.861, 1.644 + 0.796 * height, z);
    };
    const foot = point(0),
      side = Math.sign(foot.x);
    const beam = Math.abs(foot.x) < 0.1;
    const start = new Vector3();
    if (beam) {
      beams.push(point);
      g.tube(
        'Head',
        0x79523a,
        [
          [side * 0.059, 1.597, 0.387, 0.049],
          [side * 0.061, 1.642, 0.38, 0.036],
          [side * 0.07, 1.66, 0.369, 0.039],
          [side * 0.074, 1.667, 0.362, 0.035],
        ],
        12,
      );
    } else {
      let dist = Infinity;
      for (const trunk of beams)
        for (let j = 0; j <= 64; j++) {
          const p = trunk(j / 64);
          const d = p.distanceToSquared(foot);
          if (d < dist) {
            dist = d;
            start.copy(p).sub(foot);
          }
        }
      if (dist > 0.004) throw Error('Disjoint antler tine');
    }
    const sections = [];
    const n = beam ? 19 : 11;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = point(t).addScaledVector(start, 1 - t);
      const r = radius * (beam ? 1 : 0.814) * (1.021 - 0.553 * t - 0.419 * t ** 5);
      const light = beam ? t : t * 0.6 + 0.411;
      const dye =
        light < 0.151
          ? 0x886346
          : light < 0.413
            ? 0x9d744b
            : light < 0.733
              ? 0xb29261
              : light < 0.899
                ? 0xc2a579
                : 0xdfc799;
      const bump = i === 1 && beam ? 1.23 : i % 3 ? 0.966 : 1.06;
      sections.push([p.x, p.y, p.z, r * 0.917 * bump, r * bump, 'Head', dye]);
    }
    g.tube('Head', 0xb08c64, sections, 9);
    if (beam) {
      // The small brow tine inclines forward over each eye.
      const q = point(0.163);
      g.tube(
        'Head',
        0xb28c54,
        [
          [q.x, q.y, q.z, 0.018],
          [q.x * 1.11, q.y + 0.027, q.z + 0.038, 0.016],
          [q.x * 1.17, q.y + 0.062, q.z + 0.085, 0.011],
          [q.x * 1.12, q.y + 0.117, q.z + 0.137, 0.001, 0.001, 'Head', 0xd8b884],
        ],
        7,
      );
    }
  }
  if (beams.length !== 2) throw Error('The stag has lost a beam');
}
