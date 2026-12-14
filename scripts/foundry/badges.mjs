import { Faces } from './faces.mjs';
import { Vector3 } from 'three';
import { round, timber, box, group, brass, beam, team, trim, slate } from './joinery.mjs';
import { recipe } from './studio.mjs';

// Lower arc of the studio monk's beaded collar. The rigid piece is
// registered at the chest and its two ends turn into the cloth.
export function pendant() {
  const root = group(),
    ochre = 0xaf7539;
  const source = recipe('temple-monk');
  source.updateMatrixWorld(true);
  const arc = [];
  source.getObjectByName('Chest').traverse((m) => {
    if (m.geometry?.type !== 'SphereGeometry') return;
    const p = m.getWorldPosition(new Vector3());
    if (p.z > 0.09) arc.push([p.x * 0.53, 0.155 + (p.y - 1.376) * 0.89, (p.z - 0.245) * 0.39]);
  });
  if (arc.length < 3) throw Error('Expected a collar of beads');
  arc.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < arc.length; i++) {
    if (i) timber(root, ochre, arc[i - 1], arc[i], 0.009);
    round(root, brass, ...arc[i], 0.009, 0.013, 0.007, 9).rotation.x = Math.PI / 2;
  }
  // The dark edge keeps the gilt cross readable over pale cloth.
  for (const [tint, span, z] of [
    [0x5a3823, 0.034, 0.001],
    [brass, 0.024, 0.009],
  ]) {
    box(root, tint, 0, 0.077, z, span, 0.151, 0.009);
    box(root, tint, 0, 0.096, z, 0.108, span, 0.01);
  }
  round(root, ochre, 0, 0.096, 0.017, 0.025, 0.008, 0.019, 10).rotation.x = Math.PI / 2;
  round(root, 0x225762, 0, 0.096, 0.022, 0.014, 0.009, 0.009, 9).rotation.x = Math.PI / 2;
  return root;
}

// The cloth turns back slightly at the hem. The brass loops keep the
// leading edge on the staff while the free end tapers into a swallowtail.
export function standard() {
  const r = group();
  round(r, beam, 0, 0.572, 0, 0.021, 1.144, 0.016, 11);
  for (const h of [0.06, 0.182, 0.804, 0.917, 1.03, 1.114]) {
    round(r, brass, 0, h, 0, 0.024, 0.026, 0.024, 10);
  }
  round(r, brass, 0, 1.143, 0, 0.045, 0.081, 0.003, 10);
  const f = new Faces();
  const knit = [0, 0.046, 0.09, 0.47, 0.51, 0.91, 0.954, 1];
  const at = (i, k, face) => {
    const u = i / 12,
      v = knit[k];
    const fold = Math.sin(7.6 * u + 0.69 * v);
    const tail = u - 0.211 * Math.sin(v * Math.PI) * u ** 4;
    return [0.004 * face + 0.05 * fold * u, 1.087 - v * 0.31 + 0.039 * u * fold - 0.019 * u, -0.01 - 0.53 * tail];
  };
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < knit.length - 1; j++) {
      const c = j === 0 || j === 6 ? brass : j === 1 || j === 5 ? slate : i === 0 ? trim : team;
      for (const side of [-1, 1]) {
        f.quad(c, at(i, j, side), at(i + 1, j, side), at(i + 1, j + 1, side), at(i, j + 1, side), side === 1);
      }
    }
  f.addTo(r);
  return r;
}
