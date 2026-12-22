import { describe, expect, it } from 'vitest';
import {
  deGroundDetailBytes,
  deGroundMacroBytes,
  pastureWarp,
  DE_GROUND_DETAIL_SPAN,
  DE_GROUND_MACRO_SPAN,
  DE_GROUND_MACRO_SIZE as tiles,
  DE_GROUND_DETAIL_SIZE as size,
  DE_GROUND_LAYERS,
} from '../../src/rendering/voxel/aoeDeGroundDetail';

describe.each(['grass', 'hill', 'forest'] as const)('%s cover', (layer) => {
  const texels = deGroundDetailBytes();
  const start = DE_GROUND_LAYERS.indexOf(layer) * size * size;
  function green(x: number, y: number): number {
    const i = ((x + size) % size) + ((y + size) % size) * size;
    return texels[4 * (start + i) + 1]!;
  }

  it('has narrow highlights along individual blades or needles', () => {
    let blades = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // A long highlight carries through three samples. It falls away
        // across the blade. Round dots and pixel noise rarely pass both.
        for (const [u, v] of [
          [1, 0],
          [0, 1],
          [1, -1],
          [1, 1],
        ] as const) {
          const length = Math.min(green(x, y), green(x + u, y + v), green(x - u, y - v));
          const sides = (green(x + v, y - u) + green(x - v, y + u)) * 0.5;
          if (length - sides > (layer === 'forest' ? 7 : 12)) {
            blades++;
            break;
          }
        }
      }
    }
    expect(blades / (size * size)).toBeGreaterThan(layer === 'forest' ? 0.01 : 0.02);
  });

  if (layer !== 'forest') {
    it('keeps strong contrast in blades and weak contrast across each repeating patch', () => {
      // A texture covers four world tiles. Half-tile patches that are brighter
      // everywhere they recur can be seen from the normal play camera.
      const span = size / (DE_GROUND_DETAIL_SPAN * 2);
      const values: number[] = [];
      let square = 0;
      for (let y = 0; y < size; y += span) {
        for (let x = 0; x < size; x += span) {
          let sum = 0;
          for (let j = y; j < y + span; j++) {
            for (let i = x; i < x + span; i++) {
              const value = green(i, j);
              sum += value;
              square += value * value;
            }
          }
          values.push(sum / (span * span));
        }
      }
      const mean = values.reduce((a, b) => a + b) / values.length;
      const broad = Math.sqrt(values.reduce((v, a) => v + (a - mean) ** 2, 0) / values.length);
      const local = Math.sqrt(square / (size * size) - mean ** 2);
      expect(local, 'small blades retain a range of tones').toBeGreaterThan(11);
      expect(broad, 'visible repeat of field-scale patches').toBeLessThan(4);
    });
  }

  it('tiles without a bright or dark join', () => {
    let edges = 0,
      all = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = Math.abs(green(x, y) - green(x - 1, y));
        const dy = Math.abs(green(x, y) - green(x, y - 1));
        all += dx + dy;
        if (x === 0) edges += dx;
        if (y === 0) edges += dy;
      }
    }
    expect((edges * size) / all).toBeGreaterThan(0.75);
    expect((edges * size) / all).toBeLessThan(1.25);
  });
});

it('worn earth has relief between pebbles and a few raised stones', () => {
  const texels = deGroundDetailBytes();
  const start = DE_GROUND_LAYERS.indexOf('dirt') * size * size;
  const heights = Array.from({ length: size * size }, (_, i) => texels[4 * (start + i) + 3]!);
  const sorted = heights.sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.floor(p * sorted.length)]!;
  expect(q(0.75) - q(0.25)).toBeGreaterThan(11);
  expect(q(0.999) - q(0.95)).toBeGreaterThan(36);
});

// Within one bilinear cell the derivative in x interpolates between
// the upper and lower edges. The derivative in y interpolates between
// the two sides. Their combined norm therefore peaks at a corner.
it('keeps every grass and hill sample from folding or stretching beyond twice its scale', () => {
  const data = deGroundMacroBytes();
  const gain = (DE_GROUND_DETAIL_SPAN * tiles) / (255 * DE_GROUND_MACRO_SPAN);
  function drift(u: number, v: number) {
    const at = ((u % tiles) + (v % tiles) * tiles) * 4;
    return [0, 1].map(c => gain * (
      data[at + c]! * pastureWarp.broad + data[at + c + 2]! * pastureWarp.fine
    ));
  }
  function distanceSq(a: number[], b: number[]) {
    return (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2;
  }
  let peak = 0;
  for (let v = 0; v < tiles; v++) {
    for (let u = 0; u < tiles; u++) {
      const a = drift(u, v), b = drift(u + 1, v);
      const c = drift(u, v + 1), d = drift(u + 1, v + 1);
      const dx = Math.max(distanceSq(a, b), distanceSq(c, d));
      const dy = Math.max(distanceSq(a, c), distanceSq(b, d));
      peak = Math.max(peak, dx + dy);
    }
  }
  // A displacement Jacobian of norm below 1/2 cannot cancel more than
  // half of any direction in the undistorted surface.
  // The broad bend has orthogonal axes, with derivative bounded by
  // amplitude times angular rate. Add the worst case to the local drift.
  const broad = pastureWarp.reach * pastureWarp.rate;
  expect(Math.sqrt(peak) + broad).toBeLessThan(0.5);
});
