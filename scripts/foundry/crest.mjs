import { Box3, Vector3 } from 'three';
import { recipe } from './studio.mjs';
import { slate, team, trim } from './joinery.mjs';

// Use the spine of the studio plume for the sweep, then split it into
// tapered feathers. Tips curl down and fan apart behind the crown.
export function plume(g) {
  const model = recipe('plumed-knight-helm');
  model.updateMatrixWorld(true);
  const spine = [];
  model.getObjectByName('HelmPlume').traverse((m) => {
    if (m.geometry?.type === 'SphereGeometry') {
      const p = new Box3().setFromObject(m).getCenter(new Vector3());
      spine.push([(p.y - 1.31) * 560 + 230, p.z * 416 - 30]);
    }
  });
  if (spine.length !== 6) throw Error('Unexpected plume sections');
  for (let k = -6; k <= 6; k++) {
    const layer = Math.abs(k) % 3;
    const spread = k / 6;
    const drop = 57 * layer + 12 * Math.cos(k * 3);
    const size = 1 + 0.147 * Math.sin(k * 9) - 0.08 * layer;
    const feather = [
      [0, 238, -32, 4, 4],
      [spread * 18, 278, -31, 8, 9],
    ];
    for (let i = 0; i < spine.length; i++) {
      const [y, z] = spine[i];
      const p = i / (spine.length - 1);
      const taper = 0.8 + 0.4 * Math.sin(p * Math.PI) - 0.48 * p ** 4;
      feather.push([
        spread * (33 + 63 * p) + 7 * Math.sin(i * 0.88 + k),
        y + 16 * Math.cos(k * 2.8) - drop * (0.22 + 0.78 * p * p),
        z * size - 10,
        11 * taper,
        (19 + layer * 3) * taper,
      ]);
    }
    const [x, y, z] = feather.at(-1);
    feather.push([x * 1.09, y - 31 - drop * 0.14, z - 17, 0.45, 0.7]);
    g.tube('Head', layer === 2 ? slate : layer === 1 ? team : trim, feather, 5);
  }
}
