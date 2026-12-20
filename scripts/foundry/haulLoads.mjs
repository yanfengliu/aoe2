import { carve } from './carve.mjs';

// Work in metres. A horizontal ring runs from +X towards +Z. The same
// winding works for firewood after turning the upright axis towards +X.
const ring = (count, at) => Array.from({ length: count }, (_, i) => at(i * 2 * Math.PI / count, i));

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
  // A cloth cover keeps a basket of meat, fish or grain from turning
  // into apples on the walk home, even if its source has run out.
  const wrap = (y, r, fold) => ring(12, (angle, i) => [
    .218 * r * Math.cos(angle), y + (i % 2) * fold, .144 * r * Math.sin(angle),
  ]);
  const hem = wrap(.296, .9, .008);
  const rim = wrap(.347, 1, .002);
  const crown = wrap(.395, .78, .023);
  const neck = wrap(.453, .21, .003);
  const knot = wrap(.474, .226, .003);
  const tips = wrap(.523, .32, .028);
  mesh.band('cloth', [0x902721, 0xba3324], hem, rim);
  mesh.band('cloth', [0xdf4831, 0xc03823, 0xe35631], rim, crown);
  mesh.band('cloth', [0xe1432a, 0xff7550, 0xb5281c], crown, neck);
  mesh.band('cloth', [0xffd38c, 0xe7af59], neck, knot);
  mesh.band('cloth', [0xba371c, 0xe96139], knot, tips);
  mesh.cap('cloth', [0xff8757, 0xf35931], tips, [0, .503, 0]);
}

export function haulLoads() {
  return {
    woodLoad: carve(firewood),
    goldLoad: carve(mesh => minerals(mesh, true)),
    stoneLoad: carve(mesh => minerals(mesh, false)),
    foodLoad: carve(provisions),
  };
}
