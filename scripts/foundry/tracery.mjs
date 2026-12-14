// Light sandstone, dark joints and recessed shadow. Local fronts point along +Z.
import { Faces } from './faces.mjs';
import { beam, box, brass, group, slate, team, trim, white } from './joinery.mjs';

const dress = [0xb8a58d, 0xd5c1a4, 0xc5af93, 0xd9c7ae, 0xcbb79d];

// Two arcs spring from the jambs and meet at a point. Run each stone
// back to the glass, giving the reveal a darker inner face.
export function lancet(parent, x, y, z, width, h) {
  const half = width * 0.5,
    f = new Faces();
  const rise = half * Math.SQRT2,
    sill = y - h / 2,
    lintel = y + h / 2 - rise;
  const ink = 0x1b3547;
  const sillDepth = half * 0.23;
  const point = (side, a, r, offset) => [
    x + side * (1.5 * Math.cos(a) - 0.5) * r,
    lintel + 1.5 * Math.sin(a) * r,
    z + offset,
  ];
  f.quad(ink, [x - half, sill, z], [x + half, sill, z], [x + half, lintel, z], [x - half, lintel, z]);
  for (const sign of [-1, 1]) {
    const inner = x + sign * half,
      outer = x + sign * half * 1.31;
    f.quad(
      0xd4c5ac,
      [inner, sill, z + sillDepth],
      [outer, sill, z + sillDepth],
      [outer, lintel, z + sillDepth],
      [inner, lintel, z + sillDepth],
      sign < 0,
    );
    f.quad(
      0x73655a,
      [inner, sill, z],
      [inner, sill, z + sillDepth],
      [inner, lintel, z + sillDepth],
      [inner, lintel, z],
      sign < 0,
    );
    const n = 3,
      step = Math.acos(1 / 3) / n;
    for (let i = 0; i < n; i++) {
      const a = i * step,
        b = a + step;
      const from = point(sign, a, half, 0),
        to = point(sign, b, half, 0);
      if (sign > 0) f.triangle(ink, [x, lintel, z], from, to);
      else f.triangle(ink, [x, lintel, z], to, from);
      const p = point(sign, a, half, sillDepth),
        q = point(sign, b, half, sillDepth);
      f.quad(
        dress[(i * 3 + 2) % 5],
        p,
        point(sign, a, half * 1.31, sillDepth),
        point(sign, b, half * 1.31, sillDepth),
        q,
        sign < 0,
      );
      f.quad(0x655852, from, p, q, to, sign < 0);
    }
  }
  const sheen = 0x788d94;
  for (const side of [-1, 1])
    f.quad(
      side === 1 ? sheen : 0x4c6679,
      [x + half * side * 0.11, sill + 0.01, z + 0.002],
      [x + half * side * 0.78, sill + 0.01, z + 0.002],
      [x + half * side * 0.78, lintel, z + 0.002],
      [x + half * side * 0.11, lintel + rise * 0.47, z + 0.002],
      side < 0,
    );
  const v = sillDepth * 0.62;
  f.quad(
    0xb0a08c,
    [x - half * 0.08, sill, z + v],
    [x + half * 0.08, sill, z + v],
    [x + half * 0.08, lintel + rise * 0.82, z + v],
    [x - half * 0.08, lintel + rise * 0.82, z + v],
  );
  const u = (side, t, d) => [x + 1.5 * half * side, sill + t * half * 0.3, z + d * 0.45 * half];
  f.quad(0xc4b19a, u(-1, -1, 1), u(1, -1, 1), u(1, 0, 1), u(-1, 0, 1));
  f.quad(0xdfccb0, u(-1, 0, 1), u(1, 0, 1), u(1, 0, -1), u(-1, 0, -1));
  f.addTo(parent);
}

// The crossbar anchors the pleats to the face of the building. Fold the
// vertical panels out from the masonry and cut the hem to a shallow point.
export function hanging(parent, x, y, z, w, h) {
  const base = group(parent, x, y, z);
  box(base, beam, 0, 0.008, 0, w * 1.27, 0.033, 0.034);
  const cloth = new Faces();
  const dye = [slate, team, trim, team, team, slate];
  const point = (i, t) => {
    const u = i / 6;
    const hem = 0.855 + 0.145 * (1 - 2 * Math.abs(u - 0.5));
    return [w * (u - 0.5), -t * hem * h, w * (0.044 + 0.064 * t + 0.052 * Math.sin(i * 2.54 + 0.32 * t))];
  };
  // The diamond is cut into the same fabric, so neither fold can
  // poke through a second, flatter layer.
  const emblem = (i, bottom) => {
    const f = Math.abs(i - 3) / 2;
    const center = bottom ? 0.625 : 0.18;
    return center * (1 - f) + 0.45 * f;
  };
  for (let i = 0; i < 6; i++) {
    const strip = (a, b, c, d, color) => {
      const p = point(i, a),
        q = point(i, b),
        r = point(i + 1, c),
        s = point(i + 1, d);
      if (a === b) cloth.triangle(color, p, r, s);
      else if (c === d) cloth.triangle(color, p, q, r);
      else cloth.quad(color, p, q, r, s);
    };
    if (i === 0 || i === 5) strip(0, 0.88, 0.88, 0, dye[i]);
    else {
      const a = emblem(i, false),
        b = emblem(i, true),
        c = emblem(i + 1, true),
        d = emblem(i + 1, false);
      strip(0, a, d, 0, dye[i]);
      strip(a, b, c, d, white);
      strip(b, 0.88, 0.88, c, dye[i]);
    }
    strip(0.88, 0.927, 0.927, 0.88, brass);
    strip(0.927, 1, 1, 0.927, team);
  }
  cloth.addTo(base);
}
