import { unitFit } from '../../src/rendering/foundry/modelShape';
import { fitSaddle } from '../../src/rendering/foundry/saddle';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

it.each([undefined, 'field'] as const)(
  'keeps the champion’s colors matte and the cross dark at both distances (%s)',
  (detail) => {
    const { geometry } = decodeArtwork(artwork.champion, detail, 'champion');
    try {
      const { position: p, finish: f, heraldry: h, color: c } = geometry.attributes;
      const face = [...new Set(geometry.index!.array.subarray(0, artwork.champion.detailStart))].filter(
        (i) => p.getX(i) > 0.79 && f.getX(i) === Finish.wood,
      );
      const paint = face.filter((i) => h.getX(i) > 0.95);
      const ink = face.filter((i) => h.getX(i) === 0 && Math.max(c.getX(i), c.getY(i), c.getZ(i)) < 0.075);
      expect(paint.length).toBeGreaterThan(8);
      expect(ink.length).toBeGreaterThan(4);
    } finally {
      geometry.dispose();
    }
  },
);

it.each(['guard', 'pike', 'champion'] as const)('keeps both fitted shoulders, belt and dyed skirt on the %s', (id) => {
  for (const detail of [undefined, 'field'] as const) {
    const { geometry } = decodeArtwork(artwork[id], detail, id);
    try {
      const { position: p, finish: f, heraldry: h } = geometry.attributes;
      const used = [...new Set(geometry.index!.array.subarray(0, artwork[id].detailStart))];
      const belt = id === 'guard' ? 0.986 : id === 'pike' ? 0.844 : 0.881;
      const material = id === 'guard' ? Finish.leather : Finish.metal;
      expect(
        used.filter(
          (i) => Math.abs(p.getY(i) - belt) < 0.045 && f.getX(i) === Finish.leather && Math.abs(p.getX(i)) < 0.211,
        ).length,
      ).toBeGreaterThan(30);
      for (const s of [-1, 1]) {
        const half = used.filter((i) => p.getX(i) * s > 0);
        expect(
          half.filter(
            (i) =>
              p.getX(i) * s > 0.196 &&
              p.getX(i) * s < 0.393 &&
              p.getY(i) > 1.235 &&
              p.getY(i) < 1.47 &&
              f.getX(i) === material,
          ).length,
        ).toBeGreaterThan(33);
        expect(
          half.filter(
            (i) =>
              p.getY(i) < belt - 0.075 &&
              p.getY(i) > belt - 0.322 &&
              p.getZ(i) > 0.071 &&
              h.getX(i) > 0.2 &&
              f.getX(i) === Finish.cloth,
          ).length,
        ).toBeGreaterThan(7);
      }
      if (id === 'pike') {
        // Keep the badge on the brow. No dangling trim across the eyes or nose.
        const badge = used.filter(
          (i) => p.getY(i) > 1.443 && Math.abs(p.getX(i)) < 0.092 && p.getZ(i) > 0.04 && h.getX(i) > 0.2,
        );
        expect(badge.length).toBeGreaterThan(4);
        expect(Math.min(...badge.map((i) => p.getY(i)))).toBeGreaterThan(1.565);
      }
    } finally {
      geometry.dispose();
    }
  }
});

it.each([undefined, 'field'] as const)(
  'lets the champion’s cape move on foot and clears the seat on horseback (%s)',
  (detail) => {
    const { geometry, rig } = decodeArtwork(artwork.champion, detail, 'champion');
    const fit = unitFit('champion', unitVisualProfile('paladin')!);
    const horse = artwork[fit.mount!];
    const seat = horse.saddle!;
    // Keep the full cantle as the clearance envelope even when distant.
    const mount = decodeArtwork(horse, undefined, fit.mount!);
    const atlas = new PoseAtlas(2);
    try {
      const { position: p, finish: f, joints: j } = geometry.attributes;
      const hem = [...new Set(geometry.index!.array)].filter(
        (i) => p.getY(i) < 0.862 && p.getZ(i) < -0.202 && f.getX(i) === Finish.cloth,
      );
      expect(hem.length).toBeGreaterThan(30);
      expect(new Set(hem.flatMap((i) => [j.getX(i), j.getY(i)])).size).toBe(5);
      const back = new Matrix4(),
        pt = new Vector3();
      function sample(t: number) {
        atlas.write(0, rig!, t, t, 1, 0, 0, false);
        atlas.socket(0, rig!, 'back', back).invert();
        let distance = 0;
        for (const i of hem) {
          atlas.deform(0, pt.fromBufferAttribute(p, i), j.getX(i), j.getY(i), j.getZ(i));

          distance += pt.applyMatrix4(back).z;
        }
        return distance / hem.length;
      }
      const walk = Array.from({ length: 48 }, (_, i) => sample(i / 48));
      expect(Math.max(...walk) - Math.min(...walk)).toBeGreaterThan(0.028);
      // Check the entire moving hem against the rear leather arch. In the
      // saddle's frame a point must be above, behind or outside the rim.
      const { position: q, finish: k } = mount.geometry.attributes;
      const rim = [...new Set(mount.geometry.index!.array)].filter(
        (i) =>
          q.getZ(i) < seat.center[2] - 0.15 &&
          q.getZ(i) > seat.center[2] - 0.29 &&
          q.getY(i) > seat.center[1] - 0.11 &&
          k.getX(i) === Finish.leather,
      );
      expect(rim.length).toBeGreaterThan(12);
      const frame = new Matrix4();
      let clearance = Infinity;
      for (let step = 0; step < 48; step++) {
        const t = step / 48;
        for (const lean of [0, 0.5, 1]) {
          atlas.write(0, rig!, t, t, 1, 0, 0, true);
          atlas.write(1, mount.rig!, t, t, 1, 0, 0, false);
          atlas.joint(1, seat.joint, frame).invert();
          frame.multiply(fitSaddle(atlas, 1, seat, artwork.champion.rider!, fit, lean));
          for (const i of hem) {
            atlas.deform(0, pt.fromBufferAttribute(p, i), j.getX(i), j.getY(i), j.getZ(i));
            pt.applyMatrix4(frame);
            for (const r of rim) {
              const gap = Math.max(Math.abs(q.getX(r) - pt.x) - 0.044, pt.y - q.getY(r), q.getZ(r) - pt.z);
              clearance = Math.min(clearance, gap);
            }
          }
        }
      }
      expect(clearance).toBeGreaterThan(0.01);
      expect(sample(0.25)).toBe(walk[12]);
    } finally {
      geometry.dispose();
      mount.geometry.dispose();
      atlas.dispose();
    }
  },
);
