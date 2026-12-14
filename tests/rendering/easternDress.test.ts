import { Color, Matrix4, Ray, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { unitModel } from '../../src/rendering/foundry/modelSelection';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

it.each([
  ['crossbowman', 'marksman', Finish.leather],
  ['arbalest', 'arbalest', Finish.metal],
  ['chu-ko-nu', 'chuKoNu', Finish.cloth],
  ['elite-chu-ko-nu', 'chuKoNu', Finish.cloth],
  ['samurai', 'samurai', Finish.metal],
  ['elite-samurai', 'samurai', Finish.metal],
  ['conquistador', 'conquistador', Finish.metal],
  ['elite-conquistador', 'conquistador', Finish.metal],
] as const)('fits a distinct hat to the %s without blocking either eye', (type, id, finish) => {
  const profile = unitVisualProfile(type)!;
  expect(unitModel(type, profile)).toBe(id);
  for (const detail of [undefined, 'field'] as const) {
    const { geometry, rig } = decodeArtwork(artwork[id], detail, id);
    try {
      const { position: p, finish: f, joints: j, color: c } = geometry.attributes;
      const ix = geometry.index!.array;
      const head = rig!.sockets!.head[0];
      const cap = [...new Set(ix.subarray(0, artwork[id].detailStart))].filter(
        (i) => j.getX(i) === head && f.getX(i) === finish && p.getY(i) > 1.52,
      );
      expect(cap.length).toBeGreaterThan(30);
      const hue = new Color();
      const sample = new Vector3(),
        a = new Vector3(),
        b = new Vector3(),
        d = new Vector3();
      for (const side of [1, -1]) {
        const pupil = new Vector3();
        let count = 0;
        for (let i = 0; i < p.count; i++) {
          if (j.getX(i) === head && p.getX(i) * side > 0 && hue.fromBufferAttribute(c, i).getHex() === 0x150e0b) {
            pupil.add(sample.fromBufferAttribute(p, i));
            count++;
          }
        }
        expect(count).toBeGreaterThan(2);
        pupil.divideScalar(count);
        for (const slope of [0, 0.15]) {
          const ray = new Ray(pupil, new Vector3(0, slope, 1).normalize());
          let hits = 0;
          for (let i = 0; i < artwork[id].detailStart!; i += 3) {
            if (j.getX(ix[i]) !== head) continue;
            if (
              ray.intersectTriangle(
                a.fromBufferAttribute(p, ix[i]),
                b.fromBufferAttribute(p, ix[i + 1]),
                d.fromBufferAttribute(p, ix[i + 2]),
                false,
                sample,
              )
            )
              hits++;
          }
          expect(hits).toBe(0);
        }
      }
    } finally {
      geometry.dispose();
    }
  }
});

it.each([undefined, 'field'] as const)(
  'anchors the samurai banner but lets its embroidered edge bend on every stride (%s)',
  (detail) => {
    const { geometry, rig } = decodeArtwork(artwork.samurai, detail, 'samurai');
    const atlas = new PoseAtlas();
    try {
      const { position: p, finish: f, joints: j, color: c, heraldry: h } = geometry.attributes;
      const banner = [...new Set(geometry.index!.array)].filter(
        (i) => p.getZ(i) < -0.195 && p.getY(i) > 1.48 && f.getX(i) === Finish.cloth,
      );
      // Folds shade the thread at bake time. Compare chromaticity so
      // ivory remains distinct from the gold border and dyed cloth.
      const crest = banner.filter((i) => {
        const r = c.getX(i),
          green = c.getY(i),
          blue = c.getZ(i);
        return r > 0.65 && green / r > 0.91 && green / r < 1 && blue / r > 0.68 && blue / r < 0.83;
      });
      expect(crest.length).toBeGreaterThan(42);
      for (const side of [0.335, 0.502, 0.666]) {
        const badge = crest.filter((i) => Math.abs(j.getZ(i) - side) < 0.02);
        expect(badge.length).toBeGreaterThanOrEqual(6);
      }
      expect(crest.every((i) => h.getX(i) === 0)).toBe(true);
      expect(banner.filter((i) => h.getX(i) > 0.89).length).toBeGreaterThan(15);
      const fly = banner.filter((i) => p.getX(i) > 0.436);
      const root = banner.filter((i) => p.getX(i) > 0.122 && p.getX(i) < 0.165 && j.getZ(i) === 0);
      expect(fly.length).toBeGreaterThan(8);
      expect(root.length).toBeGreaterThan(8);
      const frame = new Matrix4(),
        position = new Vector3();
      function displacement(t: number, indices: number[]) {
        atlas.write(0, rig!, t, t, 1, 0, 0, false);
        atlas.joint(0, j.getX(root[0]), frame).invert();
        let far = 0;
        for (const i of indices) {
          atlas.deform(0, position.fromBufferAttribute(p, i), j.getX(i), j.getY(i), j.getZ(i));
          position.applyMatrix4(frame);
          far = Math.max(far, Math.abs(position.z - p.getZ(i)));
        }
        return far;
      }
      expect(displacement(0.25, root)).toBeLessThan(0.006);
      const wave = Array.from({ length: 24 }, (_, i) => displacement(i / 24, fly));
      expect(Math.max(...wave) - Math.min(...wave)).toBeGreaterThan(0.024);
      expect(displacement(0.25, fly)).toBe(wave[6]);
    } finally {
      atlas.dispose();
      geometry.dispose();
    }
  },
);
