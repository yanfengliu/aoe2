import { Faces } from './faces.mjs';
import { group, timber, round, beam, wood, oak, slate, team, trim } from './joinery.mjs';
import { recipe } from './studio.mjs';

const sack = 0xcdab76,
  cord = 0xa06243,
  stalk = 0xe9bd64;
const { cos, sin } = Math;

// Fit the rings of the jacket and sack around the same weathered post.
function cloth(f, rings, colors, count, point) {
  let previous;
  rings.forEach((row, k) => {
    const edge = Array.from({ length: count }, (_, i) => point(...row, (i * 2 * Math.PI) / count, i));
    if (previous)
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        f.quad(colors[k - 1], previous[i], previous[j], edge[j], edge[i]);
      }
    previous = edge;
  });
}

function jacket(g, f) {
  const folds = [
    [0.706, 0.243, 0.16],
    [0.751, 0.239, 0.16],
    [0.946, 0.161, 0.121],
    [1.003, 0.161, 0.119],
    [1.169, 0.214, 0.148],
    [1.25, 0.217, 0.134],
    [1.306, 0.106, 0.098],
  ];
  cloth(f, folds, [slate, team, team, team, team, trim], 22, (y, w, d, a, i) => {
    const flare = y < 0.8;
    const r = 1 + (flare ? 0.108 : 0.049) * sin(7 * a + y);
    const hem = flare ? 0.053 * sin(i * 7.82) + 0.026 * sin(i * 33) : 0.009 * cos(a * 3.3);
    return [w * sin(a) * r, y + hem - 0.075 * w * sin(a), d * cos(a) * r + (flare ? -0.039 : 0)];
  });
  round(g, beam, 0, 0.954, 0, 0.169, 0.046, 0.167, 16).scale.z = 0.741;
  round(g, cord, 0, 0.964, 0, 0.171, 0.014, 0.17, 16).scale.z = 0.753;
  timber(g, cord, [0.097, 0.958, 0.101], [0.045, 0.797, 0.144], 0.014);
  timber(g, cord, [0.097, 0.958, 0.101], [0.14, 0.836, 0.124], 0.017);
  for (let i = 0; i < 3; i++)
    round(g, oak, 0, 1.043 + i * 0.073, 0.139 + i * 0.007, 0.012, 0.031, 0.012, 6).rotation.x = Math.PI / 2;
  const patch = 0x927151;
  f.quad(patch, [-0.156, 0.774, 0.061], [-0.087, 0.746, 0.12], [-0.076, 0.822, 0.114], [-0.146, 0.857, 0.076]);
  // Fraying lower edge and broken straw sticking below the coat.
  for (let i = 0; i < 27; i++) {
    const a = i * 2.4;
    const p = (y, r, o) => [sin(a + o) * r, y, cos(a + o) * r * 0.64 - 0.031];
    f.triangle(
      i % 4 ? stalk : 0xb38c43,
      p(0.82, 0.142, -0.05),
      p(0.82, 0.142, 0.05),
      p(0.596 + 0.076 * sin(i * 51), 0.176 + 0.031 * cos(i * 18), 0.17),
    );
  }
}

function sleeve(g, f, side) {
  const rings = [
    [0.129, 0.107],
    [0.202, 0.111],
    [0.281, 0.081],
    [0.419, 0.093],
    [0.436, 0.077],
    [0.463, 0.086],
    [0.492, 0.078],
  ];
  cloth(f, rings, [team, team, team, slate, trim, team], 13, (x, r, a) => {
    const d = r * (1 + 0.117 * cos(4 * a));
    return [side * x, 1.201 - 0.075 * side * x + d * cos(a) - 0.023 * side * (1 - x * 1.7), d * sin(a) * side - 0.014];
  });
  round(g, cord, side * 0.44, 1.201 - 0.075 * side * 0.44, -0.014, 0.093, 0.026, 0.092, 11).rotation.z =
    Math.PI / 2 - 0.075;
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4;
    const p = (x, r, t) => [x * side, 1.201 - 0.075 * side * x + r * cos(a + t), r * sin(a + t) - 0.014];
    f.triangle(
      i % 4 ? stalk : 0xb38c43,
      p(0.449, 0.053, -0.21),
      p(0.449, 0.053, 0.21),
      p(0.541 + 0.059 * cos(i * 23), 0.072 + 0.023 * sin(i * 13), 0.08),
    );
  }
}

export function scarecrow(g) {
  const s = group(g, -0.756, 0, -0.78, 0.518);
  const f = new Faces();
  timber(s, wood, [0, 0.042, 0], [0, 1.57, 0], 0.082);
  timber(s, beam, [-0.646, 1.249, -0.02], [0.653, 1.152, -0.02], 0.056, 0.053);
  jacket(s, f);
  for (const side of [-1, 1]) sleeve(s, f, side);
  const head = group(s, 0, 1.318, 0);
  head.rotation.z = -0.091;
  head.rotation.x = 0.053;
  round(head, cord, 0, 0.01, 0, 0.111, 0.058, 0.102, 12);
  const face = new Faces();
  cloth(
    face,
    [
      [0.014, 0.087],
      [0.067, 0.121],
      [0.149, 0.133],
      [0.222, 0.126],
      [0.277, 0.089],
    ],
    [sack, sack, sack, sack],
    15,
    (y, r, a) => [r * sin(a), y, r * cos(a) * 0.94],
  );
  for (const x of [-0.053, 0.053]) {
    round(head, beam, x, 0.146, 0.116, 0.014, 0.015, 0.013, 6).rotation.x = Math.PI / 2;
  }
  face.addTo(head);
  // Reuse the worker's straw brim and band without the animated rig.
  const hat = recipe('harvest-farmer').getObjectByName('StrawHat');
  hat.position.set(0, 0.221, 0);
  hat.rotation.z = 0.133;
  hat.scale.setScalar(0.603);
  head.add(hat);
  f.addTo(s);
}
