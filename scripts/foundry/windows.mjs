import { Group } from 'three';
import { Faces } from './faces.mjs';

function opening(root, x, y, z) {
  const face = new Group();
  root.add(face);
  face.position.set(x, y, z);
  return face;
}

function rectangle(s, color, x, y, w, h, z) {
  const l = x - w / 2,
    r = x + w / 2,
    b = y - h / 2,
    t = y + h / 2;
  s.quad(color, [l, b, z], [r, b, z], [r, t, z], [l, t, z]);
}

function pier(s, color, x, y, width, height, depth) {
  const l = x - width * 0.5,
    r = x + width * 0.5,
    b = y - height * 0.5,
    t = y + height * 0.5;
  rectangle(s, color, x, y, width, height, depth);
  s.quad(color, [l, b, 0], [l, b, depth], [l, t, depth], [l, t, 0]);
  s.quad(color, [r, b, depth], [r, b, 0], [r, t, 0], [r, t, depth]);
  s.quad(color, [l, t, depth], [r, t, depth], [r, t, 0], [l, t, 0]);
  s.quad(color, [l, b, 0], [r, b, 0], [r, b, depth], [l, b, depth]);
}

// Put the glass behind the jambs. Narrow muntins and a deeply projecting
// sill pick up different amounts of skylight above and below each opening.
export function panel(g, x, y, z, w, h) {
  const s = new Faces();
  const t = Math.min(w, h) * 0.082;
  rectangle(s, 0x41281e, 0, 0, w + 2 * t, h + 2 * t, 0.018);
  const glass =
    Math.sin(x * 24 + y * 13 + z * 17) > 0.176
      ? [0xbc8052, 0xd59d67, 0xd2ab74, 0xb07b4d, 0xc69769, 0xe2b36e]
      : [0x303f41, 0x455356, 0x6b7c7d, 0x344445, 0x535d5c, 0x647371];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const index = i + (sign > 0 ? 3 : 0);
      rectangle(s, glass[index], sign * 0.244 * w, (i - 1) * h * 0.315, 0.427 * w, 0.27 * h, 0.021);
    }
    pier(s, 0x523126, sign * (w + t) * 0.5, 0, t, h + 2 * t, 0.055);
  }
  pier(s, 0x744933, 0, (h + t) * 0.5, w + 3 * t, t, 0.061);
  pier(s, 0xc5b398, 0, -h * 0.5 - t, w + 4 * t, 2 * t, 0.084);
  s.addTo(opening(g, x, y, z));
}

const chalk = [0xb69f86, 0xd9c6ae, 0xbfad94, 0xc8b69a, 0xc4ae8d];
const planks = [0x865135, 0x734027, 0x643620, 0x894a2a, 0x653c27, 0x723b21, 0x894d2b, 0x704129];

// Cut the tips of eight planks against the same semicircle used for
// the stone arch. Each voussoir has its own outer face and soffit.
export function door(g, x, y, z, w, h) {
  const s = new Faces();
  const r = w * 0.5,
    spring = h - r,
    lip = w * 0.151,
    depth = 0.028 + w * 0.121;
  const crown = (a, r, z) => [r * Math.cos(a), spring + r * Math.sin(a), z];
  const back = depth * 0.47;
  for (let i = 0; i < 11; i++) {
    const a = (Math.PI * i) / 11,
      b = (Math.PI * (i + 1)) / 11;
    const R = r + lip * (i === 5 ? 1.36 : 0.973 + 0.051 * Math.cos(i * 54));
    const d = depth * (i === 5 ? 1.146 : 1);
    const tint = chalk[(3 * i) % 5];
    s.quad(tint, crown(a, r, d), crown(a, R, d), crown(b, R, d), crown(b, r, d));
    s.quad(0x795e4d, crown(a, r, back), crown(a, r, d), crown(b, r, d), crown(b, r, back));
    s.quad(tint, crown(a, R, d), crown(a, R, 0), crown(b, R, 0), crown(b, R, d));
  }
  const z0 = back + 0.003;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 8,
      b = (Math.PI * (i + 1)) / 8;
    const L = crown(b, r * 1.018, z0),
      R = crown(a, r * 1.018, z0);
    s.quad(planks[i], [L[0], 0, z0], [R[0], 0, z0], R, L);
  }
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      pier(s, chalk[j], sign * (r + lip * 0.5), spring * (j + 0.5) * 0.25, lip, spring * 0.248, depth);
    }
    for (const yy of [0.22, 0.672]) {
      rectangle(s, 0x342d29, sign * r * 0.63, h * yy, 0.732 * r, h * 0.044, z0 + 0.006);
      rectangle(s, 0x93734d, sign * r * 0.396, h * yy, h * 0.026, h * 0.021, z0 + 0.007);
    }
    const cx = sign * 0.187 * r,
      cy = h * 0.43;
    const rim = (i, rad, t) => [cx + rad * Math.sin((i * Math.PI) / 3), cy + rad * Math.cos((i * Math.PI) / 3), t];
    for (let i = 0; i < 6; i++) {
      s.quad(
        i < 3 ? 0xad7b3c : 0xddaa53,
        rim(i, lip * 0.372, z0 + 0.008),
        rim(i, lip * 0.199, z0 + 0.029),
        rim(i + 1, lip * 0.199, z0 + 0.029),
        rim(i + 1, lip * 0.372, z0 + 0.008),
      );
    }
  }
  rectangle(s, 0x34251b, 0, h * 0.498, 0.02 * w, h * 0.996, z0 + 0.003);
  s.addTo(opening(g, x, y, z));
}
