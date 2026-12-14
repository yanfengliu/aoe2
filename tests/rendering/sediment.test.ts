import { expect, it } from 'vitest';
import {
  DE_GROUND_DETAIL_SIZE as size,
  DE_GROUND_LAYERS,
  deGroundDetailBytes,
} from '../../src/rendering/voxel/aoeDeGroundDetail';

it('has sparse raised shingle with continuous crowns, a range of stone colours and low sand in between', () => {
  const start = DE_GROUND_LAYERS.indexOf('sand') * size * size * 4;
  const bytes = deGroundDetailBytes();
  const offset = (x: number, y: number) => start + ((y % size) * size + (x % size)) * 4;
  let raised = 0;
  let crowns = 0;
  let silt = 0;
  const colours = new Set<number>();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = offset(x, y);
      if (bytes[i + 3]! < 90) silt++;
      if (bytes[i + 3]! < 160) continue;
      raised++;
      colours.add(Math.floor(bytes[i + 1]! / 16));
      if (bytes[offset(x + 1, y) + 3]! >= 160 && bytes[offset(x, y + 1) + 3]! >= 160) crowns++;
    }
  }
  expect(raised).toBeGreaterThan(size * size * 0.012);
  expect(silt).toBeGreaterThan(size * size * 0.65);
  expect(crowns).toBeGreaterThan(raised * 0.35);
  expect(colours.size).toBeGreaterThan(5);
});
