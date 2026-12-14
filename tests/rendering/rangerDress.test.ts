import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

it.each(['archer', 'longbow'] as const)('keeps the %s jacket, belt and both sleeves at both distances', (id) => {
  for (const detail of [undefined, 'field'] as const) {
    const { geometry } = decodeArtwork(artwork[id], detail, id);
    try {
      const { position: p, finish: f, heraldry: h } = geometry.attributes;
      const body = [...new Set(geometry.index!.array.subarray(0, artwork[id].detailStart))];
      const within = (a: number, b: number, kind: number) =>
        body.filter((i) => p.getY(i) > a && p.getY(i) < b && f.getX(i) === kind);
      // The default blue owner can hide an undyed patch in the folds.
      // Sample the scarf itself, independently of the much larger sleeve markings.
      if (id === 'archer') {
        const scarf = within(1.347, 1.426, Finish.cloth).filter((i) => Math.abs(p.getX(i)) < 0.14 && p.getZ(i) > 0.11);
        expect(scarf.filter((i) => h.getX(i) > 0.5).length).toBeGreaterThan(10);
      }
      const chest = within(1.04, 1.285, id === 'archer' ? Finish.leather : Finish.cloth);
      expect(chest.filter((i) => Math.abs(p.getX(i)) < 0.195 && p.getZ(i) > 0.05).length).toBeGreaterThan(13);
      expect(within(0.81, 1.03, Finish.leather).length).toBeGreaterThan(35);
      expect(within(1.235, 1.345, Finish.gold).filter((i) => p.getZ(i) > 0.142).length).toBeGreaterThan(5);
      for (const side of [-1, 1]) {
        const shoulder = within(1.24, 1.525, Finish.cloth).filter((i) => side * p.getX(i) > 0.264 && h.getX(i) > 0.21);
        expect(shoulder.length).toBeGreaterThan(10);
        const knee = within(0.38, 0.545, Finish.cloth).filter(
          (i) => p.getX(i) * side > 0 && Math.abs(p.getZ(i)) < 0.113,
        );
        expect(knee.length).toBeGreaterThan(13);
      }
    } finally {
      geometry.dispose();
    }
  }
});

it.each([undefined, 'field'] as const)(
  'swings the longbow cloak independently of the back and reproduces it on seek (%s)',
  (detail) => {
    const { geometry, rig } = decodeArtwork(artwork.longbow, detail, 'longbow');
    const atlas = new PoseAtlas();
    try {
      const { position: p, finish: f, joints: j } = geometry.attributes;
      const perimeter = [...new Set(geometry.index!.array)].filter(
        (i) => p.getY(i) < 0.766 && p.getZ(i) < -0.184 && f.getX(i) === Finish.cloth,
      );
      expect(perimeter.length).toBeGreaterThan(60);
      const hinges = new Set(perimeter.flatMap((i) => [j.getX(i), j.getY(i)]));
      expect(hinges.size).toBe(5);
      const point = new Vector3(),
        back = new Matrix4();
      const measure = (t: number) => {
        atlas.write(0, rig!, t, t, 1, 0, 0, false);
        atlas.socket(0, rig!, 'back', back).invert();
        let depth = 0,
          clearance = Infinity;
        for (const i of perimeter) {
          atlas.deform(0, point.fromBufferAttribute(p, i), j.getX(i), j.getY(i), j.getZ(i));
          clearance = Math.min(clearance, point.y);
          depth += point.applyMatrix4(back).z;
        }
        expect(clearance).toBeGreaterThan(0.42);
        return depth / perimeter.length;
      };
      const poses = Array.from({ length: 24 }, (_, i) => measure(i / 24));
      expect(Math.max(...poses) - Math.min(...poses)).toBeGreaterThan(0.04);
      expect(measure(7 / 24)).toBe(poses[7]);
    } finally {
      atlas.dispose();
      geometry.dispose();
    }
  },
);
