import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

for (const id of ['knight', 'veteran', 'templar'] as const) {
  it.each([undefined, 'field'] as const)(
    id + ' wears fitted layers in team cloth, steel and leather (%s)',
    (detail) => {
      const { geometry } = decodeArtwork(artwork[id], detail, id);
      try {
        const { position: p, heraldry: h, finish: f } = geometry.attributes;
        const base = [...new Set(geometry.index!.array.subarray(0, artwork[id].detailStart))];
        const steel = base.filter((i) => f.getX(i) === Finish.metal);
        const cloth = base.filter((i) => f.getX(i) === Finish.cloth && h.getX(i) > 0);
        const belt = base.filter((i) => f.getX(i) === Finish.leather && p.getY(i) > 0.865 && p.getY(i) < 1.145);
        expect(steel.filter((i) => h.getX(i) > 0)).toHaveLength(0);
        for (const side of [-1, 1]) {
          expect(steel.filter((i) => p.getX(i) * side > 0.28 && p.getY(i) > 1.1).length).toBeGreaterThan(48);
          expect(steel.filter((i) => p.getX(i) * side > 0 && p.getY(i) < 0.55).length).toBeGreaterThan(32);
          expect(cloth.filter((i) => p.getZ(i) * side > 0.092).length).toBeGreaterThan(35);
          expect(belt.filter((i) => p.getZ(i) * side > 0.096).length).toBeGreaterThan(10);
        }
        expect(base.filter((i) => f.getX(i) === Finish.gold && p.getY(i) < 1.4).length).toBeGreaterThan(8);
      } finally {
        geometry.dispose();
      }
    },
  );
}
