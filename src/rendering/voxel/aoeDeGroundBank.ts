import { hash01 } from './aoeVoxelRecipeTypes';
import { type LayerPainter, type Rgb, smoothstep, TileFbm, wrap } from './aoeDeGroundBaking';

// Branching roots in the upper soil. Paint the exposed fibres and a
// narrow contact shadow to their right. Keep both ends of the layer joined.
function rootlets(size: number): Float32Array {
  const ink = new Float32Array(size * size);
  function strand(start: number, top: number, run: number, lean: number, seed: number, fork: boolean): void {
    let x = start;
    for (let i = 0; i < run; i++) {
      const f = i / run;
      x += lean + 0.93 * (hash01(i, seed, 8712) - 0.5);
      if (fork && i === Math.floor(run * 0.36)) strand(x, top + i, run * 0.51, -0.41 - lean, seed + 728, false);
      const radius = (fork ? 1.21 : 0.74) * (1 - f * 0.7);
      for (let u = Math.floor(x) - 1; u <= x + 2; u++) {
        const dx = u - x;
        const value =
          (1 - smoothstep(0, radius, Math.abs(dx))) * 0.48 - (1 - smoothstep(0, 1.13, Math.abs(dx - 0.96))) * 0.37;
        const k = (top + i) * size + wrap(u, size);
        if (Math.abs(ink[k]!) < Math.abs(value)) ink[k] = value;
      }
    }
  }
  for (let n = 0; n < 44; n++) {
    strand(
      hash01(n, 0, 8722) * size,
      Math.round(size * 0.15),
      size * (0.06 + 0.162 * hash01(n, 1, 8722)),
      hash01(n, 2, 8722) - 0.43,
      n,
      n % 3 === 1,
    );
  }
  return ink;
}

const humus: Rgb = [95, 62, 39],
  loam: Rgb = [175, 119, 74],
  subsoil: Rgb = [141, 90, 59],
  slate: Rgb = [101, 91, 85];
const fleck: Rgb = [203, 177, 134];

// Horizontal s wraps. The centre three quarters of t cover the one
// world unit beneath the map. Leave a wide gutter for filtered samples.
export function bankPainter(size: number): LayerPainter {
  const strata = new TileFbm(4, 4, 8731),
    pockets = new TileFbm(14, 3, 8737),
    crumble = new TileFbm(57, 2, 8753);
  const fibres = rootlets(size);
  const lip = Float32Array.from({ length: size }, (_, u) => {
    const s = u / size;
    return Math.max(
      0.028,
      0.086 +
        0.18 * (pockets.at(s, 0.19) - 0.5) +
        0.094 * (crumble.at(s, 0.17) - 0.5) +
        0.025 * (hash01(u, 1, 8777) - 0.5),
    );
  });
  return (paint, u, v, s, t) => {
    const depth = (t - 0.125) / 0.75;
    const root = depth - lip[u]!;
    const fold = strata.at(s, t * 0.41) - 0.5;
    const bank = pockets.at(s, t * 0.51) - 0.5;
    const grit = crumble.at(s, t);
    const grain = hash01(u, v, 8749) - 0.5;
    const cut = depth + 0.36 * fold + 0.094 * bank + 0.029 * (grit - 0.5);
    const rock = smoothstep(0.46, 0.68, cut + 0.24 * fold);
    const seam = cut * 11 + 0.36 * strata.at(s, t * 1.6);
    const split = Math.abs(seam - Math.round(seam));
    const mineral = smoothstep(0.72, 0.91, grit + 0.18 * grain);
    const shade =
      1 -
      0.38 * (1 - smoothstep(0.018, 0.148, split)) * rock +
      0.23 * (1 - smoothstep(0.02, 0.14, Math.abs(split - 0.21))) * rock;
    paint
      .between(humus, loam, smoothstep(0.01, 0.148, root + 0.049 * bank))
      .toward(subsoil, smoothstep(0.2, 0.49, cut))
      .toward(slate, rock)
      .toward(fleck, mineral * 0.81)
      .scale((0.91 + 0.44 * (grit - 0.48) + 0.42 * bank + 0.36 * grain) * shade);
    const fibre = fibres[v * size + u]!;
    if (fibre > 0) paint.toward(fleck, fibre);
    else paint.scale(1 + fibre);
    return 1 - smoothstep(-0.01, 0.01, root);
  };
}
