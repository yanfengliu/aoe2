import { Box3 } from 'three';
import { Faces } from './faces.mjs';
import { beam, cream, group, oak, round, team, timber, trim, wood } from './joinery.mjs';

const twine = 0x987852;
const spar = 0x70442c;
const linen = 0xe3ce9e;
const white = 0xf4e3bb;
const seam = 0xc5aa78;
const blue = 0x457287;

// The game centres a packed prop on its footprint. Turning a yard
// changes the outermost points of its end caps. Place the finished
// canvas assembly about the keel so that does not offset the wake.
function centreSpar(rig) {
  const bounds = new Box3().setFromObject(rig, true);
  rig.position.x -= (bounds.min.x + bounds.max.x) * .5;
}

// Stretch both sides of one cut of cloth from a common grid. Keep the
// leeches taut and put the belly below the middle of each canvas panel.
export function square(parent, z, top, width, height, colors, yaw = 0, reef = 0) {
  const rig = group(parent, 0, top, z, yaw);
  const faces = new Faces();
  const cols = colors.length, rows = 7;
  function at(i, j) {
    const t = i / cols - .5, loose = 1 - j / rows;
    const eased = Math.sin(Math.PI * loose);
    const weight = 1 - 2.7 * t * t;
    const curve = .188 * height * eased * (1.17 + .33 * loose) * (.42 + .58 * weight);
    const tuck = .17 * loose * Math.abs(t) + .024 * loose * Math.cos(Math.PI * i);
    return [
      width * t * (1 - .092 * loose + .046 * eased),
      -height * loose + tuck + t * reef,
      .086 + curve + .032 * loose * Math.sin(6.17 * t) + .013 * eased * (i % 2),
    ];
  }
  for (let c = 0; c < cols; c++) {
    for (let j = 0; j < rows; j++) {
      const panel = [at(c, j), at(c + 1, j), at(c + 1, j + 1), at(c, j + 1)];
      faces.quad(colors[c], ...panel);
      faces.quad(colors[c], ...panel, true);
    }
    const [x, , w] = at(c + .5, rows);
    timber(rig, twine, [x, reef * ((c + .5) / cols - .5) + .042, w], [x, reef * ((c + .5) / cols - .5) - .041, w], .016);
  }
  faces.addTo(rig);
  const tip = side => [side * (width / 2 + .097), side * reef * .5 + .025, .065];
  timber(rig, spar, tip(-1), tip(1), .048);
  for (const side of [-1, 1]) {
    const [x, y, w] = tip(side);
    round(rig, oak, x, y, w, .036, .085, .026, 7).rotation.z = Math.PI / 2;
    timber(rig, twine, [0, .086, 0], [x * .91, y + .015, w], .014);
    const i = side < 0 ? 0 : cols;
    for (let j = 0; j < rows; j++) {
      timber(rig, seam, at(i, j), at(i, j + 1), .014);
    }
    const clew = at(i, 0);
    // Lead the corners back to the mast so the lines finish on wood.
    timber(rig, twine, clew, [0, -height - .29, 0], .013);
  }
  centreSpar(rig);
}

function shrouds(ship, z, base, top, span, lower) {
  const head = [0, top - .15, z];
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const foot = [side * span, base, z + end * lower];
      timber(ship, beam, foot, head, .019);
      round(ship, twine, ...foot, .036, .084, .034, 6);
    }
    const ratline = (u, s) => [s * side * span, head[1] + s * (base - head[1]), z + u * s * lower];
    for (let j = 0; j < 8; j++) {
      const t = .29 + j * .089;
      timber(ship, twine, ratline(-1, t), ratline(1, t), .011);
    }
  }
}

export function rigGalleon(ship) {
  square(ship, -.04, 2.262, 1.768, .994, [team, linen, white, linen, cream, white, linen, team], -.164);
  square(ship, -.04, 2.813, 1.165, .479, [seam, white, trim, white, seam], -.164);
  square(ship, .76, 2.21, 1.119, .872, [linen, cream, white, cream, linen], -.347, -.076);
  square(ship, -.94, 2.097, 1.016, .727, [blue, trim, team, trim, blue], .171, .124);
  shrouds(ship, -.04, .897, 2.565, .536, .213);
  shrouds(ship, -.94, 1.361, 2.293, .441, .158);
  timber(ship, beam, [0, 2.886, -.04], [0, 2.324, .76], .023);
  timber(ship, beam, [0, 2.324, .76], [0, 1.194, 2.046], .018);
  timber(ship, twine, [0, 2.861, -.04], [0, 2.284, -.94], .018);
  round(ship, wood, 0, 2.36, -.04, .079, .097, .155, 10);
  round(ship, oak, 0, 2.427, -.04, .159, .052, .162, 10);
}

export function rigMerchant(ship) {
  const z = -.206;
  round(ship, spar, 0, 1.8, z, .062, 2.082, .039);
  square(ship, z, 2.493, 1.795, 1.322, [team, seam, white, linen, 0xc17a33, linen, white, seam, team], -.216, -.083);
  shrouds(ship, z, .895, 2.621, .553, .198);
  timber(ship, beam, [0, 2.782, z], [0, 1.16, 1.956], .022);
  timber(ship, twine, [0, 2.708, z], [0, 1.074, -1.404], .021);
}

export function rigSeaFort(ship) {
  const z = .142;
  round(ship, beam, 0, 1.932, z, .068, 2.333, .038);
  square(ship, z, 2.154, 1.766, .971, [team, team, linen, cream, white, linen, team, team], .153);
  square(ship, z, 2.977, 1.153, .748, [linen, white, 0xc28538, white, linen], .153, -.056);
  shrouds(ship, z, .902, 2.595, .567, .217);
  timber(ship, twine, [0, 3.042, z], [0, 1.215, 2.043], .018);
  timber(ship, beam, [0, 2.704, z], [0, 1.545, -1.389], .023);
}

// A tall raked sail with a deep belly and narrow battens. It turns into
// the wind while the ends of the spars stay centred on the hull.
export function rakedSail(ship, z, size, yaw) {
  const mast = group(ship, 0, .782, z);
  mast.scale.setScalar(size);
  round(mast, spar, 0, .936, 0, .051, 2.033, .029, 9);
  round(mast, oak, 0, 1.865, 0, .055, .131, .035);
  const palette = [0x973327, 0xb14d31, 0xc77645, 0xd9a369, linen, white, team, team];
  const faces = new Faces();
  const at = (i, j) => {
    const t = j / 8, u = i / 6 - .5;
    const x = u * (1.793 - 1.628 * t);
    const height = .347 + 1.36 * t + .328 * x + .23 * u * u;
    const depth = .149 + x * yaw + .205 * Math.sin(Math.PI * (t + .07)) * (1 - u * u * 3.27);
    return [x, height, depth];
  };
  for (let j = 0; j <= 8; j++) {
    for (let i = 0; i < 6; i++) {
      if (j < 8) {
        const strip = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        faces.quad(palette[j], ...strip);
        faces.quad(palette[j], ...strip, true);
      }
      if (j % 2 === 0) timber(mast, j === 0 ? spar : seam, at(i, j), at(i + 1, j), j === 0 ? .036 : .018);
    }
    if (j % 2 === 0) timber(mast, spar, [0, at(3, j)[1], 0], at(3, j), .021);
  }
  faces.addTo(mast);
  for (const i of [0, 6]) {
    timber(mast, twine, at(i, 0), [(i - 3) * .133, .087, -.21], .016);
    timber(mast, twine, at(i, 8), [0, 1.924, 0], .011);
    for (let j = 0; j < 8; j++) timber(mast, twine, at(i, j), at(i, j + 1), .014);
  }
  centreSpar(mast);
}
