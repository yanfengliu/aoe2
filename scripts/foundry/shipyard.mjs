// Fair the hull around the 3d-maker sloop's rudder and bowsprit.
// Stations are [longitudinal position, half-width, deck rise]. Every
// plank and fitting follows the same curves on both sides of the boat.
import { Faces } from './faces.mjs';
import { beam, box, group, oak, round, slate, team, timber, wood } from './joinery.mjs';

const stations = [
  [-1.424, .34, .169], [-1.302, .444, .131], [-1.076, .526, .09],
  [-.799, .579, .046], [-.476, .603, .014], [-.142, .614, 0],
  [.191, .607, .002], [.472, .586, .024], [.753, .532, .055],
  [.995, .444, .099], [1.206, .329, .149], [1.372, .189, .211], [1.523, .035, .295],
];

const pitch = 0x332222;
const brass = 0xdaab57;
const gunwale = 0x603922;
const strakes = [0x592e1c, 0x743f27, 0x804932, 0x683620, 0x905634, 0x7a442a];

// Pull in the stem below the waterline. The widest point is on the
// lower deck, just above the water. A slight inward turn finishes the side.
function point(i, side, y, flare, offset = 0) {
  const [z, width, rise] = stations[i];
  const heel = Math.max(0, .713 - y);
  const aft = Math.max(0, -z - .74);
  const forward = Math.max(0, z - .665);
  const end = aft * aft * .56 - forward * forward * .78;
  return [side * (width * flare + offset), y + rise * Math.max(.08, 1 - 1.89 * heel), z + end * heel];
}

function planks(faces, band) {
  const levels = [
    [.147, .2, pitch], [.224, .649, strakes[0]], [.339, .88, strakes[1]],
    [.418, .948, strakes[2]], [.497, .991, strakes[3]], [.569, 1, strakes[4]],
    [.586, 1, pitch, .017], [.64, 1, pitch, .017], [.646, 1, brass, .009],
    [.657, 1, brass, .009], [.718, .981, strakes[2]], [.772, .953, wood],
    [.78, .965, pitch, .014], [.842, .963, band, .014], [.868, .963, gunwale, .02],
    [.889, .961, brass, .02], [.889, .892, oak, -.006], [.771, .892, gunwale, -.006],
  ];
  for (let j = 1; j < levels.length; j++) {
    const edge = (i, side, [y, flare, , offset]) => point(i, side, y, flare, offset);
    const lower = (i, side) => edge(i, side, levels[j - 1]);
    const upper = (i, side) => edge(i, side, levels[j]);
    const tint = levels[j][2];
    for (const side of [-1, 1]) {
      for (let i = 1; i < stations.length; i++) {
        faces.quad(tint, lower(i - 1, side), upper(i - 1, side), upper(i, side), lower(i, side), side < 0);
      }
      const i = side < 0 ? 0 : stations.length - 1;
      faces.quad(tint, lower(i, -1), upper(i, -1), upper(i, 1), lower(i, 1), side > 0);
    }
  }
  // Close the bottom for low-angle inspection.
  for (let i = 1; i < stations.length; i++) {
    const sole = (n, side) => point(n, side, .147, .2);
    faces.quad(pitch, sole(i - 1, 1), sole(i, 1), sole(i, -1), sole(i - 1, -1));
  }
}

const oakBoards = [0xad7951, 0xa17049, 0xa87550, 0xb48258, 0xa87348, 0xbb885b, 0xab7647, 0xb07b4b];
function floor(faces, start, end, lift) {
  const level = (i, x) => point(i, x, .772 + lift, .922);
  for (let i = start; i < end; i++) {
    for (let j = 0; j < 8; j++) {
      const l = j / 4 - 1, r = l + .25;
      faces.quad(oakBoards[j], level(i, l), level(i + 1, l), level(i + 1, r), level(i, r));
    }
  }
}

function bulwark(ship, faces, start, end, lift, cabin) {
  floor(faces, start, end, lift);
  const deck = .772 + lift;
  for (const side of [-1, 1]) {
    for (let i = start; i <= end; i++) {
      const rail = (k, h) => point(k, side, deck + h, .911);
      timber(ship, gunwale, rail(i, -.035), rail(i, .163), .033);
      if (i === end) continue;
      const plank = (k, y) => point(k, side, y, .948);
      faces.quad(wood, plank(i, .855), plank(i, deck), plank(i + 1, deck), plank(i + 1, .855), side < 0);
      timber(ship, beam, rail(i, -.016), rail(i + 1, -.016), .079);
      timber(ship, brass, rail(i, .145), rail(i + 1, .145), .038);
    }
  }
  for (const i of [start, end]) {
    const wall = (side, y) => point(i, side, y, .94);
    faces.quad(beam, wall(-1, .756), wall(-1, deck), wall(1, deck), wall(1, .756), i === end);
    timber(ship, gunwale, wall(-1, deck), wall(1, deck), .057);
    if (i === 0) timber(ship, brass, wall(-1, deck + .145), wall(1, deck + .145), .037);
  }
  if (!cabin) return;
  // A recessed row of small leaded lights follows the raised quarterdeck.
  for (let i = 1; i < end; i++) {
    for (const side of [-1, 1]) {
      const p = point(i, side, deck - .165, .955);
      const sill = group(ship, ...p, side * (i === 1 ? .42 : i === 2 ? .245 : .126));
      box(sill, gunwale, 0, 0, 0, .047, .183, .176);
      box(sill, 0x324045, side * .029, 0, 0, .027, .126, .135);
      box(sill, brass, side * .045, 0, 0, .019, .127, .012);
      box(sill, brass, side * .045, 0, 0, .019, .012, .139);
    }
  }
}

function fittings(ship, faces, high) {
  // Uprights landing on the sheer and little blackened iron plates.
  for (const side of [-1, 1]) {
    for (let k = 2; k < 11; k++) {
      const low = point(k, side, .432, .959);
      const foot = point(k, side, .639, 1.014);
      const rail = point(k, side, .867, .96);
      timber(ship, gunwale, low, foot, .034);
      timber(ship, beam, foot, rail, .029);
    }
    for (const i of [2, 9]) {
      const [x, y, z] = point(i, side, .854, .85);
      round(ship, beam, x, y, z, .04, .206, .031, 6);
      round(ship, 0xa48751, x, y + .097, z, .043, .022, .043, 6);
    }
    if (high) for (let k = 0; k < 3; k++) {
      const post = group(ship, side * .593, .697, -.272 + .345 * k, side * (.08 - k * .092));
      box(post, gunwale, 0, 0, 0, .079, .191, .214);
      box(post, 0x211b1a, side * .039, 0, 0, .04, .129, .169);
      box(post, 0x985130, side * .091, .095, 0, .144, .023, .186).rotation.z = side * .32;
    }
  }
  const last = stations.length - 1;
  for (const side of [-1, 1]) {
    const outer = y => point(last, side, y, 1, .003);
    const inner = y => point(last, side, y, 1, .018);
    const bends = [.18, .466, .707, .861, 1.015];
    for (let j = 1; j < bends.length; j++) {
      const lo = bends[j - 1], hi = bends[j];
      const a = outer(lo), b = outer(hi), c = inner(hi), d = inner(lo);
      c[2] += .082;
      d[2] += .082;
      faces.quad(oak, a, b, c, d, side < 0);
      if (side === 1) faces.quad(brass, d, c, [-c[0], c[1], c[2]], [-d[0], d[1], d[2]]);
    }
  }
}

// Keep the studio's bowsprit, stern gear and the galleon's three masts.
// Use the same waterline and deck stations for all eight variants.
export function fairHull(ship, role) {
  const body = ship.getObjectByName('PirateSloop');
  if (body?.children.length !== 20 || body.children[7].name !== 'MainYard' ||
      body.children[10].name !== 'SternRudder') throw Error('Unexpected studio sloop fittings');
  const rudder = body.getObjectByName('SternRudder');
  rudder.scale.x *= .88;
  rudder.traverse(part => {
    if (part.isMesh) {
      part.material = part.material.clone();
      part.material.color.setHex(0x754127);
    }
  });
  for (const y of [.423, .569]) box(ship, beam, 0, y, -1.461, .089, .029, .291);
  const high = role === 'galleon' || role === 'seaFort';
  const keep = role === 'galleon' ? [3, 4, 5, 6, 10] : [3, 10];
  body.remove(...body.children.filter((_, i) => !keep.includes(i)));
  const hull = new Faces();
  const color = role === 'fire' ? 0xaf472e : role === 'turtle' ? 0x256760 : high ? slate : team;
  planks(hull, color);
  floor(hull, 0, stations.length - 1, 0);
  if (high) {
    bulwark(ship, hull, 0, 4, role === 'seaFort' ? .485 : .39, true);
    bulwark(ship, hull, 9, 12, .195, false);
  } else if (role === 'merchant') bulwark(ship, hull, 0, 2, .193, false);
  fittings(ship, hull, high);
  hull.addTo(ship);
  return ship;
}

// Overlapping courses sit on a curved shell. Contract each frame near
// the stern and bow, where the raised sheer meets the eaves.
export function shellRoof(ship) {
  const shell = new Faces();
  const tints = [0x385c54, 0x35635c, 0x3e6f69, 0x3a6156];
  const spans = [.416, .494, .581, .616, .638, .653, .649, .636, .621, .594, .549, .465, .346];
  const section = (i, j, seam = 0) => {
    const arc = j * Math.PI / 14;
    const span = spans[i] + seam;
    const length = (i - 6) / 6;
    const ridge = 1.062 + length * length * .123;
    return [Math.sin(arc) * span, ridge + Math.cos(arc) * (.863 * span + .035), (i - 6) * .198 - .04];
  };
  for (let i = 0; i < spans.length; i++) {
    for (let j = -7; j < 7; j++) {
      const a = section(i, j), b = section(i, j + 1);
      if (i === 0 || i === 12) {
        const sill = p => [p[0], .923, p[2]];
        shell.quad(j % 2 ? wood : gunwale, a, sill(a), sill(b), b, !i);
      }
      if (i % 3 === 0) {
        timber(ship, i === 6 ? brass : beam, section(i, j, .013), section(i, j + 1, .013), .042);
      }
      if (!i) continue;
      const c = section(i - 1, j), d = section(i - 1, j + 1);
      const edge = Math.abs(j + .5);
      const tile = edge > 5 ? (edge > 6 ? beam : team) : tints[(13 * i + j) % 4];
      shell.quad(tile, c, a, b, d);
    }
    if (!i) continue;
    for (const side of [-1, 1]) {
      const p = section(i, 7 * side);
      const q = section(i - 1, 7 * side);
      shell.quad(0x2b251f, [q[0], .891, q[2]], q, p, [p[0], .891, p[2]], side < 0);
      timber(ship, brass, p, q, .027);
      if (i % 2 === 0) {
        const x = .5 * (p[0] + q[0]);
        const strut = group(ship, x, .993, p[2] - .106, Math.atan2(p[0] - q[0], .198));
        box(strut, wood, 0, 0, 0, .073, .242, .119);
        box(strut, 0xa77a43, side * .045, 0, 0, .025, .087, .085).rotation.x = .785;
      }
    }
    timber(ship, brass, section(i - 1, 0, .012), section(i, 0, .012), .058);
  }
  for (const i of [0, 12]) {
    const [x, y, z] = section(i, 0, .031);
    round(ship, brass, x, y, z, .065, .109, .017);
    box(ship, beam, 0, 1.162, z, .629, .057, .046);
    box(ship, 0x38291e, 0, 1.312, z, .331, .171, .045);
    for (let j = -2; j <= 2; j++) box(ship, oak, j * .071, 1.312, z, .021, .184, .059);
  }
  shell.addTo(ship);
}
