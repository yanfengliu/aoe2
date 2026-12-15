import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { packGeometry } from './packing.mjs';

// Work in metres. A horizontal ring runs from +X towards +Z. The same
// winding works for firewood after turning the upright axis towards +X.
const ring = (count, at) => Array.from({ length: count }, (_, i) => at(i * 2 * Math.PI / count, i));

function carve(draw) {
  const positions = [], colors = [], materials = [], ranges = {};
  function face(material, tint, ...corners) {
    const run = (ranges[material] ??= []);
    const start = materials.length;
    const paint = new Color(tint);
    for (let i = 2; i < corners.length; i++) {
      for (const point of [corners[0], corners[i - 1], corners[i]]) {
        positions.push(...point);
        colors.push(paint.r, paint.g, paint.b);
        materials.push(material);
      }
    }
    if (run.at(-1) === start) run[run.length - 1] = materials.length;
    else run.push(start, materials.length);
  }
  function band(material, palette, low, high) {
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length;
      face(material, palette[i % palette.length], low[i], high[i], high[j], low[j]);
    }
  }
  function cap(material, palette, edge, center) {
    for (let i = 0; i < edge.length; i++) {
      face(material, palette[i % palette.length], center, edge[(i + 1) % edge.length], edge[i]);
    }
  }
  draw({ face, band, cap });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(materials.map((_, i) => i));
  // The packer welds corners of the same pigment and surface and bakes
  // skylight into the gaps between sticks, fruit and pieces of ore.
  geometry.userData.surfaces = { materials, ranges };
  try {
    return packGeometry(geometry, tint => [tint, 0]);
  } finally {
    geometry.dispose();
  }
}

function firewood({ band, cap }) {
  const logs = [
    // Height, depth, left and right cuts, angular offset.
    [.083, -.071, -.281, .245, .14],
    [.084, .071, -.236, .278, -.17],
    [.235, .001, -.255, .238, .26],
    [.387, -.071, -.243, .268, -.2],
    [.39, .071, -.273, .241, .08],
  ];
  for (const [y, z, a, b, phase] of logs) {
    const cut = (x, r) => ring(7, (angle, i) => {
      const radius = r * (i === 3 ? .9 : 1);
      return [x, y - radius * Math.cos(angle + phase), z + radius * Math.sin(angle + phase)];
    });
    const left = cut(a, .09), right = cut(b, .088);
    band('bark', [0x6b3925, 0x93492a, 0x532e22, 0x8a5032, 0x713921, 0x452721, 0x77432a], left, right);
    for (const [x, end] of [[a, left], [b, right]]) {
      const heart = cut(x, .054);
      const outer = x === a ? end.toReversed() : end;
      const inner = x === a ? heart.toReversed() : heart;
      band('wood', [0xffdc94, 0xf8c473, 0xffda8f], outer, inner);
      cap('wood', [0xd68a42, 0xc37537, 0xbc6a34, 0x94492b, 0xe19147], inner, [x, y + .008, z - .006]);
    }
  }
  // Two taut hemp ties span the gaps rather than following each log.
  const outline = [
    [-.003, -.07], [-.003, .07], [.017, .134], [.084, .16], [.228, .159], [.391, .16],
    [.456, .124], [.478, .06], [.476, -.072], [.444, -.133], [.388, -.157], [.08, -.16], [.02, -.137],
  ];
  for (const side of [-1, 1]) {
    const turn = (offset, bulge) => outline.map(([y, z]) => [
      side * (.145 + .023 * y) + offset, y + (y - .23) * bulge, z * (1 + bulge),
    ]);
    const crest = turn(0, .054);
    band('cloth', [0xd6994f, 0xf4be6a, 0xc88d40], turn(-.018, 0), crest);
    band('cloth', [0xffe39c, 0xe7bd70, 0xffdc8a], crest, turn(.018, 0));
  }
}

function creel({ face, band, cap }) {
  // Stagger both the bulge and the pitch of the woven willow rows.
  const course = (y, radius, row = 0) => ring(10, (angle, i) => {
    const over = row ? ((i + row) % 2 ? 1 : -1) : 0;
    return [
      .237 * (radius + .021 * over) * Math.cos(angle),
      y + .006 * over,
      .158 * (radius + .021 * over) * Math.sin(angle),
    ];
  });
  const base = course(.009, .74);
  const foot = course(.035, .795);
  cap('wood', [0x65371e], base.toReversed(), [0, .009, 0]);
  band('wood', [0x6c3d25, 0x794129], base, foot);
  let last = foot;
  for (let i = 1; i <= 5; i++) {
    const next = course(.035 + .047 * i, .783 + i * .036, i);
    const palette = i % 2 ? [0xc48a48, 0xa06538, 0xb87d43, 0xa76838] : [0x94532e, 0xd29858, 0x995e31, 0xbc7940];
    band('wood', palette, last, next);
    last = next;
  }
  const lip = course(.283, 1);
  const mouth = course(.312, .975);
  band('wood', [0x61371e], last, lip);
  band('wood', [0xe0a05a, 0xeeb567, 0xcf8944], lip, mouth);
  cap('wood', [0x4f2b1d], mouth, [0, .298, 0]);

  // Run two leather slings from the wearer's side beneath the base.
  // Tuck both ends under the raised binding at the mouth.
  for (const sign of [-1, 1]) {
    const sling = [
      [.073, .286, -.136], [.073, .264, -.15], [.058, .03, -.122], [.056, .005, -.108],
      [.056, .005, .108], [.058, .03, .122], [.07, .213, .145],
      [.071, .241, .15], [.074, .264, .151], [.074, .286, .136],
    ];
    const edge = ([x, y, z], width) => [sign * x + width, y, z];
    for (let i = 1; i < sling.length; i++) {
      const a = sling[i - 1], b = sling[i];
      const clasp = i === 7;
      face(clasp ? 'metal' : 'leather', clasp ? 0xdca65a : 0x502d21,
        edge(a, -.017), edge(a, .017), edge(b, .017), edge(b, -.017));
    }
  }
}

function minerals(mesh, gold) {
  creel(mesh);
  const { band, cap } = mesh;
  const rock = gold ? [0x453b36, 0x5d5654, 0x302d32, 0x463e43] : [0x848b94, 0xb9bdc2, 0x9c9fa9, 0x727782];
  const chip = gold ? [0x79706a, 0x453a39, 0x574e50] : [0xd4d6d2, 0xbcc4c9, 0xe9e7e1];
  const chunks = [
    // X, Z, rise from the mouth, long and short half-axes, bearing.
    [-.111, -.026, .158, .087, .086, .26],
    [.117, -.019, .137, .086, .081, .9],
    [.019, -.029, gold ? .226 : .203, .091, .092, 1.52],
    [-.045, .069, .116, .096, .061, -.58],
  ];
  for (const [x, z, height, width, depth, turn] of chunks) {
    const layer = (radius, rise, tilt) => ring(5, (angle, i) => {
      const bearing = turn + angle;
      const size = radius * (i === 1 ? .79 : 1);
      return [
        x + width * size * Math.cos(bearing),
        .30 + rise * height + tilt * Math.cos(bearing - .4),
        z + depth * size * Math.sin(bearing),
      ];
    });
    const root = layer(.83, -.24, 0);
    const shoulder = layer(1, .41, -.031);
    const seam = layer(.91, .69, -.017);
    const crown = layer(gold ? .58 : .78, .94, .017);
    cap('stone', rock, root.toReversed(), [x, .30 - .24 * height, z]);
    band('stone', rock, root, shoulder);
    if (gold) band('gold', [0xffc11e, 0xffe358, 0xffb012, 0xffdb39], shoulder, seam);
    else band('stone', chip, shoulder, seam);
    band('stone', rock, seam, crown);
    cap('stone', chip, crown, [x, .30 + height, z]);
  }
}

function provisions(mesh) {
  creel(mesh);
  const { band, cap, face } = mesh;
  // Three ears of wheat fan out behind the apples. The stalks start
  // below the mouth, and the split highlights meet at the awn.
  for (const side of [-1, 0, 1]) {
    const height = .553 - .038 * Math.abs(side);
    const stalk = (y, radius) => ring(4, angle => [
      side * (.052 + (y - .295) * .47) + radius * Math.cos(angle), y, -.062 + radius * Math.sin(angle),
    ]);
    const neck = stalk(height - .14, .015);
    const ear = stalk(height - .077, .044);
    band('leaf', [0xaca444, 0x897c2b], stalk(.293, .012), neck);
    band('leaf', [0xd09b39, 0xffd568], neck, ear);
    cap('leaf', [0xf0b63e, 0xffe59b], ear, stalk(height, 0)[0]);
  }
  for (const [x, y, z, r] of [[-.112, .345, .02, .078], [.108, .362, .015, .088], [-.009, .363, .067, .079]]) {
    const apple = (rise, radius) => ring(6, angle => [
      x + r * radius * Math.cos(angle), y + r * rise, z + r * radius * Math.sin(angle),
    ]);
    const belly = apple(.07, 1);
    const crown = apple(.89, .55);
    cap('leaf', [0xa52317, 0xd52d1c], belly.toReversed(), [x, y - r, z]);
    band('leaf', [0xeb3621, 0xcd291c, 0xf14c25], belly, crown);
    cap('leaf', [0xff603a, 0xec4121], crown, [x, y + .61 * r, z]);
    const stem = [x, y + .61 * r, z];
    const ridge = [x + .036, y + r * 1.31, z];
    const tip = [x + .081, y + r * 1.43, z - .033];
    face('leaf', 0x8eb632, stem, [x + .036, y + r * 1.15, z + .03], tip, ridge);
    face('leaf', 0x418038, stem, ridge, tip, [x + .027, y + r * 1.13, z - .04]);
  }
}

export function haulLoads() {
  return {
    woodLoad: carve(firewood),
    goldLoad: carve(mesh => minerals(mesh, true)),
    stoneLoad: carve(mesh => minerals(mesh, false)),
    foodLoad: carve(provisions),
  };
}
