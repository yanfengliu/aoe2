import { Faces } from './faces.mjs';
import { recipe } from './studio.mjs';
import { box, brass, fit, group, panel, timber } from './joinery.mjs';
import { spire } from './spire.mjs';
import { blueSlate, tiledGable } from './tiles.mjs';
import { masonry, stack } from './masonry.mjs';
import { lancet, hanging } from './tracery.mjs';

function arcade(g) {
  const f = new Faces();
  const pier = (t, z) => [0.208 * Math.sin(t), 2.994 + 0.181 * Math.cos(t), z];
  const lintel = (t, z) => [0.208 * Math.sin(t), 3.205, z];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5 - 0.5) * Math.PI,
      b = a + Math.PI / 5;
    for (const z of [0.215, 0.334]) {
      f.quad(i % 2 ? 0xb7ab95 : 0xc2b6a1, pier(a, z), pier(b, z), lintel(b, z), lintel(a, z), z === 0.215);
    }
    f.quad(0x726253, pier(a, 0.215), pier(b, 0.215), pier(b, 0.334), pier(a, 0.334));
  }
  f.addTo(g);
}

function doors(g) {
  const entry = group(g, 0.1, 0.14, 1.266);
  const oak = [0x754125, 0x834e2b, 0x6e3e25, 0x643621];
  for (let i = 0; i < 10; i++) box(entry, oak[i % 4], (i - 4.5) * 0.046, 0.435, 0, 0.044, 0.868, 0.017);
  for (const side of [-1, 1]) {
    for (const y of [0.149, 0.664]) {
      box(entry, 0x322720, side * 0.137, y, 0.013, 0.195, 0.033, 0.012);
      box(entry, 0xb5945b, side * 0.067, y, 0.023, 0.017, 0.017, 0.012);
    }
    box(entry, brass, side * 0.052, 0.401, 0.023, 0.027, 0.053, 0.023);
    box(entry, 0xbba98f, side * 0.386, 0.38, -0.059, 0.088, 0.76, 0.142);
  }
  box(entry, 0xd4c4a8, 0, 1.447, 0.008, 0.074, 0.091, 0.076);
  // Hood moulding over the entrance.
  for (const side of [-1, 1]) {
    timber(entry, 0x686660, [0, 1.454, -0.14], [side * 0.513, 1.07, -0.14], 0.071, 0.27);
    timber(entry, 0xd4c4a8, [0, 1.471, 0.006], [side * 0.516, 1.083, 0.006], 0.048, 0.058);
  }
}

// Only five of the apse's eight sides project beyond the nave. Give
// those roof facets overlapping slates and leave the full cone as backing.
function apse(g) {
  const shell = group(g, 0.1, 0, -1.16);
  const roof = new Faces();
  const step = Math.PI / 4;
  for (let k = 2; k <= 6; k++) {
    const wall = group(shell, 0, 0, 0, k * step);
    if (k !== 2 && k !== 6) lancet(wall, 0, 0.732, 0.526, 0.206, 0.728);
    const edge = (t, u, lip = 0) => {
      const a = (k - 0.5) * step,
        b = a + step,
        r = 0.622 * (1 - t);
      return [
        r * ((1 - u) * Math.sin(a) + u * Math.sin(b)),
        1.24 + t * 0.44 + lip,
        r * ((1 - u) * Math.cos(a) + u * Math.cos(b)),
      ];
    };
    for (let h = 0; h < 3; h++) {
      const n = 4 - h,
        low = h / 3,
        high = (h + 1) / 3;
      for (let i = 0; i < n; i++) {
        const left = i / n,
          right = (i + 1) / n;
        const p = edge(low, left, 0.017),
          q = edge(low, right, 0.017);
        const tint = blueSlate[(k * 5 + i * 3 + h) % 8];
        if (h === 2) roof.triangle(tint, p, q, edge(1, 0.5, 0.004));
        else roof.quad(tint, p, q, edge(high, right, 0.004), edge(high, left, 0.004));
        roof.quad(0x38373a, edge(low, left), edge(low, right), q, p);
      }
    }
  }
  roof.addTo(shell);
  // Upper gable light.
  lancet(group(g, 0.1, 0, -1.12, Math.PI), 0, 1.977, 0.013, 0.177, 0.428);
}

export function parish() {
  const g = recipe('stone-parish-chapel').getObjectByName('ParishChapel');
  const [floor, , pediment, left, right, ridge] = g?.children ?? [];
  const tower = g?.children.find((o) => o.geometry?.type === 'ConeGeometry' && o.position.y > 3.6);
  if (
    floor?.material?.name !== 'Chapel base' ||
    ridge?.material?.name !== 'Chapel quoins' ||
    !tower ||
    pediment.geometry.type !== 'ExtrudeGeometry' ||
    left.rotation.z <= 0 ||
    right.rotation.z >= 0
  )
    throw Error('Unexpected parish roof');
  // Keep the studio bell, nave, buttresses and rose. Extend the gable
  // to sit on the front wall, then lay slate over the two timber slopes.
  const door = g.getObjectByName('ChapelDoor');
  const sides = g.children.filter((o) => o.isGroup && Math.abs(o.rotation.y) === Math.PI / 2);
  if (!door || sides.length !== 2) throw Error('Unexpected chapel openings');
  g.remove(tower, ridge, door, ...sides);
  // Lift the rose, its spokes and the glass together to clear the hood.
  const rose = g.children.filter((o) => o.position.y === 1.78);
  if (rose.length !== 7 || !rose.some((o) => o.material.name === 'Optical glass'))
    throw Error('Unexpected rose window');
  for (const part of rose) part.position.y += 0.061;
  pediment.scale.z = 2.12 / 1.9264;
  const roof = group(g, 0.1, 1.514, -0.06);
  tiledGable(roof, 2.24, 2.278, 1.032, blueSlate, 0.208);
  spire(g, -0.74, 3.294, 0.56, 0.393, 0.99, 0.032, 8, 5);
  const steeple = group(g, -0.74, 0, 0.56);
  for (let i = 0; i < 4; i++) {
    const face = group(steeple, 0, 0, 0, i * Math.PI * 0.5);
    arcade(face);
    if (i) lancet(face, 0, 2.376, 0.367, 0.178, 0.384);
    else hanging(face, 0, 2.605, 0.41, 0.341, 0.541);
  }
  hanging(group(steeple, 0, 0, 0, -Math.PI * 0.5), 0, 2.018, 0.376, 0.29, 0.54);
  for (const sign of [-1, 1]) {
    const wall = group(g, 0.1 + sign * 0.83, 0, -0.06, sign * Math.PI * 0.5);
    masonry(wall, 2.114, 0, 0.162, 1.325, 9, 10);
    for (const side of [-1, 1]) lancet(wall, side * 0.38, 0.889, 0.027, 0.247, 0.754);
    for (const z of [-0.82, -0.06, 0.7]) {
      const pier = group(g, 0.1 + sign * 0.9, 0, z);
      for (const y of [0.263, 0.948, 1.389]) box(pier, 0xb6a58e, 0, y, 0, 0.271, 0.061, 0.26);
    }
    const flank = group(g, 0.1 + sign * 0.474, 0, 1.002);
    masonry(flank, 0.694, 0, 0.146, 1.319, 3, 10);
    lancet(g, 0.1 + sign * 0.651, 0.862, 1.035, 0.166, 0.676);
  }
  apse(g);
  doors(g);
  return g;
}

// Turn the jettied timber frame into the living quarters. Replace the
// inn sign and brackets with the owner's cloth. Leave a sheltered entry
// beneath the upper storey, with light from the side and rear.
function quarters() {
  const g = recipe('english-tudor-tavern').getObjectByName('TudorTavern');
  const sign = g?.getObjectByName('TavernSign');
  const brackets = g?.children.filter((o) => o.material?.name === 'Graphite chassis' && o.position.x > 1);
  const stackParts = g?.children.filter((o) => o.material?.name === 'Chimney brick' || o.position.y === 2.86);
  const ridge = g?.children.find((o) => o.position.y === 2.63);
  if (!sign || !ridge || brackets.length !== 2 || stackParts.length !== 3) throw Error('Unexpected timber quarters');
  g.remove(sign, ridge, ...brackets, ...stackParts);
  // Darken the substrate. Only the new covering should catch the light.
  for (const o of g.children) {
    if (o.material?.name === 'Trim paint' || o.material?.name === 'Optical glass') {
      o.material = o.material.clone();
      o.material.color.setHex(o.position.y > 2 ? 0x49362c : 0x3a5062);
    }
  }
  tiledGable(group(g, 0, 1.889, 0), 2.79, 1.96, 0.8, undefined, 0.154);
  stack(g, 0.817, 2.064, -0.422);
  const wall = group(g, 0, 0, 0, Math.PI / 2);
  masonry(wall, 1.465, 0.971, 0.163, 0.83, 7, 6);
  hanging(wall, 0, 1.745, 1.132, 0.246, 0.595);
  for (const s of [-1, 1]) {
    panel(wall, s * 0.373, 0.604, 0.997, 0.29, 0.405);
    panel(wall, s * 0.297, 1.465, 1.093, 0.264, 0.34);
  }
  const back = group(g, 0, 0, 0, Math.PI);
  masonry(back, 1.927, 0.782, 0.166, 0.833, 9, 7);
  for (const s of [-1, 1]) panel(back, s * 0.683, 1.462, 0.87, 0.35, 0.42);
  box(back, 0x694432, 0, 1.82, 0.86, 2.217, 0.084, 0.079);
  box(g, 0x806f60, 0.34, 0.065, 0.847, 0.652, 0.13, 0.178);
  return g;
}

export function monastery() {
  const root = group();
  fit(root, parish(), 0, 0, 1.787, 2.517, 2.931);
  fit(root, quarters(), 0.897, -0.655, 1.614, 1.125, 1.683);
  return root;
}
