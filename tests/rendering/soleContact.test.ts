import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';

const humans = (Object.keys(artwork) as ArtworkId[]).filter((id) => artwork[id].rig?.sockets);
describe.each(humans)('%s planted footwear', (id) => {
  it.each([undefined, 'field'] as const)(
    'keeps one drawn sole on the plane through gait and work blends (%s)',
    (detail) => {
      const { geometry, rig } = decodeArtwork(artwork[id], detail, id);
      const atlas = new PoseAtlas(1);
      const { position, joints } = geometry.attributes;
      const feet = [...new Set(geometry.index!.array)].filter(
        (i) => position.getY(i) < 0.063 && Math.abs(position.getX(i)) < 0.245 && Math.abs(position.getZ(i)) < 0.274,
      );
      const p = new Vector3();
      let error = 0;
      for (let i = 0; i < 72; i++) {
        const t = i / 72;
        for (const [moving, acting, clip] of [
          [0, 0, rig!.action],
          [1, 0, rig!.action],
          [0.38, 0, rig!.action],
          [0.53, 0.5, rig!.mine],
          [0, 0.9, rig!.harvest],
        ] as const) {
          atlas.begin();
          atlas.write(1, rig!, t * 0.71, t, moving, 0.94 - t, acting, false, clip);
          let y = Infinity;
          for (const v of feet) {
            p.fromBufferAttribute(position, v);
            atlas.deform(1, p, joints.getX(v), joints.getY(v), joints.getZ(v));
            y = Math.min(y, p.y);
          }
          error = Math.max(error, Math.abs(y));
        }
      }
      expect(error).toBeLessThan(0.0005);
      // Every anchor must survive the distant mesh simplification.
      const drawn = new Set(geometry.index!.array);
      expect(rig!.sole!.length).toBeGreaterThan(1);
      expect(artwork[id].sole?.every((v) => drawn.has(v))).toBe(true);
      if (rig!.ride) {
        atlas.write(1, rig!, 0, 0, 1, 0, 0, true);
        // An actor seated on a mount must keep the authored saddle offset.
        const start = atlas.data.length / 2;
        expect(atlas.data.slice(start, start + rig!.joints * 12)).toEqual(rig!.ride.slice(0, rig!.joints * 12));
      }
      geometry.dispose();
      atlas.dispose();
    },
  );
});

it.each(humans)('%s keeps the same joint transforms at either level of detail', (id) => {
  const near = decodeArtwork(artwork[id]);
  const far = decodeArtwork(artwork[id], 'field');
  const a = new PoseAtlas(),
    b = new PoseAtlas();
  try {
    for (const t of [0, 0.12, 0.196, 0.41, 0.55, 0.652, 0.73, 0.89]) {
      for (const [moving, acting] of [
        [0, 0],
        [0.55, 0.5],
        [1, 0],
      ]) {
        a.write(0, near.rig!, t, t, moving, t, acting, false);
        b.write(0, far.rig!, t, t, moving, t, acting, false);
        expect(b.data).toEqual(a.data);
      }
    }
  } finally {
    near.geometry.dispose();
    far.geometry.dispose();
    a.dispose();
    b.dispose();
  }
});
