import { Matrix4, Scene } from 'three';
import { expect, it, vi } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { unitModel } from '../../src/rendering/foundry/modelSelection';
import { addOutfit } from '../../src/rendering/foundry/outfit';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

it.each([
  ['skirmisher', 'lancer', Finish.leather],
  ['elite-skirmisher', 'lancer', Finish.leather],
  ['knight', 'horseman', Finish.metal],
  ['light-cavalry', 'rider', Finish.metal],
  ['camel', 'camelRider', Finish.leather],
] as const)('keeps the %s outfit distinct in the saddle and on foot', (type, id, material) => {
  const profile = unitVisualProfile(type)!;
  expect(unitModel(type, profile)).toBe(id);
  const mounted = profile.mount !== 'none';
  for (const detail of [undefined, 'field'] as const) {
    const { geometry, rig } = decodeArtwork(artwork[id], detail, id);
    const atlas = new PoseAtlas();
    const batch = new ModelBatch(new Scene(), 'Outfit');
    const submit = vi.spyOn(batch, 'put').mockImplementation(() => undefined);
    try {
      const { position: p, finish: f, heraldry: h, joints: j } = geometry.attributes;
      const vertices = [...new Set(geometry.index!.array.subarray(0, artwork[id].detailStart))];
      const chest = vertices.filter(
        (i) => p.getY(i) > 1.08 && p.getY(i) < 1.373 && Math.abs(p.getX(i)) < 0.21 && p.getZ(i) > 0.086,
      );
      const coat = chest.filter((i) => f.getX(i) === material);
      expect(coat.length).toBeGreaterThan(24);
      // Require coverage across the chest, including both sides of the strap.
      expect(Math.min(...coat.map((i) => p.getX(i)))).toBeLessThan(-0.15);
      expect(Math.max(...coat.map((i) => p.getX(i)))).toBeGreaterThan(0.15);
      expect(!!rig!.ride).toBe(mounted);
      if (!mounted) {
        const band = vertices.filter(
          (i) => j.getX(i) === rig!.sockets!.head[0] && h.getX(i) > 0.46 && p.getZ(i) > 0.045,
        );
        expect(band.length).toBeGreaterThan(9);
        expect(Math.min(...band.map((i) => p.getY(i)))).toBeGreaterThan(1.589);
      }
      for (const t of [0.17, 0.47, 0.93]) {
        submit.mockClear();
        atlas.write(0, rig!, t, t, 1, t, 0, mounted);
        addOutfit(batch, atlas, 0, new Matrix4(), rig!, profile, id, 0xffffff, undefined, !!detail);
        const worn = submit.mock.calls.map(([part]) => part);
        expect(worn.filter((part) => part === 'roundel')).toHaveLength(mounted ? 0 : 1);
        expect(worn.filter((part) => part === 'desertWrap')).toHaveLength(type === 'camel' ? 1 : 0);
        expect(worn.filter((part) => part === 'pennant')).toHaveLength(type === 'elite-skirmisher' ? 1 : 0);
      }
    } finally {
      submit.mockRestore();
      batch.dispose();
      atlas.dispose();
      geometry.dispose();
    }
  }
});
