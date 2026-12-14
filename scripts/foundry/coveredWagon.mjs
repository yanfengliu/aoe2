import { Box3, Vector3, MeshStandardMaterial } from 'three';
import { recipe } from './studio.mjs';
import { wheelbase } from './axles.mjs';
import { drawbar } from './tradeCart.mjs';
import { Faces } from './faces.mjs';
import { box, timber, wood, slate, brass, beam, oak, roof, flag, team, round } from './joinery.mjs';

const wrought = 0x443f39,
  rivet = 0x776350,
  hide = 0x4c3424,
  flax = 0xe3af63;
const planks = [0x855031, 0x7c4c2a, 0x99603f, 0x855031, 0x7c4c2a];

// A belted carriage trunk behind the tailgate. Keep its bevel and lid
// clear of the end boards. Two leather loops hold it down on the shelf.
function chest(g) {
  const coffer = recipe('clockwork-stagecoach').getObjectByName('RoofTrunk').clone();
  coffer.position.set(0, 0, 0);
  coffer.rotation.set(0, 0, 0);
  coffer.scale.set(0.657, 0.76, 0.402);
  const bounds = new Box3().setFromObject(coffer, true);
  const center = bounds.getCenter(new Vector3());
  coffer.position.set(-center.x, 0.525 - bounds.min.y, -0.878 - center.z);
  if (coffer.children.length !== 2 || coffer.children.some((m) => !m.isMesh))
    throw new Error('Unrecognized carriage trunk');
  coffer.children[0].material = new MeshStandardMaterial({ color: 0x5e3321 });
  coffer.children[1].material = new MeshStandardMaterial({ color: wrought });
  g.add(coffer);
  box(g, beam, 0, 0.499, -0.866, 0.665, 0.058, 0.314);
  for (const s of [-1, 1]) {
    box(g, hide, s * 0.173, 0.653, -1.009, 0.043, 0.252, 0.021);
    box(g, hide, s * 0.173, 0.772, -0.876, 0.043, 0.018, 0.266);
    box(g, brass, s * 0.173, 0.652, -1.024, 0.051, 0.057, 0.016);
    box(g, hide, s * 0.173, 0.652, -1.035, 0.026, 0.032, 0.011);
    timber(g, wrought, [s * 0.239, 0.326, -0.737], [s * 0.239, 0.475, -0.96], 0.044, 0.035);
  }
  box(g, wrought, 0, 0.617, -1.004, 0.095, 0.09, 0.022);
  round(g, brass, 0, 0.628, -1.022, 0.026, 0.022, 0.018, 6).rotation.x = -Math.PI / 2;
}

// A folded coat of arms hung from the rail between the posts. Cut
// each hem to follow the pleats. The lozenge is woven into the panels.
function livery(f, side, center) {
  const point = (i, j) => {
    const u = i / 8,
      v = j / 14,
      end = u * u;
    const sag = Math.sin(u * Math.PI * 2.4 + v * 1.57 + center * 2.9) * (0.006 + v * 0.009);
    return [
      side * (0.468 + sag + 0.014 * v * v),
      1.102 - v * (0.495 - 0.081 * end) + 0.009 * Math.cos(7 * u + side + center) * v,
      0.243 * u + center + 0.012 * Math.sin(v * 6 + center * 3) * v,
    ];
  };
  // Align the diagonals with the inlay, so its edge follows a
  // continuous seam across the ridges and hollows of the cloth.
  const stitch = (a, b, c) => {
    const i = Math.abs(a[0] + b[0] + c[0]) / 3;
    const v = (a[1] + b[1] + c[1]) / 3;
    const d = i + Math.abs(v);
    const hue =
      v < -6 || i > 7
        ? slate
        : i > 6 || (v > 5 && v < 6)
          ? flax
          : v > 6
            ? slate
            : d < 1
              ? flax
              : d < 3
                ? slate
                : d < 5
                  ? flax
                  : team;
    const p = ([u, y]) => point(u, 7 + y);
    f.triangle(hue, p(a), p(side > 0 ? b : c), p(side > 0 ? c : b));
  };
  for (let i = -8; i < 8; i++)
    for (let j = -7; j < 7; j++) {
      const a = [i, j],
        b = [i + 1, j],
        c = [i + 1, j + 1],
        d = [i, j + 1];
      if (i < 0 === j < 0) {
        stitch(a, b, d);
        stitch(b, c, d);
      } else {
        stitch(a, b, c);
        stitch(a, c, d);
      }
    }
}

function gate(g, s) {
  for (let i = 0; i < 5; i++) {
    box(g, planks[4 - i], 0, 0.511 + i * 0.118, s * 0.697, 0.801, 0.114, 0.064);
  }
  for (const x of [-0.282, 0.282]) {
    box(g, wrought, x, 0.756, s * 0.738, 0.045, 0.559, 0.021);
    for (const y of [0.511, 0.736, 0.965])
      round(g, rivet, x, y, s * 0.754, 0.013, 0.017, 0.01, 6).rotation.x = (s * Math.PI) / 2;
  }
  box(g, beam, 0, 1.064, s * 0.693, 0.879, 0.067, 0.105);
  box(g, oak, 0, 1.107, s * 0.693, 0.895, 0.021, 0.117);
  for (const y of [0.48, 0.973]) {
    for (const x of [-1, 1]) {
      box(g, wrought, x * 0.351, y, s * 0.745, 0.176, 0.045, 0.016);
      round(g, rivet, x * 0.366, y, s * 0.754, 0.028, 0.116, 0.026, 8);
    }
  }
}

function cabin(g, s, f) {
  for (let i = 0; i < 5; i++) box(g, planks[i], s * 0.397, 0.511 + i * 0.118, 0, 0.059, 0.114, 1.378);
  for (const z of [-0.692, 0, 0.692]) {
    const x = s * 0.403;
    box(g, beam, x, 0.951, z, 0.088, 1.09, 0.083);
    for (const y of [0.522, 1.044, 1.391]) {
      box(g, wrought, x, y, z, 0.1, 0.073, 0.093);
      round(g, rivet, s * 0.46, y, z, 0.016, 0.019, 0.012, 6).rotation.z = (-s * Math.PI) / 2;
    }
  }
  box(g, oak, s * 0.402, 1.095, 0, 0.113, 0.04, 1.477);
  box(g, beam, s * 0.403, 1.447, 0, 0.104, 0.065, 1.529);
  for (const b of [-1, 1]) {
    timber(g, wood, [s * 0.402, 1.178, b * 0.69], [s * 0.402, 1.452, b * 0.361], 0.052, 0.069);
    livery(f, s, b * 0.345);
    for (const z of [-0.194, 0.194])
      round(g, brass, s * 0.477, 1.074, b * 0.345 + z, 0.018, 0.022, 0.013, 6).rotation.z = (-s * Math.PI) / 2;
  }
}

export function warWagon() {
  const g = wheelbase();
  const cloth = new Faces();
  for (const s of [-1, 1]) {
    gate(g, s);
    cabin(g, s, cloth);
    drawbar(g, s);
  }
  cloth.addTo(g);
  chest(g);
  roof(g, 0, 1.507, 0, 1.17, 1.746, 0.294);
  flag(g, 0, 1.777, -0.473, 0.821);
  return g;
}
