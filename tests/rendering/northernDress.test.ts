import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { unitModel } from '../../src/rendering/foundry/modelSelection';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

it.each([
  ['militia', 'swordsman', Finish.leather],
  ['throwing-axeman', 'swordsman', Finish.leather],
  ['huskarl', 'huskarl', Finish.metal],
  ['woad-raider', 'woad', Finish.cloth],
  ['berserk', 'berserker', Finish.fur],
] as const)('gives the %s a fitted %s coat with a distinct shoulder material', (type, id, material) => {
  expect(unitModel(type, unitVisualProfile(type)!)).toBe(id);
  for (const detail of [undefined, 'field'] as const) {
    const { geometry } = decodeArtwork(artwork[id], detail, id);
    try {
      const { position: p, finish: f, heraldry: h } = geometry.attributes;
      const body = [...new Set(geometry.index!.array.subarray(0, artwork[id].detailStart))];
      expect(
        body.filter((i) => p.getY(i) > 1.05 && Math.abs(p.getX(i)) < 0.268 && f.getX(i) === material).length,
      ).toBeGreaterThan(101);
      expect(
        body.filter((i) => p.getY(i) > 1.09 && p.getZ(i) > 0.08 && f.getX(i) === Finish.gold).length,
      ).toBeGreaterThan(17);
      for (const sign of [-1, 1]) {
        const atHem = body.filter(
          (i) =>
            p.getY(i) < 0.845 &&
            p.getY(i) > 0.51 &&
            p.getZ(i) * sign > 0.089 &&
            f.getX(i) === Finish.cloth &&
            h.getX(i) > 0.25,
        );
        expect(atHem.length).toBeGreaterThan(25);
      }
    } finally {
      geometry.dispose();
    }
  }
});
