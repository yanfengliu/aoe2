import { box, brass, door, fit, group, light, roof, round, stone } from './joinery.mjs';
import { masonry, paving } from './masonry.mjs';
import { recipe } from './studio.mjs';
import { lancet, hanging } from './tracery.mjs';
import { steps } from './council.mjs';
import { Faces } from './faces.mjs';
import { markSurface } from './finishes.mjs';
import { verdigris } from './copper.mjs';

const lime = 0xe0c49a,
  chalk = 0xe4d6ba,
  ochre = 0xb3824b;

// A pear-shaped copper roof. Keep each raised seam on the same
// meridian as it passes over the shoulder and turns into the neck.
function cupola(parent) {
  const g = group(parent, 0, 3.689, 0);
  const profile = [
    [0.617, 0],
    [0.501, 0.081],
    [0.54, 0.157],
    [0.579, 0.276],
    [0.562, 0.382],
    [0.488, 0.491],
    [0.358, 0.587],
    [0.232, 0.667],
    [0.121, 0.751],
    [0.079, 0.839],
    [0.069, 0.904],
  ];
  const cap = new Faces();
  const sections = 20;
  const point = (i, j, lip = 0) => {
    const t = (i * 2 * Math.PI) / sections;
    const [r, y] = profile[j];
    return [Math.sin(t) * (r + lip), y, Math.cos(t) * (r + lip)];
  };
  for (let i = 0; i < sections; i++)
    for (let j = 0; j + 1 < profile.length; j++) {
      const tint = verdigris[(i * 5 + Math.floor(j / 3) * 3) % verdigris.length];
      cap.quad(tint, point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1));
      for (const side of [-1, 1]) {
        const k = i + side * 0.049;
        cap.quad(
          side > 0 ? 0x728872 : 0x254d4c,
          point(k, j),
          point(i, j, 0.011),
          point(i, j + 1, 0.011),
          point(k, j + 1),
          side > 0,
        );
      }
    }
  cap.addTo(g);
  round(g, 0x345351, 0, 0, 0, 0.616, 0.052, 0.627, sections);
  markSurface(g, 'metal');
  round(g, brass, 0, 0.919, 0, 0.065, 0.098, 0.041, 10);
  round(g, brass, 0, 1.09, 0, 0.016, 0.283, 0.012);
  box(g, brass, 0, 1.127, 0, 0.174, 0.028, 0.021);
}

function bell(parent) {
  const kit = recipe('stone-parish-chapel').getObjectByName('ParishChapel');
  // Reuse the open lantern, bell, yoke and clapper as one working assembly.
  const parts = kit.children.slice(33, 41);
  if (parts.length !== 8 || parts[6].name !== 'SteepleBell') throw Error('Unexpected chapel bell');
  const shell = parts[6].children.find((p) => p.material?.name === 'Steeple bell');
  if (!shell) throw Error('Missing steeple bell casting');
  markSurface(shell, 'metal');
  const casing = group();
  casing.add(...parts);
  fit(parent, casing, 0, 0, 1.055, 1.048, 0.662, 3.037);
}

function tower(g) {
  const fore = group(g, 0, 0, 0.766);
  box(fore, lime, 0, 1.537, 0, 1.117, 3.074, 1.029);
  box(fore, stone, 0, 0.137, 0, 1.224, 0.274, 1.113);
  for (const s of [-1, 1]) {
    const side = group(fore, s * 0.559, 0, 0, (s * Math.PI) / 2);
    box(fore, ochre, s * 0.498, 1.59, 0.519, 0.112, 2.822, 0.074);
    lancet(side, -s * 0.282, 1.77, 0.003, 0.171, 0.615);
    hanging(fore, s * 0.437, 1.413, 0.57, 0.207, 0.853);
  }
  door(fore, 0, 0.275, 0.521, 0.537, 1.055);
  for (const y of [1.469, 2.726, 2.992]) {
    box(fore, y === 2.726 ? ochre : chalk, 0, y, 0, 1.191, 0.067, 1.104);
  }
  lancet(fore, 0, 2.019, 0.519, 0.367, 0.768);
  box(fore, stone, 0, 2.993, 0, 1.162, 0.152, 1.115);
  for (let i = -4; i <= 4; i++) box(fore, light, i * 0.117, 2.836, 0.521, 0.076, 0.168, 0.12);
  for (const s of [-1, 1]) {
    const shoulder = group(fore, 0.56 * s, 0, 0, (s * Math.PI) / 2);
    masonry(shoulder, 0.961, 0.005, 0.281, 0.606, 4, 5);
    for (let i = -3; i <= 3; i++) box(shoulder, light, i * 0.132, 2.836, 0.002, 0.094, 0.164, 0.118);
    box(shoulder, ochre, -s * 0.449, 1.61, 0.022, 0.125, 2.77, 0.081);
    hanging(shoulder, -s * 0.26, 1.314, 0.014, 0.238, 0.565);
  }
  steps(fore, 0, 0.54, 0.84, 0.277, 4, 0.104);
  bell(fore);
  cupola(fore);
}

export function alpineAbbey() {
  const root = group();
  const sill = paving(root, 3.85, 3.612);
  const g = group(root, 0, sill, -0.061);
  const nave = group(g, 0, 0, -0.399);
  box(nave, lime, 0, 1.032, 0, 2.553, 2.064, 2.117);
  box(nave, stone, 0, 0.204, 0, 2.612, 0.408, 2.182);
  box(nave, chalk, 0, 2.017, 0, 2.641, 0.128, 2.201);
  roof(nave, 0, 2.043, 0, 2.964, 2.424, 0.853, ochre);
  for (const s of [-1, 1]) {
    const side = group(nave, s * 1.277, 0, 0, (s * Math.PI) / 2);
    masonry(side, 2.158, 0.032, 0.022, 0.367, 8, 3);
    for (let k = -1; k <= 1; k++) lancet(side, 0.674 * k, 1.289, 0.005, 0.244, 0.918);
    for (let k = 0; k <= 3; k++) {
      const x = 0.675 * (k - 1.5);
      box(side, ochre, x, 1.098, 0.042, 0.14, 1.752, 0.129);
      box(side, stone, x, 0.163, 0.056, 0.188, 0.326, 0.166);
      box(side, chalk, x, 0.386, 0.063, 0.183, 0.206, 0.179);
      box(side, light, x, 1.878, 0.061, 0.182, 0.149, 0.192);
    }
    const end = group(nave, 0, 0, s * 1.059, s > 0 ? 0 : Math.PI);
    masonry(end, 2.605, 0.032, 0.022, 0.367, 11, 3);
    for (const i of [-1, 1]) {
      lancet(end, i * 0.949, 1.227, 0.006, 0.242, 0.914);
      box(end, ochre, i * 1.219, 1.193, 0.028, 0.147, 1.626, 0.083);
    }
    if (s < 0) {
      lancet(end, 0, 1.252, 0.004, 0.379, 1.204);
      for (const j of [-1, 1]) box(end, ochre, j * 0.513, 1.169, 0.039, 0.094, 1.574, 0.121);
    }
  }
  tower(g);
  return root;
}
