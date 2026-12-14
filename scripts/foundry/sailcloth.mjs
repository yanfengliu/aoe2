import { Faces } from './faces.mjs';
import { beam, box, oak, round, team, timber, wood } from './joinery.mjs';

const iron = 0x453f3d;
const bronze = 0xb18e52;
const linen = [0xf7e5c3, 0xf5e2bd, 0xefdab5];

// Each cloth follows the changing pitch of the ribs from root to tip.
// Let a little slack out between the stitches. Keep the hem on the
// outer rod and the leading seam on the spar.
function spread(arm) {
  const [spar] = arm.children;
  if (spar.geometry?.type !== 'BoxGeometry') throw new Error('Missing windmill spar');
  arm.remove(...arm.children.slice(1));
  const reach = 1.56;
  spar.position.y = reach / 2;
  spar.scale.y = reach / spar.geometry.parameters.height;
  const ribs = 6;
  const sail = new Faces();
  const point = (t, u) => {
    const span = 0.209 + 0.136 * t;
    const pitch = -0.102 + 0.075 * t;
    const belly = Math.sin(u * Math.PI) * (0.012 + 0.014 * Math.sin(t * ribs * Math.PI) ** 2);
    return [span * u, 0.36 + 1.175 * t, 0.026 + pitch * u + belly];
  };
  const across = [0, 0.243, 0.49, 0.704, 0.867, 0.915, 1];
  for (let k = 0; k < ribs; k++) {
    const along = [0, 0.25, 0.5, 0.75, 0.91, 1];
    for (let j = 0; j < along.length - 1; j++) {
      const lo = (k + along[j]) / ribs,
        hi = (k + along[j + 1]) / ribs;
      for (let i = 0; i < across.length - 1; i++) {
        const a = across[i],
          b = across[i + 1];
        const color = i === 5 || (k === ribs - 1 && j > 2) ? team : i === 4 ? 0xe6c895 : linen[(2 * i + k) % 3];
        const corners = [point(lo, a), point(lo, b), point(hi, b), point(hi, a)];
        sail.quad(color, ...corners);
        sail.quad(color, ...corners, true);
      }
    }
    timber(arm, wood, point(k / ribs, 1), point((k + 1) / ribs, 1), 0.014);
  }
  for (let k = 0; k <= ribs; k++) {
    const a = point(k / ribs, 0),
      b = point(k / ribs, 1);
    a[2] -= 0.009;
    b[2] -= 0.009;
    a[0] -= 0.042;
    b[0] += 0.018;
    timber(arm, oak, a, b, 0.021, 0.024);
    box(arm, iron, -0.004, a[1], 0, 0.076, 0.025, 0.074);
  }
  sail.addTo(arm);
}

export function rigWindmill(sails) {
  const [bearing, ...arms] = sails.children;
  if (arms.length !== 4) throw new Error('Expected a cross of four mill sails');
  sails.removeFromParent();
  sails.position.set(0, 0, 0);
  arms.forEach(spread);
  // Retain the hub from the studio kit. Turn the iron bands and end
  // grain in the same local frame, so the ring of bolts rotates too.
  bearing.scale.set(1.105, 1.375, 1.105);
  const over = (c, z, r, length, n = 12, x = 0, y = 0) => {
    round(sails, c, x, y, z, r, length, r, n).rotation.x = Math.PI / 2;
  };
  over(beam, 0.153, 0.154, 0.057);
  over(iron, 0.153, 0.174, 0.036);
  over(wood, 0.181, 0.138, 0.038);
  over(bronze, 0.205, 0.067, 0.018);
  over(iron, 0.218, 0.036, 0.017, 8);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI * 0.25;
    over(bronze, 0.204, 0.013, 0.014, 6, 0.11 * Math.sin(a), 0.11 * Math.cos(a));
  }
  return sails;
}
