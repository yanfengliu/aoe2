import { Faces } from './faces.mjs';
import { beam, box, brass, group, round, team, timber, trim } from './joinery.mjs';

const linen = 0xe4ca9e,
  hem = 0xb89560;

// Pull the four slopes of canvas up to a short ridge. All corners
// follow the same curve, including where the panel counts differ.
export function canopy(g, z) {
  const base = group(g, 0, 0, z);
  const wide = 1.356,
    deep = 0.978,
    crown = 0.349,
    apex = 0.122;
  const panels = new Faces();
  const endHeight = 1.503;
  const rise = 0.586;
  for (let side = 0; side < 4; side++) {
    const rotate = (u, y, v) =>
      side === 0 ? [u, y, v] : side === 1 ? [v, y, -u] : side === 2 ? [-u, y, -v] : [-v, y, u];
    const rim = side % 2 ? deep : wide,
      run = side % 2 ? wide : deep;
    const top = side % 2 ? apex : crown,
      cap = side % 2 ? crown : apex;
    const pieces = side % 2 ? 7 : 9;
    const frame = group(base, 0, 0, 0, (side * Math.PI) / 2);
    box(frame, beam, 0, endHeight - 0.122, run - 0.071, 2 * rim - 0.084, 0.062, 0.064);
    const at = (p, t) => {
      const along = (2 * p) / pieces - 1;
      const tension = Math.sin(Math.PI * t);
      const fold = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
      const sag = 0.036 * Math.sin((Math.PI * p) / pieces) * (1 - t);
      const x = along * (rim + (top - rim) * t);
      const y = endHeight + rise * t - 0.088 * tension - 0.027 * fold * (1 - t) - sag;
      const depth = run + (cap - run) * t + fold * 0.024 * tension;
      return rotate(x, y, depth);
    };
    const seam = (p, t) => {
      const [x, y, z] = at(p, 0);
      const drop = 0.126 + 0.068 * Math.sin(Math.PI * (p % 1));
      return [x * (1 + t * 0.005), y - t * drop, z * (1 + t * 0.005)];
    };
    for (let j = 0; j < pieces; j++) {
      const fabric = j === 1 || j === pieces - 2 ? team : linen;
      const band = j % 2 ? hem : trim;
      for (let k = 0; k < 3; k++) {
        const u = j + k / 3,
          v = j + (k + 1) / 3;
        for (let i = 0; i < 6; i++) {
          const a = i / 6,
            b = (i + 1) / 6;
          const patch = [at(u, a), at(v, a), at(v, b), at(u, b)];
          panels.quad(fabric, ...patch);
          panels.quad(fabric, ...patch, true);
        }
        for (const [a, b, tint] of [
          [0.87, 1, band],
          [0, 0.87, j % 2 ? linen : team],
        ]) {
          const frill = [seam(u, b), seam(v, b), seam(v, a), seam(u, a)];
          panels.quad(tint, ...frill);
          panels.quad(tint, ...frill, true);
        }
      }
      if (!(j % 2)) {
        const tie = seam(j + 0.5, 0.974);
        round(base, brass, tie[0], tie[1] - 0.018, tie[2], 0.011, 0.067, 0.022, 6);
      }
    }
    const under = (t) => {
      const p = at(pieces, t);
      p[1] -= 0.064;
      return p;
    };
    for (let j = 0; j < 3; j++) timber(base, beam, under(j / 3), under((j + 1) / 3), 0.051);
    const a = at(pieces, 0);
    round(base, brass, a[0], a[1] + 0.024, a[2], 0.047, 0.139, 0.006, 7);
  }
  panels.addTo(base);
  box(base, beam, 0, endHeight + rise - 0.036, 0, crown * 2, 0.069, apex * 2);
  box(base, hem, 0, endHeight + rise, 0, crown * 2 + 0.002, 0.026, apex * 2 + 0.003);
  round(base, brass, 0, endHeight + rise + 0.046, 0, 0.064, 0.106, 0.041, 8);
}
