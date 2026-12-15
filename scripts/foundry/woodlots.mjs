import { Box3, Vector3 } from 'three';
import { carve } from './carve.mjs';

// Keep the original tree axis at the centre of the tile. The log pile is
// off to one side, so centring either stage on its bounds would move it.
const frame = new Box3(new Vector3(-.45, 0, -.45), new Vector3(.45, .352, .45));
const chestnut = [0x73452a, 0x4e3021, 0x965835, 0x66391e, 0x9b6642, 0x65422b];
const silver = [0xd0c7ad, 0xafa997, 0xe3dbc5, 0x988f80, 0xf4ead3, 0xbfb7a2];
const sap = [0xffdf9d, 0xf5bf79, 0xf9d493, 0xfbc885];

function stump({ band, cap }, birch) {
  // The long buttresses fade into the shaft at different heights.
  // Leave a narrow flat on the near side for the first log.
  const foot = [.304, .164, .162, .143, .157, .19, .278, .167, .269, .174, .316, .162];
  const flare = [.188, .155, .134, .141, .148, .137, .191, .128, .171, .157, .195, .143];
  const bole = [.141, .133, .13, .127, .124, .135, .137, .14, .13, .127, .138, .129];
  const cut = [.197, .209, .232, .258, .23, .271, .281, .246, .253, .265, .224, .21];
  const torn = [.266, .261, .28, .296, .283, .312, .316, .304, .352, .299, .286, .268];
  const radius = [.103, .112, .106, .124, .113, .125, .12, .115, .123, .12, .104, .098];
  const section = (fn, twist = 0) => foot.map((_, i) => {
    const [r, y] = fn(i);
    const angle = i * Math.PI / 6 + twist;
    const scale = birch ? .919 : 1;
    return [scale * r * Math.cos(angle), y, scale * r * Math.sin(angle)];
  });
  const base = section(i => [foot[i], 0], -.055);
  const knees = section(i => [flare[i], .052 + .037 * Math.sin(i * 4.21) ** 2], .036);
  const low = section(i => [bole[i], .124 + .036 * Math.sin(i * 2.32) ** 2]);
  const high = section(i => [bole[i] * .976, low[i][1] + .007 + .018 * Math.sin(i * 3.72) ** 2]);
  const collar = section(i => [bole[i] * .954, cut[i]], -.067);
  const edge = section(i => [radius[i], torn[i]], .041);
  const bark = birch ? silver : chestnut;
  const scars = birch
    ? [0x493e34, 0xbdb49c, 0xe3dbc5, 0x574f45, 0x776450, 0xc4baa7, 0x3e3732, 0xe5dbc4]
    : bark;
  cap('bark', [0x493326], base.toReversed(), [0, 0, 0]);
  band('bark', birch ? [0x807666, 0x9f9380, 0x534942] : [0x553628, 0x75412a, 0x45291a], base, knees);
  band('bark', bark, knees, low);
  band('bark', scars, low, high);
  band('bark', bark, high, collar);
  // Broad fresh axe strokes below the break, with an uneven hinge of
  // torn fibres at the back. The annual rings follow the sloping cut.
  band('wood', [0xd68640, 0xffce82, 0xb96b31, 0xe9ac5e, 0xf9cc80, 0xbd7638], collar, edge);
  const grain = (scale, dy) => edge.map(([x, y, z]) => [
    x * scale + .009 * (1 - scale),
    .293 + (y - .293) * scale ** 2 + dy,
    z * scale - .007 * (1 - scale),
  ]);
  const spring = grain(.78, .001);
  const late = grain(.64, -.003);
  const heart = grain(.34, .002);
  band('wood', sap, edge, spring);
  band('wood', [0xc47533, 0xd68a44], spring, late);
  band('wood', [0xf2b965, 0xffce80, 0xe9a859], late, heart);
  cap('wood', [0xb76a33, 0xcc7835, 0xd7823b], heart, [.009, .29, -.007]);
}

// A hexagonal section gives each lower log a flat seat. The upper one's
// two underside facets land on the inside shoulders of the lower pair.
function log({ band, cap }, birch, z, left, right, top = false) {
  const r = .06;
  const y = r * Math.cos(Math.PI / 6) * (top ? 3 : 1);
  const end = (x, radius) => Array.from({ length: 6 }, (_, i) => {
    const angle = (i + .5) * Math.PI / 3;
    const h = -radius * Math.cos(angle);
    return [x + h * (x < 0 ? .17 : -.09), Math.max(0, y + h), z + radius * Math.sin(angle)];
  });
  const a = end(left, r), b = end(right, r);
  band('bark', birch ? silver : chestnut, a, b);
  for (const [x, rim] of [[left, a], [right, b]]) {
    const inner = end(x, r * .62);
    const cut = x === left ? inner.toReversed() : inner;
    band('wood', sap, x === left ? rim.toReversed() : rim, cut);
    cap('wood', [0xd58844, 0xb46c30, 0xe19b50], cut, [x, y, z + .004]);
  }
}

function chips({ face }) {
  // A split splinter has one bark edge and a long pale bevel. Stagger
  // the tips so the scattered fragments don't form a ring round the tree.
  for (const [x, z, angle, length] of [
    [.293, -.162, -.15, .107], [.358, -.092, -.73, .078], [.222, -.269, 1.24, .093],
    [-.271, .125, .79, .068], [-.296, -.105, -.44, .082], [-.017, -.323, 1.12, .11],
  ]) {
    const edge = (u, v, w) => [
      x + length * (u * Math.cos(angle) - w * Math.sin(angle)),
      v * length,
      z + length * (u * Math.sin(angle) + w * Math.cos(angle)),
    ];
    const a = edge(-.22, 0, -.46), b = edge(.23, 0, -.49);
    const c = edge(.13, 0, .42), d = edge(-.09, 0, .51);
    const e = edge(-.2, .17, -.34), f = edge(.17, .24, -.31);
    face('wood', 0x7e4124, a, b, c, d);
    face('bark', 0x6b4028, a, e, f, b);
    face('wood', 0xffcf80, d, c, f, e);
    face('wood', 0xeea34b, a, d, e);
    face('wood', 0xd78546, b, f, c);
  }
}

function lot(birch, last) {
  return carve(mesh => {
    stump(mesh, birch);
    chips(mesh);
    log(mesh, birch, .213, -.25, .244);
    if (!last) {
      log(mesh, birch, .333, -.191, .196);
      log(mesh, birch, .273, -.211, .181, true);
    }
  }, { hull: true, frame });
}

export function woodlots() {
  return {
    cutTrunk: lot(false, false),
    cutBirch: lot(true, false),
    lastTrunk: lot(false, true),
    lastBirch: lot(true, true),
  };
}
