import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

// Accumulate the side-facing area of needles in the highest tenth
// of a tree. Measuring the horizontal part of each triangle's area
// vector avoids favoring any one rotation or counting flat shelves.
function projectCrown(geometry: BufferGeometry, height: number) {
  const { position, finish } = geometry.attributes;
  const index = geometry.index!;
  let area = 0,
    timber = 0,
    high = 0;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2);
    const leaf = finish.getX(a) === Finish.leaf;
    const ay = position.getY(a),
      by = position.getY(b),
      cy = position.getY(c);
    if (leaf) high = Math.max(high, ay, by, cy);
    if ((ay + by + cy) / 3 < height * 0.9) continue;
    const y1 = by - ay,
      y2 = cy - ay;
    const dx = (position.getX(b) - position.getX(a)) * y2 - (position.getX(c) - position.getX(a)) * y1;
    const dz = (position.getZ(b) - position.getZ(a)) * y2 - (position.getZ(c) - position.getZ(a)) * y1;
    const side = (Math.hypot(dx, dz) * 0.5) / (height * height);
    if (leaf) area += side;
    else timber += side;
  }
  return { tip: high / height, needles: area, timber };
}

it.each(['pine', 'fir', 'cedar'] as const)('keeps the %s leader covered at all distances', (id) => {
  const model = artwork[id];
  const levels = [undefined, model.canopy![1], 'close'] as const;
  const budget = [0.0045, 0.02, 0.035];
  for (const [i, level] of levels.entries()) {
    const { geometry } = decodeArtwork(model, level, id);
    try {
      const { tip, needles, timber } = projectCrown(geometry, model.size[1]);
      expect(tip).toBeGreaterThan(level === 'close' ? 0.99 : 0.965);
      expect(needles).toBeGreaterThan(budget[i]!);
      expect(needles).toBeGreaterThan(timber * 6);
    } finally {
      geometry.dispose();
    }
  }
});
