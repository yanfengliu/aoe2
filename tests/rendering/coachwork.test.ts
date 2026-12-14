import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

it('keeps the buckled leather trunk and the hanging cloth clear of both running wheels', () => {
  const data = artwork.warWagon;
  const { geometry } = decodeArtwork(data, undefined, 'warWagon');
  try {
    const [a, b] = data.axles!;
    const center = (a.z + b.z) * 0.5;
    const { finish, position: p, heraldry } = geometry.attributes;
    const trunk = new Set<number>(),
      panels = new Set<string>();
    const pleats = new Set<number>();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        z = p.getZ(i) - center,
        x = p.getX(i) - a.x;
      if (y < 0.825 && z < -0.93) trunk.add(finish.getX(i));
      if (heraldry.getX(i) > 0.1 && y < 1.18) {
        expect(finish.getX(i)).toBe(Finish.cloth);
        panels.add(Math.sign(x) + ',' + Math.sign(z));
        pleats.add(Math.round(Math.abs(x) * 200));
        const r = artwork.cartAxle.size[1] / 2;
        if (Math.abs(x) > 0.49) expect(Math.hypot(Math.abs(z) - 0.602, y - r)).toBeGreaterThan(r);
      }
    }
    expect(panels.size).toBe(4);
    expect(pleats.size).toBeGreaterThan(4);
    for (const type of [Finish.wood, Finish.gold, Finish.metal, Finish.leather]) expect(trunk).toContain(type);
  } finally {
    geometry.dispose();
  }
});

it.each(['warWagon', 'cart'] as const)('fits both iron collars of the %s to the harness', (key) => {
  const data = artwork[key];
  const { geometry } = decodeArtwork(data, undefined, key);
  try {
    const [a, b] = data.axles!,
      { finish, position: p } = geometry.attributes;
    for (const sign of [-1, 1]) {
      let close = 0;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) - a.x,
          z = p.getZ(i) - 0.5 * (a.z + b.z);
        if (
          finish.getX(i) === Finish.metal &&
          Math.abs(x - sign * 0.396) < 0.04 &&
          Math.abs(z - 2.028) < 0.037 &&
          Math.abs(p.getY(i) - 0.887) < 0.048
        )
          close++;
      }
      expect(close).toBeGreaterThanOrEqual(8);
    }
  } finally {
    geometry.dispose();
  }
});
