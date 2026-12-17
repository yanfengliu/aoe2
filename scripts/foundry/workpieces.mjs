import { carve } from './carve.mjs';

// A worker beyond the main face squares up a section of felled timber
// or breaks down a piece of the vein. The high spot stays directly under
// the blade even as the sides lose bark or break away on a fault.
const ring = (radii, heights, twist = 0) => radii.map((r, i) => {
  const a = i * 2 * Math.PI / radii.length + twist;
  return [r * Math.cos(a), heights[i % heights.length], r * Math.sin(a)];
});

function billet({ cap, band }) {
  const bark = [0x785138, 0x502d1d, 0x794020, 0x4b2c20, 0x9d673a, 0x6b4026, 0xa56336, 0x5f3521];
  const base = ring([.48, .53, .45, .49, .43, .5, .52, .43, .49, .47], [0]);
  const knee = ring([.44, .47, .43, .4, .42, .47, .45, .44, .49, .4], [.18, .23, .16, .29], .061);
  const shoulder = ring([.42, .43, .44, .41, .43, .45, .43, .41, .44, .43], [.79, .83, .91, .82, .74], -.047);
  const rim = ring([.39, .42, .37, .32, .41, .37, .42, .34, .39, .4], [1, .97, 1, .89, .98]);
  const cut = (s, y) => rim.map(([x, h, z]) => [x * s, y + s * (h - .98) * .3, z * s]);
  const late = cut(.76, .99), heart = cut(.57, .98), scar = cut(.23, .99);
  cap('bark', [0x452b1d], base.toReversed(), [0, 0, 0]);
  band('bark', [0x513423, 0x6f3f21, 0x432712], base, knee);
  band('bark', bark, knee, shoulder);
  band('wood', [0x8e4f25, 0xffc87c, 0x924c25, 0xf5af61, 0xbc783c], shoulder, rim);
  band('wood', [0xffda8f, 0xffc87e, 0xffdb98], rim, late);
  band('wood', [0xbf6d31, 0xe09b5a], late, heart);
  band('wood', [0xffcd79, 0xec9e55, 0xe8ac5c], heart, scar);
  cap('wood', [0x9d5924, 0xcc793d], scar, [0, .97, 0]);
}

function fragment({ cap, band, face }, gold) {
  const weathered = gold ? [0x684c32, 0x93785a, 0x584840, 0x8e6742] : [0x777070, 0x8a8380, 0x625f60, 0x918776];
  const split = gold ? [0xaf8a52, 0x99774e, 0xcfaa6a] : [0xbaaea1, 0xd5c8b1, 0xaf9f8e];
  const foot = ring([.53, .41, .45, .49, .38, .52, .47, .51], [0]);
  const belt = ring([.49, .55, .46, .54, .48, .42, .49, .46], [.52, .64, .38, .7, .49, .71, .6, .72], .09);
  const crown = ring([.4, .28, .41, .39, .33, .42, .31, .33], [.86, .95, .87, .97, .8, .96, .88, .96], -.07);
  cap('stone', weathered, foot.toReversed(), [0, 0, 0]);
  band('stone', weathered, foot, belt);
  band('stone', [split[0], weathered[2], split[1], weathered[1]], belt, crown);
  cap('stone', split, crown, [0, 1, 0]);
  const ore = gold ? 'gold' : 'stone';
  const vein = gold ? [0xffdc62, 0xd79c2a, 0xffed90] : [0xf4ede2, 0xddd5c6, 0xfff6e9];
  // A vein follows the joint up two opposite sides. Lie on the faces
  // themselves to avoid a second surface flickering at grazing angles.
  for (const i of [1, 5]) {
    const j = i + 1;
    const a = crown[i], b = crown[j], c = belt[i];
    const along = (l, r, t) => l.map((v, k) => (v + t * (r[k] - v)) * 1.009);
    const left = along(a, b, .17), right = along(a, b, .52);
    face(ore, vein[1], along(c, b, .33), left, right);
    face(ore, vein[0], left, along([0, 1, 0], a, .07), right);
  }
}

export function workpieces() {
  return {
    splitBillet: carve(billet),
    goldFragment: carve(draw => fragment(draw, true)),
    stoneFragment: carve(draw => fragment(draw, false)),
  };
}
