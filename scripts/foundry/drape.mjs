import { Faces } from './faces.mjs';
import { brass, cream, group, round, team, trim } from './joinery.mjs';

// Hang the fabric by its upper edge. The lower edge falls freely,
// with a little extra length between the corners. A contrasting
// lozenge is stitched into the same surface so it follows the folds.
export function drape(root, x, y, z, w, h) {
  const banner = group(root, x, y, z);
  const f = new Faces();
  round(banner, brass, 0, 0, 0, w * 0.036, w * 1.231, w * 0.036, 6).rotation.z = Math.PI / 2;
  const point = (i, j) => {
    const u = i / 8 - 0.5;
    const half = Math.max(0.006, 0.183 - Math.abs(u) * 0.619);
    const top = 0.358 - half,
      foot = 0.358 + half;
    const tail = 1 - 0.36 * Math.abs(u);
    const t = [0, 0.074, top, foot, tail - 0.116, tail - 0.068, tail][j];
    const ripple = Math.cos(17 * u + 0.78 * t) + 0.413 * Math.sin(23 * u + 1.7 * t);
    return [w * u, -t * h, w * (0.039 + t * (0.098 + 0.095 * ripple))];
  };
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 6; j++) {
      const color = j === 2 && i >= 2 && i < 6 ? cream : j === 4 ? brass : j === 0 ? trim : team;
      f.quad(color, point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), point(i, j));
    }
  }
  f.addTo(banner);
}

// Badges sit on the removable saddle cloth, clear of the ridge tiles.
// Each half has a pale diamond on both visible slopes and a weighted hem.
export function saddleCloth(root, y, run, rise, width) {
  const fabric = new Faces();
  for (const side of [-1, 1]) {
    const point = (i, j) => {
      const u = i / 12 - 0.5;
      const half = Math.max(0.006, 0.224 - Math.abs(u) * 0.897);
      const t = [0, 0.09, 0.197, 0.526 - half, 0.526 + half, 0.835, 1.064, 1.086, 1.14, 1.21][j];
      const fold = Math.cos(24 * u + t * 1.77);
      const extra = 0.085 * Math.exp(-((3.9 * t) ** 2));
      const height = y + rise * (1 - t) + extra + 0.057 + fold * 0.007;
      const drop = Math.max(0, t - 1.064);
      return [side * run * (Math.min(1.064, t) + drop * (0.113 + fold * 0.084)), height - drop * 0.82, width * u];
    };
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 9; j++) {
        const color = j === 7 || i === 0 || i === 11 ? brass : j === 3 && i >= 3 && i < 9 ? cream : team;
        fabric.quad(color, point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), side < 0);
      }
    }
  }
  fabric.addTo(root);
}
