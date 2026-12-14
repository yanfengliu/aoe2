import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

it('keeps the lumber yard inside its plot, with a level earth floor, open rafters and individually roofed slopes', () => {
  const { geometry } = decodeArtwork(artwork.logging, undefined, 'logging');
  try {
    const p = geometry.getAttribute('position'),
      f = geometry.getAttribute('finish'),
      dye = geometry.getAttribute('heraldry');
    let floor = 0,
      paint = 0,
      tiles = 0,
      metal = 0,
      high = 0;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        surface = f.getX(i);
      if (y < 0.075 && surface === Finish.stone) floor++;
      if (dye.getX(i) && surface === Finish.cloth) paint++;
      if (surface === Finish.metal) metal++;
      if (surface === Finish.roof) {
        tiles++;
        if (y > 1.31) high++;
      }
    }
    const [w, , d] = artwork.logging.size;
    expect(floor).toBeGreaterThan(180);
    expect(tiles).toBeGreaterThan(750);
    expect(high).toBeGreaterThan(100);
    expect(metal).toBeGreaterThan(24);
    expect(paint).toBeGreaterThan(70);
    expect(w).toBeCloseTo(2.26, 3);
    expect(d).toBeCloseTo(1.97, 3);
    expect(geometry.index!.count / 3).toBeLessThan(12000);
  } finally {
    geometry.dispose();
  }
});

it('wraps both ends of the cut logs in bark, leaving visible rings across separate trunks', () => {
  const { geometry } = decodeArtwork(artwork.logging, undefined, 'logging');
  try {
    const p = geometry.getAttribute('position'),
      f = geometry.getAttribute('finish'),
      c = geometry.getAttribute('color');
    const bark = new Set<number>(),
      left = new Set<number>(),
      right = new Set<number>();
    let chips = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) < 0.371 || p.getY(i) > 0.664) continue;
      const x = p.getX(i);
      // Bark on a felled trunk runs along X. A living tree's vertical
      // bark would also apply the forest-edge shading to the woodpile.
      if (f.getX(i) === Finish.bark) throw new Error('Upright tree shading on a log');
      if (x < 0.31 && p.getY(i) > 0.112 && f.getX(i) === Finish.wood && c.getX(i) < 0.26)
        bark.add(Math.round(c.getX(i) * 255));
      if (f.getX(i) !== Finish.wood || c.getX(i) < 0.45) continue;
      if (p.getY(i) < 0.094) chips++;
      if (x < -0.7) left.add(Math.round(c.getX(i) * 255));
      if (x > 0.1) right.add(Math.round(c.getX(i) * 255));
    }
    expect(bark.size).toBeGreaterThan(3);
    expect(left.size).toBeGreaterThan(3);
    expect(right.size).toBeGreaterThan(3);
    expect(chips).toBeGreaterThan(50);
  } finally {
    geometry.dispose();
  }
});
