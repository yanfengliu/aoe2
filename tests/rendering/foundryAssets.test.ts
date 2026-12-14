import { describe, expect, it } from 'vitest';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { axleModel } from '../../src/rendering/foundry/rolling';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';

describe('3d-maker mesh library', () => {
  it('has distinct geometry for the opening scene, production and wildlife', () => {
    const models = ['town', 'cottage', 'mill', 'chapel', 'forge', 'stable', 'market', 'keep',
      'villager', 'guard', 'knight', 'archer', 'horse', 'sheep', 'deer', 'boar', 'wolf',
      'gold', 'limestone', 'oak', 'pine', 'birch', 'berries'] as const;
    const shapes = new Set(models.map((id) => artwork[id].points));
    expect(shapes.size).toBe(models.length);
  });

  it('decodes every finite, grounded, colored triangle mesh with bounded detail', () => {
    for (const [id, data] of Object.entries(artwork)) {
      const { geometry } = decodeArtwork(data);
      const positions = geometry.getAttribute('position');
      expect(geometry.getAttribute('color').count, id).toBe(positions.count);
      const ambient = geometry.getAttribute('ambient');
      expect(ambient?.count, id).toBe(positions.count);
      expect(ambient.normalized, id).toBe(true);
      expect(ambient.array.every(t => t >= 96 && t <= 255), id).toBe(true);
      if (['town', 'cottage', 'keep', 'guard', 'oak', 'gold'].includes(id)) {
        expect(new Set(ambient.array).size, id).toBeGreaterThan(10);
      }
      const indices = geometry.index!;
      expect(indices.count % 3, id).toBe(0);
      expect(indices.count / 3, id).toBeGreaterThan(12);
      expect(indices.count / 3, id).toBeLessThan(12000);
      expect(indices.array.every(index => index < positions.count), id).toBe(true);
      expect(positions.array.every(Number.isFinite), id).toBe(true);
      geometry.computeBoundingBox();
      // Check the assembled vehicle. Its bed should clear the road and
      // intersect each wheel pair above the ground in the shared frame.
      const body = geometry.boundingBox!;
      if (data.axles) {
        expect(data.axles, id).toHaveLength(2);
        expect(body.min.y, id).toBeGreaterThan(0);
        let triangles = indices.count / 3;
        for (const [index, offset] of data.axles.entries()) {
          const { geometry: wheels } = decodeArtwork(artwork[axleModel(id as ArtworkId, index)]);
          wheels.translate(offset.x, 0, offset.z);
          wheels.computeBoundingBox();
          const pair = wheels.boundingBox!;
          expect(pair.min.y, id).toBeCloseTo(0, 2);
          expect(pair.intersectsBox(body), id).toBe(true);
          triangles += wheels.index!.count / 3;
          wheels.dispose();
        }
        expect(triangles, id).toBeLessThan(12000);
      } else expect(body.min.y, id).toBeCloseTo(0, 2);
      expect(geometry.boundingBox!.max.y, id).toBeGreaterThan(0);
      expect(geometry.getAttribute('color').array.some(c => c > 0.01), id).toBe(true);
      geometry.dispose();
    }
  });

  it('contains real motion samples for all the articulated bodies', () => {
    for (const id of ['villager', 'guard', 'knight', 'horse', 'sheep', 'wolf', 'deer', 'boar', 'camel', 'elephant'] as const) {
      const { rig } = decodeArtwork(artwork[id]);
      expect(rig, id).toBeDefined();
      expect(rig!.joints, id).toBeGreaterThan(8);
      expect(rig!.joints, id).toBeLessThanOrEqual(32);
      expect(rig!.walk.length % (12 * rig!.joints), id).toBe(0);
      expect(rig!.idle.length % (12 * rig!.joints), id).toBe(0);
      const stride = 12 * rig!.joints;
      expect(rig!.walk.length / stride, id).toBeGreaterThanOrEqual(8);
      expect(rig!.walk.slice(0, stride), id).not.toEqual(rig!.walk.slice(stride, 2 * stride));
    }
  });
});
