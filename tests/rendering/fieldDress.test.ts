import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { unitModel } from '../../src/rendering/foundry/modelSelection';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

it.each([
  ['jaguar-warrior', 'warrior'],
  ['elite-jaguar-warrior', 'warrior'],
  ['eagle-warrior', 'warrior'],
  ['hand-cannoneer', 'janissary'],
  ['janissary', 'janissary'],
  ['elite-janissary', 'janissary'],
] as const)('gives %s its own regional dress', (type, id) => {
  expect(unitModel(type, unitVisualProfile(type)!)).toBe(id);
});

for (const id of ['warrior', 'janissary'] as const) {
  it.each([undefined, 'field'] as const)(
    '%s detail keeps the belt, cuffs, leg bindings and collar for ' + id,
    (detail) => {
      const { geometry } = decodeArtwork(artwork[id], detail, id);
      try {
        const { position: p, finish: f, heraldry: h } = geometry.attributes;
        const base = [...new Set(geometry.index!.array.subarray(0, artwork[id].detailStart))];
        const metal = base.filter((i) => f.getX(i) === Finish.gold);
        expect(metal.length).toBeGreaterThan(65);
        expect(metal.some((i) => h.getX(i) > 0)).toBe(false);
        for (const side of [-1, 1]) {
          expect(
            base.filter((i) => f.getX(i) === Finish.cloth && p.getX(i) * side > 0.28 && h.getX(i) > 0).length,
          ).toBeGreaterThan(27);
          expect(
            base.filter(
              (i) => f.getX(i) === Finish.leather && p.getZ(i) * side > 0.1 && p.getY(i) > 0.91 && p.getY(i) < 1.04,
            ).length,
          ).toBeGreaterThan(15);
        }
        if (id === 'warrior') {
          expect(base.filter((i) => f.getX(i) === Finish.skin && p.getY(i) < 0.6).length).toBeGreaterThan(70);
          expect(metal.filter((i) => p.getY(i) > 1.2 && p.getZ(i) > 0.1).length).toBeGreaterThan(24);
        } else {
          const skirt = base.filter((i) => f.getX(i) === Finish.cloth && h.getX(i) > 0.4 && p.getY(i) < 0.68);
          expect(skirt.filter((i) => p.getZ(i) > 0.16).length).toBeGreaterThan(12);
          expect(skirt.filter((i) => p.getZ(i) < -0.16).length).toBeGreaterThan(12);
          expect(metal.filter((i) => p.getY(i) > 1.06 && p.getZ(i) > 0.118).length).toBeGreaterThan(35);
        }
      } finally {
        geometry.dispose();
      }
    },
  );
}
