import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

// Rotate the packed profile through a half turn. A narrow bright face
// becomes a dotted line if the central span is thinner than a pixel.
it.each(['sidearm', 'courtSteel', 'lacquer'] as const)('keeps the middle of %s legible edge on', (key) => {
  for (const detail of [undefined, 'field'] as const) {
    const { geometry } = decodeArtwork(artwork[key], detail, key);
    try {
      const p = geometry.attributes.position,
        ix = geometry.index!.array;
      const points: [number, number][] = [];
      const level = 0.56;
      for (let i = 0; i < ix.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const a = ix[i + j],
            b = ix[i + ((j + 1) % 3)];
          if (p.getY(a) > level === p.getY(b) > level) continue;
          const t = (level - p.getY(a)) / (p.getY(b) - p.getY(a));
          points.push([p.getX(a) + (p.getX(b) - p.getX(a)) * t, p.getZ(a) + (p.getZ(b) - p.getZ(a)) * t]);
        }
      }
      expect(points.length).toBeGreaterThan(2);
      const widths = Array.from({ length: 180 }, (_, i) => {
        const azimuth = (i * Math.PI) / 180;
        const samples = points.map(([x, z]) => Math.cos(azimuth) * x + Math.sin(azimuth) * z);
        return (Math.max(...samples) - Math.min(...samples)) * 56;
      });
      expect(Math.min(...widths)).toBeGreaterThan(1);
      expect(Math.max(...widths)).toBeLessThan(3.3);
    } finally {
      geometry.dispose();
    }
  }
});
