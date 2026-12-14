import { Faces } from './faces.mjs';
import { beam, box, cream, oak, round, team, timber, wood } from './joinery.mjs';

// Clinker sides rise toward the ends. Keep the thwarts, rudder, cabin,
// oar positions and mast sockets in the original studio coordinates.
const galley = [
  [-1.367, .062, .168], [-1.344, .134, .129], [-1.305, .209, .097],
  [-1.258, .296, .067], [-1.203, .356, .048], [-1.122, .404, .028],
  [-1.044, .443, .014], [-.815, .504, .002], [-.56, .535, 0],
  [-.316, .55, 0], [0, .558, 0], [.316, .55, 0], [.56, .535, 0],
  [.815, .504, .002], [1.044, .443, .014], [1.122, .404, .028],
  [1.203, .356, .048], [1.258, .296, .067], [1.305, .209, .097],
  [1.344, .134, .129], [1.367, .062, .168],
];
const skiff = [
  [-1.116, .326, .074], [-1.047, .421, .053], [-.816, .492, .015],
  [-.532, .519, 0], [-.172, .542, 0], [.106, .55, 0], [.462, .526, .016],
  [.749, .461, .044], [.987, .351, .082], [1.168, .234, .128],
  [1.278, .134, .153], [1.351, .024, .195],
];

const sheer = 0x4d3023;
const band = 0xbf8e4b;
const boards = [0x96613c, 0xb67e4d, 0xaa7048, 0xc38c59];
const hemp = 0xad885e;

function sides(ship, stations, keel, water, top, colors) {
  const faces = new Faces();
  const h = top - water;
  const levels = [
    [keel, .142, beam], [(keel + water) * .5, .74, 0x583521], [water, .958, 0x6c4129],
    [water + h * .193, 1, colors[0]], [water + h * .218, .986, sheer],
    [water + h * .407, 1, colors[1]], [water + h * .442, .986, sheer],
    [water + h * .616, .99, colors[2]], [water + h * .651, 1, band],
    [water + h * .837, .972, colors[3]], [water + h * .913, .991, sheer],
    [top, .987, oak], [top, .889, band], [top - .066, .875, wood],
  ];
  const p = (i, j, side) => {
    const [z, width, rise] = stations[i];
    const [height, flare] = levels[j];
    const curve = Math.max(0, (height - water) / h);
    return [side * flare * width, height + curve * rise, z];
  };
  for (let j = 1; j < levels.length; j++) {
    for (const side of [-1, 1]) {
      for (let i = 1; i < stations.length; i++) {
        faces.quad(levels[j][2], p(i - 1, j - 1, side), p(i - 1, j, side),
          p(i, j, side), p(i, j - 1, side), side < 0);
      }
      const i = side < 0 ? 0 : stations.length - 1;
      faces.quad(levels[j][2], p(i, j - 1, -1), p(i, j, -1), p(i, j, 1), p(i, j - 1, 1), side > 0);
    }
  }
  const deck = levels.length - 1;
  for (let i = 1; i < stations.length; i++) {
    for (let j = -4; j < 4; j++) {
      const left = j / 4, right = left + .25;
      faces.quad(boards[(j + 4) % 4], p(i - 1, deck, left), p(i, deck, left),
        p(i, deck, right), p(i - 1, deck, right));
    }
    faces.quad(beam, p(i, 0, -1), p(i - 1, 0, -1), p(i - 1, 0, 1), p(i, 0, 1));
  }
  faces.addTo(ship);
}

export function galleyPlanks(hull) {
  const shell = hull.children[0];
  if (shell?.material?.name !== 'Primary paint') throw Error('Unexpected studio longship hull');
  hull.remove(shell);
  sides(hull, galley, .11, .247, .512, [0x8c4c2b, 0x753823, team, 0x8c512d]);
  for (const side of [-1, 1]) {
    timber(hull, hemp, [side * .514, .522, -.837], [0, 2.311, .04], .019);
    timber(hull, beam, [0, .635, side * 1.31], [0, 2.37, .04], .019);
    for (const z of [-.64, -.22, .2, .62]) {
      // Fasten the carved studio shields with a thin dark binding.
      round(hull, 0x472c1c, side * .544, .52, z, .155, .018, .155, 12).rotation.z = Math.PI / 2;
    }
  }
}

// Use local boom coordinates for both the bowed foot and the leech.
// The short cross seams meet at the same points on each side of the sail.
function sail(parent, y, z, height, reach, dyes) {
  const cloth = new Faces();
  const at = (i, j) => {
    const u = i / 6;
    const t = j / 9;
    const billow = Math.sin(Math.PI * u) * (1 - t) * (.077 + .121 * Math.sin(t * Math.PI));
    return [billow, y + height * t + .041 * (1 - t) * u * u, z + reach * u * (1 - t * .986)];
  };
  for (let j = 0; j < 9; j++) {
    for (let i = 0; i < 6; i++) {
      const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const tint = dyes[i === 0 || i === 5 ? 0 : j % 2 ? 1 : 2];
      cloth.quad(tint, ...p);
      cloth.quad(tint, ...p, true);
    }
    timber(parent, hemp, at(6, j), at(6, j + 1), .014);
  }
  cloth.addTo(parent);
}

export function fishingDeck(hull) {
  const boom = hull.getObjectByName('MainBoom');
  const parts = hull.children;
  const jib = parts[10];
  if (parts[2].material?.name !== 'Trim paint' || jib.geometry.type !== 'ExtrudeGeometry'
    || boom.children[1].geometry.type !== 'ExtrudeGeometry') throw Error('Unexpected coastal sailboat');
  hull.remove(...parts.slice(0, 3), jib);
  boom.remove(boom.children[1]);
  sides(hull, skiff, .35, .482, .851, [0x79442a, 0x935231, team, 0xe4c487]);
  sail(hull, .971, .219, 2.281, 1.119, [0xc6a471, 0xf3dfbc, 0xe4ceab]);
  sail(boom, .039, -.011, 2.157, -1.045, [0xc89348, team, team]);
  for (const side of [-1, 1]) {
    timber(hull, hemp, [side * .424, .869, -.612], [0, 2.87, .16], .012);
    box(hull, wood, side * .309, 1.009, .215, .065, .058, .785);
    for (const z of [.04, .33]) {
      round(hull, beam, side * .321, .919, z, .081, .019, .081, 9).rotation.z = Math.PI / 2;
    }
  }
}

// Fit a dry inner floor to the two open Polyfork hulls. This covers
// the submerged bottom between the rowing benches and below the ramp.
function dryBoards(ship, frames, height) {
  const floor = new Faces();
  for (let i = 1; i < frames.length; i++) {
    const p = (k, x) => [frames[k][1] * x, height, frames[k][0]];
    for (let j = -3; j < 3; j++) {
      floor.quad(boards[(j + 3) % 4], p(i - 1, j / 3), p(i, j / 3),
        p(i, (j + 1) / 3), p(i - 1, (j + 1) / 3));
    }
  }
  floor.addTo(ship);
}

export function dragonDeck(ship) {
  dryBoards(ship, [
    [-1.836, .244], [-1.58, .314], [-1, .362], [-.4, .379],
    [.37, .374], [1, .34], [1.348, .344], [1.65, .222],
  ], .293);
  for (let i = 0; i < 8; i++) {
    const z = i * .364 - 1.52;
    const width = .792 - .065 * z * z;
    box(ship, i % 2 ? wood : oak, 0, .38, z, width, .061, .119);
  }
  for (const side of [-1, 1]) {
    timber(ship, beam, [0, 2.539, -.365], [side * .334, .414, -1.172], .021);
    timber(ship, cream, [side * .811, 1.253, -.289], [side * .344, .365, .64], .018);
    timber(ship, hemp, [0, 2.48, -.367], [side * .391, .38, .179], .018);
  }
}

export function ferryFloor(ship) {
  const frames = [
    [-1.87, .097], [-1.65, .235], [-1.51, .3], [-1.21, .398], [-.86, .471],
    [-.5, .51], [0, .533], [.5, .513], [.86, .471], [1.16, .409], [1.45, .317],
    [1.605, .251], [1.803, .145],
  ];
  dryBoards(ship, frames, .334);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(ship, beam, side * .361, .478, end * .883, .066, .349, .066);
      timber(ship, wood, [side * .353, .33, end * .375], [side * .353, .604, end * .931], .06);
      timber(ship, hemp, [side * .435, 1.123, end * .884], [0, .492, end * 1.824], .025);
    }
    box(ship, beam, side * .307, .606, 0, .082, .117, 2.032);
    for (let i = 0; i < 5; i++) box(ship, wood, side * .443, .907, .284 * (i - 2), .041, .424, .04);
    box(ship, oak, side * .443, .844, 0, .046, .057, 1.811);
    box(ship, cream, side * .443, 1.204, 0, .074, .034, 1.837);
  }
}
