import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

it('keeps the mine on its earth plot with a separate tiled entrance and visible team colors', () => {
  const { geometry } = decodeArtwork(artwork.mining, undefined, 'mining');
  try {
    const p = geometry.getAttribute('position'),
      f = geometry.getAttribute('finish'),
      dye = geometry.getAttribute('heraldry');
    let floor = 0,
      tiles = 0,
      paint = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0.075 && f.getX(i) === Finish.stone) floor++;
      if (p.getX(i) < 0 && f.getX(i) === Finish.roof) tiles++;
      if (dye.getX(i) > 0 && f.getX(i) === Finish.cloth) paint++;
    }
    const [w, h, d] = artwork.mining.size;
    expect(floor).toBeGreaterThan(180);
    expect(tiles).toBeGreaterThan(345);
    expect(paint).toBeGreaterThan(70);
    expect(w).toBeCloseTo(2.14, 3);
    expect(d).toBeCloseTo(1.94, 3);
    expect(h).toBeLessThan(1.951);
    expect(geometry.index!.count / 3).toBeLessThan(12000);
  } finally {
    geometry.dispose();
  }
});
it('shows ore in both the lowered barrow and the lifted bucket, with the winding gear above', () => {
  const { geometry } = decodeArtwork(artwork.mining, undefined, 'mining');
  try {
    const p = geometry.getAttribute('position'),
      f = geometry.getAttribute('finish'),
      dye = geometry.getAttribute('heraldry');
    let wheel = 0,
      cord = 0,
      barrow = 0,
      bucket = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        surface = f.getX(i);
      if (x > 0.15 && y > 1.09 && z > 0.12) {
        if (surface === Finish.metal) wheel++;
        if (surface === Finish.cloth && !dye.getX(i)) cord++;
      }
      if (surface !== Finish.gold || z < 0.25) continue;
      if (x < 0.08 && y > 0.24 && y < 0.55) barrow++;
      if (x > 0.32 && y > 0.55 && y < 0.89) bucket++;
    }
    expect(wheel).toBeGreaterThan(60);
    expect(cord).toBeGreaterThan(64);
    expect(barrow).toBeGreaterThan(12);
    expect(bucket).toBeGreaterThan(12);
  } finally {
    geometry.dispose();
  }
});
