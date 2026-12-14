import { Box3 } from 'three';
import { windshaft } from '../../src/rendering/foundry/windshaft.ts';
import { Faces } from './faces.mjs';
import { recipe } from './studio.mjs';
import { barrel, beam, box, brass, door, group, panel, round, team, timber, wood } from './joinery.mjs';
import { spire } from './spire.mjs';
import { rigWindmill } from './sailcloth.mjs';

const sides = 8;
const step = (2 * Math.PI) / sides;
const cos = Math.cos(step / 2);
const slope = 0.097;
const radius = (y) => 0.709 - slope * y;
const face = (y) => radius(y) * cos;
const span = (y) => radius(y) * Math.sin(step / 2);
const lime = [0xc8b39a, 0xc5ad94, 0xd1b99f, 0xb9a48e, 0xc8b59c, 0xb6a08a];

// Follow the taper of the octagon so the stones, door and shutters
// stay flush with the shell at both top and bottom.
function base(root) {
  const high = 1.219;
  round(root, 0x756457, 0, high / 2, 0, radius(0), high, radius(high), sides).rotation.y = step / 2;
  for (let n = 0; n < sides; n++) {
    const g = group(root, 0, 0, 0, n * step);
    const blocks = new Faces();
    for (let j = 0; j < 10; j++) {
      const shift = (n + j) % 2 ? 0.47 : 0;
      const lo = (j * high) / 10,
        hi = lo + high / 10 - 0.004;
      for (let k = 0; k < 3 + shift; k++) {
        const edge = Math.min((k + 1 - shift) / 3, 1) - 0.003;
        const left = Math.max((k - shift) / 3, 0) + 0.002;
        const lip = 0.005 + 0.005 * Math.sin(n * 10 + j * 35 + k * 3) ** 2;
        const pt = (y, t, l = lip) => [(2 * t - 1) * span(y), y, face(y) + l];
        const a = pt(lo, left),
          b = pt(lo, edge),
          c = pt(hi, edge),
          d = pt(hi, left);
        const color = lime[(j * 3 + n * 7 + k * 5) % lime.length];
        blocks.quad(color, a, b, c, d);
        blocks.quad(color, d, c, pt(hi, edge, 0), pt(hi, left, 0));
        blocks.quad(0x867566, pt(lo, left, 0), pt(lo, edge, 0), b, a);
      }
    }
    blocks.addTo(g);
    const inset = group(g, 0, 0, face(0));
    inset.rotation.x = -Math.atan(slope * cos);
    if (!n) door(inset, 0, 0.081, 0.009, 0.369, 0.894);
    else if (n % 2 === 0) panel(inset, 0, 0.578, 0.01, 0.228, 0.312);
  }
  for (const side of [-1, 1]) {
    barrel(root, side * 0.455, 0.004, 0.678, side > 0 ? 0.391 : 0.311);
  }
  box(root, 0xac9b84, 0, 0.041, 0.723, 0.525, 0.082, 0.201);
}

function granary(root) {
  const lo = 1.18,
    hi = 2.668;
  round(root, 0xe3c79f, 0, (lo + hi) * 0.5, 0, radius(lo), hi - lo, radius(hi), sides).rotation.y = step / 2;
  for (let n = 0; n < sides; n++) {
    const g = group(root, 0, 0, 0, n * step);
    const post = (y) => [span(y), y, face(y)];
    timber(g, beam, post(1.194), post(2.665), 0.062);
    for (const y of [1.295, 1.699, 2.198, 2.64]) {
      box(g, beam, 0, y, face(y), span(y) * 2, 0.055, 0.049);
    }
    const inset = group(g, 0, 1.95, face(1.95));
    inset.rotation.x = -Math.atan(slope * cos);
    if (n % 2 === 0) panel(inset, 0, 0, 0.006, 0.184, 0.281);
    else {
      for (const side of [-1, 1])
        timber(inset, wood, [side * 0.166, -0.24, 0.007], [-side * 0.166, 0.23, 0.007], 0.037, 0.031);
    }
    for (let j = 0; j < 4; j++) {
      const y = 2.239 + j * 0.097;
      box(g, j % 2 ? 0x855031 : 0x99603f, 0, y, face(y), span(y) * 1.82, 0.093, 0.021);
    }
    timber(g, wood, [-span(1.34), 1.34, face(1.34)], [span(1.69), 1.689, face(1.69)], 0.039);
    const bracket = group(g, 0, 0, 0, step / 2);
    timber(bracket, beam, [0, 0.798, 0.612], [0, 1.179, 0.859], 0.046);
    box(bracket, wood, 0, 1.163, 0.723, 0.072, 0.082, 0.358);
    for (let j = 1; j < 4; j++) {
      const post = group(g, 0, 0, 0, (step * j) / 4);
      box(post, wood, 0, 1.364, 0.856, 0.036, 0.23, 0.035);
    }
  }
  round(root, wood, 0, 1.224, 0, 0.685, 0.072, 0.68, 16);
  spire(root, 0, 2.715, 0, 0.594, 0.591, 0.067, 8, 6);
  round(root, brass, 0, 3.377, 0, 0.023, 0.114, 0.008, 7);
  round(root, team, 0, 2.622, 0, 0.533, 0.048, 0.563, 8);
}

// Retain the gallery, wind braces, rotating hub, four arms and axis
// from the studio mill. Rebuild the taper and move the bearing out
// far enough for a pitched sail to clear the gallery at every angle.
export function windmill() {
  const mill = recipe('timber-windmill');
  const tower = mill.getObjectByName('Windmill');
  const rotor = tower?.getObjectByName('SailRotor');
  if (!rotor || tower.children.length !== 30) throw new Error('Unexpected studio mill');
  const old = tower.children.slice();
  const sails = rigWindmill(rotor);
  const gallery = 5,
    braces = 8,
    axle = 14,
    railing = 21;
  old.forEach((mesh, i) => {
    if (i !== gallery && (i < braces || i > braces + 2) && i !== axle && i < railing) mesh.removeFromParent();
  });
  // Carry the tail braces into a common crossbeam under the cap.
  box(tower, beam, 0, 2.664, -0.485, 0.749, 0.103, 0.218);
  box(tower, wood, 0, 1.377, -1.018, 0.132, 0.094, 0.116);
  const shaft = old[axle];
  const back = 0.328;
  const length = windshaft.front - back;
  shaft.scale.y = length / shaft.geometry.parameters.height;
  shaft.position.set(0, windshaft.height, back + length / 2);
  for (const z of [0.525, 0.844, 1.014]) {
    round(tower, 0x453f3d, 0, windshaft.height, z, 0.136, 0.059, 0.136, 12).rotation.x = Math.PI * 0.5;
  }
  base(tower);
  granary(tower);
  return { mill, sails };
}

// Reserve the actual front of the hub in the tower's packed depth.
// Record the entire disk a spar can sweep, including the corners of
// the cloth. Its width at one angle can underestimate that diameter.
export function millFrame(id, geometry, sails) {
  geometry.computeBoundingBox();
  const frame = geometry.boundingBox.clone();
  if (id === 'mill') {
    const rotor = new Box3().setFromObject(sails, true);
    frame.max.z = Math.max(frame.max.z, windshaft.front + rotor.max.z);
  } else {
    const points = geometry.getAttribute('position');
    let radius = 0;
    for (let i = 0; i < points.count; i++) {
      radius = Math.max(radius, Math.hypot(points.getX(i), points.getY(i)));
    }
    // Only X is the sweep limit. Keep Y at the lowest point of the
    // actual cloth so a separately decoded rotor remains grounded.
    frame.min.x = -radius;
    frame.max.x = radius;
  }
  return frame;
}
