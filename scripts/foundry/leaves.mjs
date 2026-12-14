import * as T from 'three';
const up = new T.Vector3(0, 1, 0);
const finish = new T.MeshStandardMaterial({ vertexColors: true });
// Store real triangles for every blade, petiole and needle. Flat shading
// keeps their tiny folds visible even when the viewer is far above them.
export class TwigMesh {
  points = [];
  tint = [];
  faces = [];
  vertex(p, c, k = 1) {
    this.points.push(...p.toArray());
    const pigment = new T.Color(c).multiplyScalar(k);
    this.tint.push(...pigment.toArray());
    return this.points.length / 3 - 1;
  }
  face(a, b, c, swap = false) {
    this.faces.push(a, swap ? c : b, swap ? b : c);
  }
  blade(a, b, tip, tint) {
    this.face(this.vertex(a, tint, 0.749), this.vertex(b, tint, 0.982), this.vertex(tip, tint, 1.212));
  }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    return new T.Mesh(g, finish);
  }
}

// Two lighter meshes come from the same shoots as the nearest model.
// The smallest keeps alternate leaf tips. Append the rest and the
// folds for a continuous crown with light between its branches.
export class Branches extends TwigMesh {
  outline = new TwigMesh();
  sprays = new TwigMesh();
  serial = 0;
}

// Boundary samples in the local frame of the leaf. The first value
// measures distance along the midrib, the second the half-width.
const profiles = {
  bramble: [
    [0.218, 0.641],
    [0.307, 0.517],
    [0.427, 1],
    [0.49, 0.753],
    [0.654, 0.888],
    [0.683, 0.53],
    [0.812, 0.571],
  ],
  oak: [
    [0.294, 0.645],
    [0.403, 0.447],
    [0.555, 0.98],
    [0.59, 0.533],
    [0.768, 0.87],
    [0.802, 0.42],
    [0.917, 0.477],
  ],
  birch: [
    [0.314, 0.82],
    [0.443, 1],
    [0.514, 0.781],
    [0.623, 0.72],
    [0.711, 0.381],
  ],
  maple: [
    [0.25, 0.79],
    [0.371, 0.425],
    [0.649, 1],
    [0.578, 0.345],
    [0.819, 0.295],
  ],
  linden: [
    [0.151, 0.594],
    [0.276, 0.917],
    [0.48, 1],
    [0.736, 0.55],
  ],
  elm: [
    [0.322, 0.763],
    [0.5, 1],
    [0.71, 0.658],
  ],
};
function blade(g, kind, base, axis, width, roll, tint, age = 'mature') {
  const side = axis.clone().cross(up).normalize().applyAxisAngle(axis.clone().normalize(), roll);
  const rib = side.clone().cross(axis).normalize();
  const on = (t, x) =>
    base
      .clone()
      .addScaledVector(axis, t)
      .addScaledVector(side, width * (x + 0.052 * Math.sin(t * 5)))
      .addScaledVector(rib, width * (0.34 * Math.sin(Math.PI * t) - 0.337 * t * t + 0.244 * Math.abs(x)));
  const companion = age === 'companion';
  const simple = !companion && (g.serial++ * 0.443) % 1 < 0.331 ? g.outline : g.sprays;
  const left = on(0.214, -1.291),
    right = on(0.236, 1.264);
  // At field distance only keep one of every three younger side leaves.
  if (!companion || g.serial % 3 === 1) simple.blade(left, right, on(1.062, 0), tint);
  if (!companion) g.sprays.blade(right, left, base, tint);
  const bud = g.vertex(on(0.199, 0), tint, 0.81);
  const vein = g.vertex(
    on(kind === 'maple' ? 0.365 : 0.538, 0),
    new T.Color(tint).lerp(new T.Color(0xabb641), 0.28),
    1.061,
  );
  const tip = g.vertex(on(1, 0), tint, 1.21);
  const end = on(0.207, 0);
  const petiole = g.vertex(base.clone().addScaledVector(side, -0.031 * width), 0x765535);
  const other = g.vertex(base.clone().addScaledVector(side, 0.031 * width), 0x765535);
  const stem = g.vertex(end.clone().addScaledVector(side, 0.031 * width), 0xafad56);
  g.face(petiole, other, stem);
  g.face(petiole, stem, bud);
  for (const sign of [-1, 1]) {
    let last = bud;
    // Small blades still have a petiole, a folded midrib and a raised tip.
    const edgeProfile = age !== 'mature' ? [[0.476, 0.967]] : profiles[kind];
    for (const [i, [t, w]] of edgeProfile.entries()) {
      const edge = g.vertex(on(t, w * sign * (1 + sign * 0.052 * Math.cos(i * 3))), tint, 0.523 + 0.5 * t);
      g.face(vein, last, edge, sign < 0);
      last = edge;
    }
    g.face(vein, last, tip, sign < 0);
  }
}
export function joint(g, a, b, r, s, c = 0x674934, n = 4) {
  const v = b.clone().sub(a).normalize(),
    u = v.clone().cross(up);
  if (u.lengthSq() < 1e-6) u.set(0, 0, 1);
  else u.normalize();
  const w = v.clone().cross(u);
  const start = g.points.length / 3;
  for (let i = 0; i < n; i++) {
    const t = (i * 2 * Math.PI) / n;
    const d = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
    const j = g.vertex(a.clone().addScaledVector(d, r), c, 0.89 + 0.13 * Math.cos(t));
    g.vertex(b.clone().addScaledVector(d, s), c, 1.102);
    const k = start + 2 * ((i + 1) % n);
    g.face(j, k, j + 1);
    g.face(k, k + 1, j + 1);
  }
}
export const radial = (angle, pitch) =>
  new T.Vector3(Math.cos(angle) * Math.cos(pitch), Math.sin(pitch), Math.sin(angle) * Math.cos(pitch));
export function sprig(g, kind, a, b, seed, count, tint, scale, w, tree = false) {
  const bend = a
    .clone()
    .lerp(b, 0.53)
    .addScaledVector(up, 0.076 * scale);
  const hue = kind === 'birch' ? 0xa39067 : 0x71482c;
  const across = b
    .clone()
    .sub(a)
    .cross(up)
    .normalize()
    .multiplyScalar(scale * 0.058);
  g.outline.blade(a.clone().sub(across), a.clone().add(across), b, hue);
  joint(g, a, bend, scale * 0.034, scale * 0.021, hue, 3);
  joint(g, bend, b, scale * 0.021, scale * 0.01, hue, 3);
  const az = Math.atan2(b.z - a.z, b.x - a.x);
  const attachment = (t) => (t < 0.53 ? a.clone().lerp(bend, t / 0.53) : bend.clone().lerp(b, (t - 0.53) / 0.47));
  for (let i = 0; i < count; i++) {
    const t = 0.09 + (0.91 * i) / (count - 1);
    const stem = attachment(t);
    const angle =
      az + (i === count - 1 ? 0 : (i % 2 ? 1 : -1) * (1.668 - t * 0.839) + Math.sin(seed + 3.8 * i) * 0.328);
    const delta = Math.cos(seed * 4.347 + i * 2.357);
    const axis = radial(angle, 0.091 + 0.415 * Math.sin(6.716 * i + seed * 4.367)).multiplyScalar(
      scale * (0.766 + 0.129 * delta - 0.212 * t),
    );
    const dye = new T.Color(tint).multiplyScalar(1 + 0.185 * delta);
    const roll = Math.sin(i * 2.348 + seed) * 0.61;
    if (!tree) {
      blade(g, kind, stem, axis, w * axis.length(), roll, dye);
      continue;
    }
    const young = (i + Math.floor(seed * 1.8)) % 3 === 0;
    axis.multiplyScalar(young ? 0.779 : 0.958);
    blade(g, kind, stem, axis, w * axis.length(), roll * 1.268, dye, young ? 'young' : 'mature');
    if (i % 2 === 0 && i + 1 < count) {
      // Place the second petiole along the segment beyond its older
      // neighbor. The lower face turns toward the forest floor.
      const pitch = -0.332 + 0.467 * Math.sin(seed * 1.47 + i * 2.21);
      const direction = angle + 1.251 + 0.367 * delta;
      const shoot = radial(direction, pitch).multiplyScalar(scale * (0.486 + 0.069 * delta));
      const at = attachment(t + 0.471 / (count - 1));
      const color = dye.clone().multiplyScalar(0.774 + 0.171 * Math.cos(seed + i));
      blade(g, kind, at, shoot, w * shoot.length(), -0.412 - roll, color, 'companion');
    }
  }
}
// Each small twig bears separate folded needles. Alternate the sides of
// attachment and vary inclination along the shoot.
function needles(g, a, b, scale, tint, seed, kind, inner) {
  const span = b.clone().sub(a);
  const az = Math.atan2(span.z, span.x);
  const fir = kind === 'fir',
    cedar = kind === 'cedar';
  const count = cedar ? 20 : 14;
  const hue = cedar ? 0x815636 : 0x644229;
  const transverse = radial(az + Math.PI / 2, 0).multiplyScalar(scale * (fir ? 0.796 : 0.73));
  const point = b.clone().addScaledVector(radial(az, 0.173), scale * 0.412);
  (inner ? g.sprays : g.outline).blade(a.clone().sub(transverse), a.clone().add(transverse), point, tint);
  joint(g, a, b, 0.047 * scale, 0.017 * scale, hue, 3);
  for (let i = 0; i < count; i++) {
    const pair = Math.floor(i / 2),
      tuft = Math.floor(i / 5);
    const k = (fir ? i : pair) % 2 === 0 ? 1 : -1;
    const t = cedar ? 0.168 + 0.271 * tuft : fir ? 0.035 + i / count : 0.083 + pair / 7;
    const turn =
      az +
      (cedar
        ? tuft * 2.4 + 1.257 * i
        : fir
          ? i === count - 1
            ? 0
            : k * (1.39 - 0.618 * t)
          : k * (0.961 - 0.471 * t + 0.283 * (i % 2)));
    const rise = cedar
      ? 0.514 + 0.36 * Math.sin(i * 3.877 + seed)
      : fir
        ? -0.212 + 0.498 * Math.cos(seed + i * 1.54)
        : 0.214 + 0.462 * Math.sin(pair * 2.38 + seed) + 0.217 * (i % 2);
    const len = scale * (1.224 - 0.564 * t + 0.149 * Math.sin(i * 1.618)) * (fir ? 1.287 : cedar ? 0.891 : 1.42);
    const stem = a.clone().addScaledVector(span, t);
    const vein = radial(turn, rise).multiplyScalar(len);
    const spread = radial(turn + Math.PI / 2, 0).multiplyScalar(scale * (fir ? 0.211 : cedar ? 0.146 : 0.191));
    // Roll the needle about its own vein. Some catch the sun while
    // neighboring needles show their thin edges or shaded underside.
    const roll = 0.727 * Math.sin(2.836 * i + seed) + 0.213 * Math.cos(i * 0.801 + az);
    spread.applyAxisAngle(vein.clone().normalize(), roll);
    const mid = stem.clone().addScaledVector(vein, 0.471);
    mid.y += (fir ? -0.126 : 0.096) * scale;
    const tip = stem.clone().add(vein);
    tip.y += scale * (fir ? 0.125 : 0.064);
    const dye = new T.Color(tint).multiplyScalar(0.781 + 0.259 * t + 0.127 * Math.sin(seed + i * 1.558));
    if (i % 5 === 0) {
      const edge = spread.clone().multiplyScalar(2.238);
      g.sprays.blade(stem.clone().sub(edge), stem.clone().add(edge), tip, dye);
    }
    const root = g.vertex(stem, dye, 0.703);
    const l = g.vertex(mid.clone().sub(spread), dye);
    const r = g.vertex(mid.clone().add(spread), dye, 1.143);
    const point = g.vertex(tip, dye, 1.269);
    g.face(root, r, l);
    g.face(l, r, point);
  }
}
export function frond(g, kind, a, b, scale, hue, seed) {
  const az = Math.atan2(b.z - a.z, b.x - a.x);
  // The low point sits inside the tip. Secondary shoots grow from the
  // curve, connecting flat silhouettes and folded needles to the same wood.
  const crook = a
    .clone()
    .lerp(b, 0.592)
    .addScaledVector(up, -scale * (kind === 'fir' ? 0.51 : 0.342));
  crook.addScaledVector(radial(az + Math.PI / 2, 0), scale * 0.154 * Math.sin(seed));
  for (const mesh of [g.sprays, g]) {
    joint(mesh, a, crook, scale * 0.109, scale * 0.078, 0x64503b, 3);
    joint(mesh, crook, b, scale * 0.078, scale * 0.032, 0x765535, 3);
  }
  for (let j = 0; j < 7; j++) {
    const t = 0.113 + 0.147 * j;
    const q = t < 0.592 ? a.clone().lerp(crook, t / 0.592) : crook.clone().lerp(b, (t - 0.592) / 0.408);
    const yaw =
      az + (j === 6 ? 0 : (j % 2 ? 1 : -1) * (1.524 - 0.595 * t + 0.164 * Math.sin(seed * 0.557 + j * 4.588)));
    const pitch = Math.sin(seed + j * 3.78);
    const lift =
      kind === 'cedar'
        ? 0.427 * pitch + 0.212
        : kind === 'fir'
          ? 0.631 * pitch + t * 0.45 - 0.224
          : 0.667 * pitch + t * 0.247 + 0.132;
    const far = q.clone().addScaledVector(radial(yaw, lift), scale * (1.362 - 0.515 * t));
    needles(g, q, far, scale * 0.947, hue, j * 2.367 + seed, kind, j === 1);
  }
}
