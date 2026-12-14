import { MeshStandardMaterial } from 'three';
import { Faces } from './faces.mjs';
import { beam, box, flag, fit, group, oak, round, wood } from './joinery.mjs';
import { freeModel, recipe } from './studio.mjs';
import { clay } from './tiles.mjs';
import { yard } from './paddock.mjs';
import { blocks, lantern, loft, planking, upright, wall } from './craftYards.mjs';
import { hanging } from './tracery.mjs';

const iron = 0x443f39;
const coke = [0x443730, 0x392e29, 0x292320, 0x1c1918];
const brick = [0x795141, 0x894d3f, 0x8c5c4a, 0x995d48, 0x855744];
const { PI, cos, sin } = Math;

function stack(g) {
  // Four faces of the stack laid in running bond. Stop at the lip to
  // leave a recessed, smoke-blackened flue in the centre of the cap.
  const stack = group(g, 0, 1.056, -0.067);
  const pitch = 0.119;
  for (let side = 0; side < 4; side++) {
    const face = group(stack, 0, 0, 0, (side * PI) / 2);
    for (let course = 0; course < 12; course++) {
      const outside = course < 2 ? 0.735 : course < 4 ? 0.621 : course >= 11 ? 0.614 : 0.536;
      const shift = (course % 2) * 0.5;
      const palette = course >= 10 ? coke : course === 9 ? blocks : brick;
      for (let col = 0; col < 2 + shift; col++) {
        const a = Math.max(0, col - shift),
          b = Math.min(2, col + 1 - shift);
        const n = side * 7 + col * 3 + course;
        const w = (outside - 0.126) / 2;
        box(
          face,
          palette[n % palette.length],
          (a + b - 2) * 0.5 * w + 0.063,
          (course + 0.5) * pitch,
          (outside - 0.126) * 0.5,
          w * (b - a) - 0.004,
          pitch - 0.004,
          0.126 + 0.006 * sin(n * 17),
        );
      }
    }
    box(face, blocks[2], 0.058, 1.298, 0.265, 0.532, 0.059, 0.116);
    box(face, coke[(side + 1) % 4], 0.065, 1.445, 0.271, 0.542, 0.064, 0.13);
  }
  box(stack, 0x1c1918, 0, 0.651, 0, 0.39, 1.302, 0.39);
  box(stack, coke[3], 0, 1.329, 0, 0.366, 0.094, 0.366);
}

function mouth(g) {
  const joint = new Faces();
  // Wedge-shaped stone lining, with an exposed soffit over the embers.
  for (let i = 0; i < 11; i++) {
    const point = (r, t, front = true) => {
      const a = ((i + t) * PI) / 11;
      return [cos(a) * r, 0.621 + sin(a) * r, front ? 0.351 : -0.037];
    };
    const r = 0.275,
      R = 0.436 + (i === 5 ? 0.041 : 0);
    const a = point(r, 0.016),
      b = point(r, 0.984),
      c = point(R, 0.984),
      d = point(R, 0.016);
    const innerA = point(r, 0.016, false),
      innerB = point(r, 0.984, false);
    const tone = blocks[(i * 7) % 5];
    joint.quad(tone, a, d, c, b);
    joint.quad(coke[0], a, b, innerB, innerA);
    joint.quad(blocks[1], d, point(R, 0.016, false), point(R, 0.984, false), c);
    joint.quad(blocks[2], d, a, innerA, point(R, 0.016, false));
    joint.quad(tone, c, point(R, 0.984, false), innerB, b);
  }
  joint.addTo(g);
}

function hearth(root) {
  const g = group(root, -0.556, 0, -0.29);
  for (const side of [-1, 1]) {
    const wall = group(g, side * 0.423, 0, 0);
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const w = i < 4 ? 0.303 : 0.221;
        box(
          wall,
          blocks[(i + j * 2) % 5],
          (i < 4 ? 0 : 0.035) * side,
          0.402 + (i + 0.5) * 0.111,
          -0.327 + j * 0.264,
          w,
          0.107,
          0.258,
        );
      }
    }
  }
  box(g, coke[1], 0, 0.692, -0.293, 0.695, 0.649, 0.336);
  box(g, blocks[3], 0, 0.158, 0, 1.15, 0.167, 0.895);
  for (let i = 0; i < 6; i++) box(g, blocks[(i * 3) % 5], (i - 2.5) * 0.179, 0.291, 0, 0.174, 0.112, 0.88);
  box(g, 0x59443b, 0, 0.361, 0, 1.161, 0.059, 0.966);
  box(g, coke[2], 0, 0.406, 0.062, 0.851, 0.041, 0.635);
  box(g, blocks[4], 0, 1.121, -0.048, 1.169, 0.095, 0.858);
  mouth(g);
  for (let i = 0; i < 37; i++) {
    const ring = Math.sqrt((i + 0.5) / 37);
    const x = 0.266 * ring * cos(i * 2.399),
      z = 0.139 + 0.247 * ring * sin(i * 2.399);
    const heat = [0xff9232, 0xd73815, 0xe14c1b, 0xffb344, 0xa8330e];
    const pigment = ring > 0.91 || i % 6 === 0 ? coke[i % 4] : heat[i % 5];
    const r = 0.049 + 0.019 * cos(i * 41);
    round(g, pigment, x, 0.42 + 0.103 * (1 - ring), z, r, 0.068, r * 0.69, 5).rotation.set(
      0.28 * cos(i * 12),
      i,
      0.46 * sin(i * 24),
    );
  }
  stack(g);
}

function frame(g) {
  const z = -0.29;
  loft(group(g, 0, 0, z, PI / 2), 1.758, 2.674, 1.314, 0.611, clay, 0.135);
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      upright(g, s * 1.204, z + 0.728 * end, 1.246, -s, -end);
    }
    wall(g, s * 1.209, z, 1.436, 3, 6, PI / 2);
    // An iron rail over the low stone wall.
    box(g, iron, s * 1.204, 0.692, z, 0.052, 0.059, 1.446);
    for (let j = -3; j <= 3; j++) {
      box(g, wood, s * 1.204, 0.555, z + 0.179 * j, 0.043, 0.249, 0.049);
    }
  }
  wall(g, 0, z - 0.727, 2.383, 3, 9);
  planking(g, 0, z - 0.727, 2.356, 1.219, 0, 0.449);
  for (const side of [-1, 1]) hanging(g, side * 1.201, 1.134, z + 0.798, 0.226, 0.466);
  lantern(g, 0.232, 1.191, z + 0.73);
  flag(g, 0.283, 1.947, z, 0.699);
}
function tools(g) {
  const block = recipe('blacksmith-forge').getObjectByName('AnvilBlock');
  if (block.children.length !== 7) throw Error('Missing anvil fittings');
  const paints = [wood, iron, 0x4d4946, 0x706a61, 0x706a61, oak, 0x333232];
  block.children.forEach((part, i) => {
    part.material = new MeshStandardMaterial({ color: paints[i] });
  });
  fit(g, block, -0.259, 0.721, 0.686, 0.403, 0.619, 0.073, -0.32);
  const bench = recipe('trestle-workbench');
  fit(g, bench, 0.592, -0.557, 0.956, 0.57, 0.676, 0.074);
  for (let i = 0; i < 3; i++) {
    box(g, i % 2 ? 0x706a61 : iron, 0.684, 0.57, -0.58 + i * 0.067, 0.56, 0.049, 0.055);
  }
}
// Reuse the outline from the Polyfork smithy as a hanging trade sign.
async function sign(g) {
  const donor = await freeModel('blacksmith-forge-09fa85');
  const figure = donor.getObjectByName('anvil-mesh');
  if (!figure?.isMesh) throw Error('Missing Polyfork anvil');
  figure.removeFromParent();
  figure.geometry.deleteAttribute('color');
  figure.material = new MeshStandardMaterial({ color: 0x333232 });
  const board = group(g, 0.818, 0.883, 0.516);
  box(board, beam, 0, 0, 0, 0.484, 0.316, 0.056);
  for (let i = -1; i <= 1; i++) box(board, i ? oak : 0xb47a44, 0, 0.088 * i, 0.026, 0.446, 0.085, 0.031);
  fit(board, figure, 0, 0.057, 0.358, 0.046, 0.157, -0.084);
  for (const s of [-1, 1]) {
    box(board, iron, s * 0.175, 0.236, 0, 0.021, 0.191, 0.024);
    box(board, iron, s * 0.175, 0.317, -0.036, 0.034, 0.043, 0.138);
    round(board, iron, s * 0.197, 0.091, 0.04, 0.016, 0.018).rotation.x = PI / 2;
  }
}
function fuel(g) {
  const bunker = group(g, 0.876, 0.073, 0.903, -0.14);
  const shade = [0x513620, 0x7a4b2d, 0x6b432b];
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const y = 0.041 + i * 0.08;
      box(bunker, shade[(i + 1) % 3], 0, y, side * 0.169, 0.639, 0.076, 0.022);
      box(bunker, shade[i], side * 0.295, y, 0, 0.029, 0.076, 0.344);
    }
  }
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) box(bunker, iron, side * 0.286, 0.142, end * 0.173, 0.041, 0.284, 0.041);
  }
  box(bunker, 0x1c1918, 0, 0.196, 0, 0.561, 0.071, 0.313);
  for (let i = 0; i < 32; i++) {
    const x = ((i % 8) - 3.5) * 0.067,
      z = (Math.floor(i / 8) - 1.5) * 0.074;
    const y = 0.246 + 0.026 * cos(i * 7) - 0.059 * Math.hypot(x, z);
    const chip = round(bunker, coke[i % 4], x, y, z, 0.059, 0.087, 0.036, 5);
    chip.rotation.set(cos(i * 41), sin(i * 18), 0.67 * sin(i * 13.4));
  }
}

function quench(g) {
  const bath = group(g, -1.022, 0.073, 0.851, 0.109);
  const shade = [0x875133, 0x81553b, 0x895735, 0x9e633d];
  for (let i = 0; i < 14; i++) {
    const stave = group(bath, 0, 0, 0, (i * PI) / 7);
    box(stave, shade[i % 4], 0, 0.181, 0.232, 0.105, 0.362, 0.028);
  }
  for (const y of [0.074, 0.281]) {
    for (let i = 0; i < 14; i++) {
      const band = group(bath, 0, y, 0, (i * PI) / 7);
      box(band, iron, 0, 0, 0.248, 0.114, 0.04, 0.012);
    }
  }
  round(bath, 0x618a93, 0, 0.277, 0, 0.227, 0.027, 0.227, 14);
}
export async function forge() {
  const g = yard(2.977, 2.669);
  frame(g);
  hearth(g);
  tools(g);
  await sign(g);
  quench(g);
  fuel(g);
  return g;
}
