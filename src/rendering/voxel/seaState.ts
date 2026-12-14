import { Vector4 } from 'three';

import { DE_GROUND_KIND_CODE, type DeGroundData } from './aoeDeGroundData';

const TAU = 2 * Math.PI;
const GRAVITY = 9.81 / 3.5; // About 3.5 metres per map cell in the water display.

// A short, wind-driven sea. Keep the long waves coherent under a whole
// hull. The last two directions cross the wind and give a shorter chop.
// Only the four phase angles travel to the GPU each frame.
function wave(length: number, height: number, angle: number, start: number) {
  const k = TAU / length;
  return {
    kx: k * Math.cos(angle),
    kz: k * Math.sin(angle),
    amplitude: height / 2,
    omega: Math.sqrt(GRAVITY * k),
    start,
  };
}

export const SWELL = [
  wave(3.52, 0.055, 0.93, 1.75),
  wave(2.13, 0.033, 0.42, 3.13),
  wave(1.24, 0.019, 1.68, 0.41),
  wave(0.77, 0.012, -0.21, 5.4),
] as const;

export class WaveClock {
  readonly phase = new Vector4();
  readonly drift = new Vector4();
  timeMs = 0;
  coast?: SeaChart;

  // Derive from displayed time directly. Incrementing a phase loses the
  // answer on rewind. Passing unbounded time to a float jitters late on.
  set(timeMs: number): void {
    this.timeMs = timeMs;
    const t = timeMs * 0.001;
    for (let i = 0; i < SWELL.length; i++) {
      const w = SWELL[i]!;
      this.phase.setComponent(i, (w.start - t * w.omega) % TAU);
    }
    this.drift.set((t * 0.037) % 1, (t * 0.075) % 1, (t * 0.059) % 1, (t * 1.91) % TAU);
  }
}

/** Vertical displacement and slopes of the surface that carries a boat. */
export function sampleWaves(clock: WaveClock, x: number, z: number) {
  // A unit-only snapshot can precede the first terrain frame.
  // With no cell to sample the ship rides the open-water spectrum.
  const chart = clock.coast;
  const wind = chart && chart.width > 0 && chart.height > 0 ? bandsAt(chart, x, z) : undefined;
  let height = 0,
    dx = 0,
    dz = 0;
  for (let i = 0; i < SWELL.length; i++) {
    const w = SWELL[i]!;
    const angle = x * w.kx + z * w.kz + clock.phase.getComponent(i);
    const band = i < 2 ? wind?.long : wind?.short;
    const gain = band?.value ?? 1;
    const slope = w.amplitude * Math.cos(angle) * gain;
    const y = w.amplitude * Math.sin(angle);
    height += y * gain;
    dx += slope * w.kx + y * (band?.dx ?? 0);
    dz += slope * w.kz + y * (band?.dz ?? 0);
  }
  return { height, dx, dz };
}

// Distance to known land in 32nds of a cell, capped just below eight
// cells. Unknown cells are never evidence of a coast. Two chamfer passes
// include diagonal approaches without a search around every fragment.
export function coastDistance({ cells, width, height }: DeGroundData): Uint8Array {
  const n = width * height;
  const d = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const kind = cells[i * 4];
    d[i] = !kind || kind === DE_GROUND_KIND_CODE.water ? 255 : 0;
  }
  for (const dir of [1, -1]) {
    const row = dir * width;
    const first = dir > 0 ? 0 : n - 1;
    for (let i = first; i >= 0 && i < n; i += dir) {
      if (!d[i]) continue;
      const x = i % width;
      let distance = d[i]!;
      if (x !== (dir > 0 ? 0 : width - 1)) distance = Math.min(distance, d[i - dir]! + 32);
      const prev = i - row;
      if (prev >= 0 && prev < n) {
        distance = Math.min(distance, d[prev]! + 32);
        if (x > 0) distance = Math.min(distance, d[prev - 1]! + 45);
        if (x + 1 < width) distance = Math.min(distance, d[prev + 1]! + 45);
      }
      d[i] = distance;
    }
  }
  return d;
}

/** One RGBA texel per map cell. The red channel stores depth. Green
 * carries long waves, blue the shorter chop and alpha the open horizon. */
export interface SeaChart {
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
}

const bearings = [
  [1, 1],
  [1, 0],
  [0, 1],
  [-1, 1],
  [1, -1],
  [-1, 0],
  [0, -1],
  [-1, -1],
] as const;

function ramp(t: number) {
  const u = Math.min(1, t);
  return u * u * (3 - 2 * u);
}

/** Accumulate the uninterrupted fetch from each bearing in a sweep.
 * Water outside the known map is open, just as for the distance field.
 * A land tile cuts off the wind immediately. The longer waves require
 * more room to build than wind chop. No flood fill or work per frame. */
export function seaChart(ground: DeGroundData): SeaChart {
  const { width, height } = ground;
  const depth = coastDistance(ground);
  const data = new Uint8Array(4 * depth.length);
  const run = new Uint8Array(depth.length);
  const horizon = new Uint16Array(depth.length);
  for (const [dx, dz] of bearings) {
    const step = dx + dz * width;
    const cost = dx && dz ? 36 : 26;
    const dir = dz < 0 || (!dz && dx < 0) ? -1 : 1;
    for (let i = dir > 0 ? 0 : depth.length - 1; i >= 0 && i < depth.length; i += dir) {
      if (!depth[i]) {
        run[i] = 0;
        continue;
      }
      const prev = i - step;
      const end =
        prev < 0 || prev >= depth.length || (dx === 1 && i % width === 0) || (dx === -1 && i % width === width - 1);
      const reach = end ? 255 : Math.min(255, run[prev] + cost);
      run[i] = reach;
      horizon[i] += reach;
      if (dx >= 0 && dz >= 0) {
        const weight = dx && dz ? 166 : dx ? 56 : 33;
        const length = (reach - 0.5 * cost) / 232;
        data[4 * i + 1] += Math.round(weight * (0.072 + 0.928 * ramp(length)));
        data[4 * i + 2] += Math.round(weight * (0.22 + 0.78 * ramp(length * 2.87)));
      }
    }
  }
  for (let i = 0; i < depth.length; i++) {
    data[4 * i] = depth[i];
    data[4 * i + 3] = Math.round(horizon[i] / 8);
  }
  return { data, width, height };
}

// Mirror the GPU's linear sampling at cell centres. Derivatives include
// the local amplitude gradient while passing into sheltered water.
function bandsAt(chart: SeaChart, x: number, z: number) {
  const { data, width, height } = chart;
  const i = Math.floor(x - 0.5),
    j = Math.floor(z - 0.5);
  const u = x - 0.5 - i,
    v = z - 0.5 - j;
  const a = Math.max(0, Math.min(i, width - 1)),
    b = Math.max(0, Math.min(i + 1, width - 1));
  const c = Math.max(0, Math.min(j, height - 1)) * width,
    d = Math.max(0, Math.min(j + 1, height - 1)) * width;
  function band(k: number) {
    const nw = data[(a + c) * 4 + k],
      ne = data[(b + c) * 4 + k],
      sw = data[(a + d) * 4 + k],
      se = data[(b + d) * 4 + k];
    const north = nw + u * (ne - nw),
      south = sw + u * (se - sw);
    return {
      value: (north + v * (south - north)) / 255,
      dx: ((1 - v) * (ne - nw) + v * (se - sw)) / 255,
      dz: (south - north) / 255,
    };
  }
  return { long: band(1), short: band(2) };
}
