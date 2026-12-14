import { expect, it } from 'vitest';
import {
  DE_GROUND_DETAIL_SIZE as size,
  DE_GROUND_LAYERS,
  deGroundDetailBytes,
} from '../../src/rendering/voxel/aoeDeGroundDetail';

// Follow a vertical cut in the same sRGB layer sampled at the edge
// of the board. Padding above and below keeps adjacent mip levels clean.
function section() {
  const layer = DE_GROUND_LAYERS.findIndex((name) => String(name) === 'bank');
  expect(layer).toBeGreaterThan(-1);
  const image = deGroundDetailBytes();
  return (x: number, depth: number, channel: number) => {
    const y = Math.floor((0.125 + 0.75 * depth) * size);
    return image[((layer * size + y) * size + x) * 4 + channel]!;
  };
}
const span = Array.from({ length: size }, (_, x) => x);
const mean = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length;

it('keeps a shallow irregular turf lip above the exposed earth, including the padding', () => {
  const at = section();
  for (const depth of [-0.09, 0]) expect(Math.min(...span.map((x) => at(x, depth, 3)))).toBeGreaterThan(234);
  for (const depth of [0.23, 1, 1.11]) expect(Math.max(...span.map((x) => at(x, depth, 3)))).toBeLessThan(8);
  const lip = span.map((x) => at(x, 0.084, 3));
  expect(lip.filter((t) => t > 188).length).toBeGreaterThan(20);
  expect(lip.filter((t) => t < 67).length).toBeGreaterThan(20);
});

it('exposes granular warm soil above cooler layered stone with no bright seam at the repeat', () => {
  const at = section();
  const warmth = (d: number) => mean(span.map((x) => at(x, d, 0) - at(x, d, 2)));
  expect(warmth(0.31)).toBeGreaterThan(38);
  expect(warmth(0.31) - warmth(0.86)).toBeGreaterThan(23);
  const rows = Array.from({ length: 132 }, (_, y) => 0.2 + y / 180);
  const variations = span.map((x) => mean(rows.map((d) => Math.abs(at(x, d, 1) - at((x + 1) % size, d, 1)))));
  expect(mean(variations)).toBeGreaterThan(7);
  expect(variations[size - 1]).toBeLessThan(1.75 * mean(variations));
  const dark = span.map((x) => Math.min(...rows.map((d) => at(x, d, 1))));
  expect(mean(dark)).toBeLessThan(mean(span.map((x) => at(x, 0.27, 1))) * 0.6);
});
