import { Faces } from './faces.mjs';

export const blueSlate = [0x49535f, 0x5a6571, 0x57606a, 0x414a54, 0x505a69, 0x343841, 0x535964, 0x626972];
export const clay = [0xbd6948, 0xb85b3d, 0xbc6042, 0xc46b4a, 0xb85c3b, 0x994d36, 0xbe6740, 0xad543b];

// Fit split courses over an existing gable. The origin is level with the
// eaves, below the middle of the ridge. Only the exposed end of each
// overlapping tile gets a return, with the old roof as a continuous lining.
export function tiledGable(g, width, depth, rise, colours = clay, gauge = 0.176) {
  const roof = new Faces();
  const run = width * 0.5;
  const rows = Math.ceil(Math.hypot(run, rise) / gauge);
  const columns = Math.max(2, Math.round(depth / (gauge * 0.84)));
  const pitch = depth / columns;
  const lip = gauge * 0.133;
  const dark = colours[5];
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const shift = (row % 2) / 2;
      const inner = row / rows;
      for (let col = 0; col < columns + shift; col++) {
        const seed = Math.sin(row * 189.43 + col * 47.77 + side * 15.37) * 4261;
        const t = seed - Math.floor(seed);
        const tint = colours[Math.floor(t * colours.length)];
        const outer = (row + 1.05 + t * 0.032) / rows;
        const z0 = Math.max(0, col - shift) * pitch - depth / 2;
        const z1 = Math.min(columns, col + 1 - shift) * pitch - depth / 2;
        const x = side * run * outer;
        const y = rise * (1 - outer) + lip * (1.15 + t * 0.54);
        const left = [x, y, z0];
        const right = [x, y - lip * 0.18, z1];
        const head = (z) => [side * run * inner, rise * (1 - inner) + lip * 0.3, z];
        const foot = (z) => [x, y - lip * 1.73, z];
        roof.quad(tint, head(z0), head(z1), right, left, side < 0);
        roof.quad(dark, left, right, foot(z1), foot(z0), side < 0);
        // Seal the rake edges, which are also visible from below the roof.
        if (!col || col + 1 >= columns + shift) {
          const z = col ? z1 : z0;
          const [u, v] = head(z);
          roof.quad(tint, head(z), col ? right : left, foot(z), [u, v - lip, z], !!col === side > 0);
        }
      }
    }
  }

  // Fit a tapered barrel tile across the last two slopes. Seat its
  // skirts below the top course on both pitches. The outer lip returns
  // all the way to the smaller end of its neighbour.
  const count = Math.ceil(depth / (gauge * 1.57));
  const radius = gauge * 0.44;
  const slope = rise / run;
  const arch = (j, r, z) => {
    const a = (j * Math.PI) / 6;
    const seat = rise + 0.22 * lip - r * slope;
    return [r * Math.cos(a), seat + r * (slope + 0.9) * Math.sin(a), z];
  };
  for (let i = 0; i < count; i++) {
    const z0 = (i / count - 0.5) * depth;
    const z1 = ((i + 1) / count - 0.5) * depth;
    const front = (j) => arch(j, radius, z0);
    const lap = (j) => arch(j, radius * 0.82, z0);
    const back = (j) => arch(j, radius * 0.82, z1);
    const pigment = i % 3 ? colours[2] : colours[0];
    for (let j = 0; j < 6; j++) {
      roof.quad(pigment, front(j), front(j + 1), back(j + 1), back(j));
      roof.quad(dark, front(j), lap(j), lap(j + 1), front(j + 1));
      if (i === 0) roof.triangle(dark, lap(j + 1), lap(j), [0, rise - lip, z0]);
      if (i === count - 1) roof.triangle(dark, back(j), back(j + 1), [0, rise - lip, z1]);
    }
  }
  roof.addTo(g);
}
