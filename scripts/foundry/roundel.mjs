import { Mesh, MeshStandardMaterial } from 'three';
import { Anatomy } from './anatomy.mjs';
import { recipe } from './studio.mjs';
import { studioPiece } from './regaliaTrim.mjs';
import { team, slate } from './joinery.mjs';

// The wrist is the origin in the standing pose. Keep the studio rim,
// fasteners and relief, dropping the display stand and flat backing.
export function roundel() {
  const g = new Anatomy([{ name: 'LeftHand' }]);
  const root = recipe('viking-round-shield').getObjectByName('ShieldTilt');
  studioPiece(g, root, 'LeftHand', (m, shade) => {
    if (m.parent === root && (shade === 0x2e5478 || shade === 0xf3efdb)) return;
    const color = shade === 0x3e878e ? 0x296b69 : shade === 0x59676a ? 0x80919b : shade;
    return (q) => [q.x, q.y - 0.84, q.z - 0.07, color];
  });
  // Slightly recessed seams separate the painted boards.
  const r = 0.543;
  const point = (x, y, z, c) => g.point(x, y, z, c, 'LeftHand');
  for (let i = 0; i < 11; i++) {
    const l = -1 + (i * 2) / 11;
    const color = i % 2 ? team : slate;
    const columns = [];
    for (let k = 0; k <= 5; k++) {
      const edge = k === 0 || k === 5;
      const x = (l + 0.0015 + k * 0.03575) * r;
      const y = Math.sqrt(r * r - x * x);
      const d = edge ? 0.029 : 0.036;
      const column = [];
      for (const face of [1, -1])
        for (const t of [-1, 0, 1]) {
          column.push(point(x, t * y, d * face, face < 0 ? (i % 2 ? 0x97603a : 0x825031) : edge ? slate : color));
        }
      if (k) {
        const prev = columns.at(-1);
        for (const [a, b] of [
          [0, 1],
          [1, 2],
          [2, 5],
          [5, 4],
          [4, 3],
          [3, 0],
        ]) {
          g.face(prev[a], column[a], column[b]);
          g.face(prev[a], column[b], prev[b]);
        }
      }
      columns.push(column);
    }
  }
  for (let k = 0; k < 4; k++) {
    const t = ((k + 0.5) * Math.PI) / 2;
    const u = Math.cos(t),
      v = Math.sin(t);
    const stripe = (r, w) => point(r * u - w * v, r * v + w * u, 0.039, 0xedd9a5);
    const ring = [
      [0.16, 0],
      [0.28, 0.066],
      [0.4, 0.032],
      [0.5, 0.028],
      [0.52, 0],
    ];
    const sides = ring.map(([r, w]) => [stripe(r, -w), stripe(r, w)]);
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = sides[i - 1],
        [c, d] = sides[i];
      if (i > 1) g.face(a, c, b);
      if (i < ring.length - 1) g.face(b, c, d);
    }
  }
  const art = g.geometry().deleteAttribute('joints');
  art.scale(0.692, 0.692, 0.651).rotateY(1.103).translate(0.103, -0.067, 0.054);
  return new Mesh(art, new MeshStandardMaterial({ vertexColors: true }));
}
