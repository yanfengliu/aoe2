import { door, panel } from './windows.mjs';
import { Faces } from './faces.mjs';
import { tiledGable, blueSlate } from './tiles.mjs';
import * as T from 'three';

export { door, panel };
export { barrel } from './barrels.mjs';

export const wood = 0x7c4c2a,
  oak = 0xaa7140,
  beam = 0x4a3025,
  shadow = 0x2b2525;
export const stone = 0xad9e85,
  light = 0xdaceb2,
  dark = 0x746d61,
  cream = 0xffe8b6;
export const team = 0x144ee8,
  trim = 0x4698fe,
  slate = 0x1843a1,
  brass = 0xffbe48;
export const white = 0xffefcb;
const paints = new Map();
function part(parent, geometry, color, x, y, z) {
  if (!paints.has(color)) paints.set(color, new T.MeshStandardMaterial({ color, roughness: 0.86 }));
  const m = new T.Mesh(geometry, paints.get(color));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function group(parent, x = 0, y = 0, z = 0, yaw = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  parent?.add(g);
  return g;
}
export function box(parent, c, x, y, z, w, h, d) {
  return part(parent, new T.BoxGeometry(w, h, d), c, x, y, z);
}
export function round(parent, c, x, y, z, r, h, rt = r, sides = 8) {
  return part(parent, new T.CylinderGeometry(rt, r, h, sides), c, x, y, z);
}
export function timber(parent, c, from, to, w, d = w) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to);
  const m = box(parent, c, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, w, b.distanceTo(a), d);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}
export function fit(parent, object, x, z, width, depth, height, y = 0, yaw = 0) {
  const b = new T.Box3().setFromObject(object);
  const center = b.getCenter(new T.Vector3()),
    size = b.getSize(new T.Vector3());
  const g = group(parent, x, y, z, yaw);
  const wrapper = group(g);
  wrapper.scale.set(width / size.x, height / size.y, depth / size.z);
  object.position.sub(new T.Vector3(center.x, b.min.y, center.z));
  wrapper.add(object);
  return g;
}
export function flag(g, x, y, z, s = 1) {
  const pole = group(g, x, y, z);
  pole.scale.setScalar(s);
  round(pole, beam, 0, 0.34, 0, 0.024, 0.7, 0.017, 6);
  round(pole, brass, 0, 0.701, 0, 0.044, 0.106, 0.006, 6);
  const fabric = new Faces();
  const point = (t, v) => {
    const angle = 7.68 * t - 0.95 * v;
    const slack = t * (0.073 * Math.sin(angle) + 0.021 * Math.cos(2.4 * angle));
    return [
      0.016 + 0.564 * t - 0.091 * t ** 6 * (1 - Math.abs(v)),
      0.513 + v * 0.145 + t * (0.041 * Math.cos(angle * 0.86) - 0.025),
      slack + t * (0.039 + 0.026 * v),
    ];
  };
  for (let i = 0; i < 12; i++) {
    const a = i / 12,
      b = (i + 1) / 12;
    const color = i === 0 ? brass : i === 2 ? trim : team;
    for (const h of [-1, 0]) {
      for (const back of [false, true]) {
        fabric.quad(color, point(a, h), point(b, h), point(b, h + 1), point(a, h + 1), back);
      }
    }
  }
  fabric.addTo(pole);
}
export function roof(g, x, y, z, w, d, h, c = team) {
  // Pitched gables, a closed attic, individual tiles, ridge cap and verge boards.
  const attic = group(g, x, y, z);
  const shape = new T.Shape();
  shape.moveTo(-w * 0.44, 0);
  shape.lineTo(w * 0.44, 0);
  shape.lineTo(0, h * 0.9);
  shape.closePath();
  part(attic, new T.ExtrudeGeometry(shape, { depth: d * 0.84, bevelEnabled: false }), light, 0, 0, -d * 0.42);
  const pitch = Math.atan2(h, w / 2),
    span = Math.hypot(h, w / 2);
  tiledGable(attic, w, d, h, c === team ? blueSlate : undefined, 0.195);
  for (const side of [-1, 1]) {
    const fall = group(attic, side * w * 0.25, h * 0.5, 0);
    fall.rotation.z = -pitch * side;
    box(fall, beam, 0, -0.044, 0, span + 0.021, 0.073, d);

    for (const end of [-1, 1]) {
      box(fall, oak, 0, 0.012, end * (d * 0.5 + 0.021), span + 0.09, 0.078, 0.058);
      box(fall, beam, 0, -0.043, end * (d * 0.5 + 0.013), span + 0.08, 0.06, 0.05);
    }
    for (let i = 0; i < 5; i++) {
      box(attic, wood, side * w * 0.435, -0.03, (i - 2) * d * 0.211, 0.14, 0.08, 0.063);
    }
  }
  for (const side of [-1, 1]) {
    const front = side * (d * 0.42 + 0.003);
    box(attic, wood, 0, h * 0.39, front, 0.058, h * 0.8, 0.052);
    // Shallow roofs narrow quickly above the eaves. Cut the top
    // corners of the tie clear of the tile lining at this pitch.
    const tieWidth = w * Math.min(0.876, 1 - (0.028 + 0.077 / 2 + 0.008) / h);
    box(attic, beam, 0, 0.028, front, tieWidth, 0.077, 0.057);
    for (const sign of [-1, 1]) {
      timber(attic, wood, [0, 0.055, front], [sign * w * 0.208, h * 0.416, front], 0.05);
    }
  }
}
export function lodge(g, x, z, w, d, h, rise, c = team, faces = [0, 1, 2, 3]) {
  const house = group(g, x, 0, z);
  // The town wings have a single storey. Carry the arch up to the
  // braces and leave the outer wall clear above its second door.
  const wing = h < 1.2;
  box(house, stone, 0, 0.14, 0, w, 0.28, d);
  box(house, cream, 0, h / 2 + 0.106, 0, w - 0.065, h - 0.212, d - 0.065);
  for (const i of faces) {
    const edge = group(house, 0, 0, 0, (i * Math.PI) / 2),
      width = i % 2 ? d : w,
      face = (i % 2 ? w : d) / 2;
    for (const yy of [0.26, h * 0.62, h - 0.026]) box(edge, beam, 0, yy, face - 0.016, width, 0.067, 0.067);
    for (const sign of [-1, 1]) {
      box(edge, wood, sign * (width / 2 - 0.039), h / 2 + 0.08, face - 0.02, 0.093, h - 0.08, 0.082);
      timber(edge, wood, [sign * (width / 2 - 0.053), h * 0.64, face], [sign * (width * 0.17), h - 0.025, face], 0.055);
    }
    if (!wing || (i !== 0 && i !== 1))
      panel(edge, 0, h * 0.8, face - 0.012, Math.min(0.25, width * 0.25), h * 0.235);
    if (i !== 0)
      for (const sign of [-1, 1]) panel(edge, sign * width * (wing && i === 1 ? 0.27 : 0.223), h * 0.41, face - 0.012, width * 0.14, h * 0.2);
  }
  if (wing) {
    door(house, 0, 0.052, d / 2 - 0.01, 0.367, 0.747);
    box(house, stone, 0, 0.026, d / 2 + 0.076, 0.504, 0.052, 0.17);
  } else door(house, 0, 0.13, d / 2 - 0.01, Math.min(0.48, w * 0.37), h * 0.455);
  roof(house, 0, h, 0, w + 0.24, d + 0.22, rise, c);
  return house;
}
