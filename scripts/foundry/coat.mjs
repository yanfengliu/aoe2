// A seeded distribution of overlapping locks over adjacent elliptical
// sections, from the shoulder towards the ears. Keep roots inside the
// surface and lift the ends. The binding of each lock follows its root.
export function ruff(g, rings, { start, end, count, seed, width, length, reach, tint }) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < count; k++) {
    const loc = start + random() * (end - start);
    const j = Math.floor(loc),
      t = loc - j;
    const a = rings[j],
      b = rings[j + 1];
    const [z, y, w, h, pitch] = a.slice(0, 5).map((v, i) => v + (b[i] - v) * t);
    const joint = t < 0.5 ? a[5] : b[5];
    const angle = random() * Math.PI * 2;
    const s = Math.sin(angle),
      c = Math.cos(angle);
    const color = tint(loc, s, c, random());
    if (!color) continue;
    const [hue, scale] = color;
    const light = 0.87 + 0.21 * random();
    const half = width * (0.41 + 0.63 * random());
    const drop = scale * length * (0.33 + 0.757 * random());
    const out = scale * reach * (0.324 + 0.788 * random());
    const sway = (random() - 0.5) * 0.93 * half;
    const sn = Math.sin(pitch),
      cs = Math.cos(pitch);
    const point = (u, v, r, shade) => {
      const across = u * half + v * sway;
      const normal = r * out - 0.012;
      const height = (h + normal) * s + across * c;
      return g.point(
        (w + normal) * c - across * s,
        y + height * cs - v * drop * sn,
        z - height * sn - v * drop * cs,
        hue,
        joint,
        light * shade,
      );
    };
    const p = point(-1, 0, 0, 0.896),
      q = point(1, 0, 0, 0.896);
    const l = point(-0.68, 0.51, 0.941, 0.955),
      r = point(0.71, 0.51, 0.941, 0.955);
    const tip = point(0, 1, 1, 0.968);
    g.face(q, p, l);
    g.face(q, l, r);
    g.face(r, l, tip);
  }
}
