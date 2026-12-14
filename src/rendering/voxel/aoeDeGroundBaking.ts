// Shared by the surface and vertical painters. Every octave wraps at the tile seam.
import { hash01 } from './aoeVoxelRecipeTypes';

export type Rgb = readonly [number, number, number];

/** `value` wrapped into [0, period), for values at most one period outside it: a modulo is several times
 *  slower, and the bake calls this tens of millions of times. */
export function wrap(value: number, period: number): number {
  if (value < 0) return value + period;
  return value >= period ? value - period : value;
}

/** A tileable value-noise octave: `period` lattice cells across the layer, smoothstep between them. */
class TileNoise {
  private readonly period: number;
  private readonly lattice: Float32Array;

  constructor(period: number, seed: number) {
    this.period = period;
    this.lattice = new Float32Array(period * period);
    for (let y = 0; y < period; y += 1) {
      for (let x = 0; x < period; x += 1) this.lattice[y * period + x] = hash01(x, y, seed);
    }
  }

  /** s, t across the layer, from 0 to 1; the noise wraps at 1. */
  at(s: number, t: number): number {
    const { period, lattice } = this;
    const px = s * period;
    const py = t * period;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    let fx = px - x0;
    let fy = py - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const xa = wrap(x0, period);
    const ya = wrap(y0, period);
    const xb = wrap(xa + 1, period);
    const yb = wrap(ya + 1, period);
    const a = lattice[ya * period + xa]!;
    const b = lattice[ya * period + xb]!;
    const c = lattice[yb * period + xa]!;
    const d = lattice[yb * period + xb]!;
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
}

/** Octaves from `period` upward, each twice the frequency at half the amplitude; from 0 to 1. */
export class TileFbm {
  private readonly octaves: TileNoise[] = [];
  private readonly weights: number[] = [];
  private readonly total: number;

  constructor(period: number, octaves: number, seed: number) {
    let amplitude = 1;
    let total = 0;
    for (let octave = 0; octave < octaves; octave += 1) {
      this.octaves.push(new TileNoise(period * 2 ** octave, seed + octave * 101));
      this.weights.push(amplitude);
      total += amplitude;
      amplitude *= 0.5;
    }
    this.total = total;
  }

  at(s: number, t: number): number {
    let sum = 0;
    for (let octave = 0; octave < this.octaves.length; octave += 1) {
      sum += this.octaves[octave]!.at(s, t) * this.weights[octave]!;
    }
    return sum / this.total;
  }
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** One texel's colour, painted in place: a layer paints a quarter of a million texels, and a fresh array per
 *  step made the bake several times slower than its arithmetic. */
export class Paint {
  r = 0;
  g = 0;
  b = 0;

  between(a: Rgb, b: Rgb, t: number): this {
    this.r = a[0] + (b[0] - a[0]) * t;
    this.g = a[1] + (b[1] - a[1]) * t;
    this.b = a[2] + (b[2] - a[2]) * t;
    return this;
  }

  toward(c: Rgb, t: number): this {
    this.r += (c[0] - this.r) * t;
    this.g += (c[1] - this.g) * t;
    this.b += (c[2] - this.b) * t;
    return this;
  }

  scale(factor: number): this {
    this.r *= factor;
    this.g *= factor;
    this.b *= factor;
    return this;
  }
}

/** Paints one texel into `paint` and returns its height; u and v are texel coordinates, s and t the same as
 *  fractions of the layer. */
export type LayerPainter = (paint: Paint, u: number, v: number, s: number, t: number) => number;
