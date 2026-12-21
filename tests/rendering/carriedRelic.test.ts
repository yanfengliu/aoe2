import { Matrix4, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { unitModel } from '../../src/rendering/foundry/modelSelection';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { addOutfit } from '../../src/rendering/foundry/outfit';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { fitSaddle } from '../../src/rendering/foundry/saddle';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

it('lifts the complete brass sphere off the plinth', () => {
  const { geometry } = decodeArtwork(artwork.relic, 'inHand', 'relic');
  try {
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    expect(size.y).toBeCloseTo(.701, 2);
    expect(Math.min(size.x, size.z)).toBeGreaterThan(.49);
    expect(geometry.boundingBox!.min.y).toBeCloseTo(0, 3);
    const faces = geometry.index!;
    const p = geometry.attributes.position;
    expect(new Set(faces.array).size).toBe(p.count);
    expect(Array.from(geometry.attributes.finish.array).every(f => f === Finish.gold)).toBe(true);
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let i = 0; i < faces.count; i += 3) {
      a.fromBufferAttribute(p, faces.getX(i));
      b.fromBufferAttribute(p, faces.getX(i + 1));
      c.fromBufferAttribute(p, faces.getX(i + 2));
      expect(b.sub(a).cross(c.sub(a)).lengthSq()).toBeGreaterThan(0);
    }
  } finally {
    geometry.dispose();
  }
});

it.each(['monk', 'missionary'] as const)('keeps the relic upright in the %s palm through turns and strides', type => {
  const profile = unitVisualProfile(type)!;
  const key = unitModel(type, profile);
  const fit = unitFit(key, profile);
  const horse = fit.mount && artwork[fit.mount];
  const riding = !!horse;
  expect(riding).toBe(type === 'missionary');
  const mount = horse && decodeArtwork(horse);
  const slot = riding ? 1 : 0;
  const { geometry, rig } = decodeArtwork(artwork[key]);
  const atlas = new PoseAtlas(2);
  const batch = new ModelBatch(new Scene(), 'Relic');
  const handles: Matrix4[] = [];
  const calls = vi.spyOn(batch, 'put').mockImplementation((model, m, _color, _light, detail) => {
    if (model !== 'relic') return undefined;
    expect(detail).toBe('inHand');
    handles.push(m.clone());
    return undefined;
  });
  try {
    const hand = rig!.sockets![riding ? 'hand' : 'left'];
    for (const moving of [0, .5, 1]) for (let i = 0; i < 12; i++) {
      const t = i / 12;
      const body = new Matrix4().makeScale(fit.sx, fit.sy, fit.sz);
      if (horse && mount) {
        atlas.write(0, mount.rig!, t, t, moving, 0, 0, false);
        body.makeScale(fit.saddle, fit.saddle, fit.saddle).setPosition(0, 0, fit.along)
          .multiply(fitSaddle(atlas, 0, horse.saddle!, artwork[key].rider!, fit, 0, t));
      }
      for (let heading = 0; heading < 8; heading++) {
        const world = new Matrix4().makeRotationY(heading * Math.PI / 4).setPosition(7, 0, 9).multiply(body);
        atlas.write(slot, rig!, t, t, moving, 0, 0, riding);
        addOutfit(batch, atlas, slot, world, rig!, profile, key, 0xffffff, undefined, i % 2 === 0, 'relic');
        expect(handles).toHaveLength(1);
        const frame = handles.pop()!;
        // Measure support from the posed palm, including the horse's moving saddle.
        const palm = new Vector3().fromArray(hand, 13);
        // The rider's supporting hand also holds the right rein (reinContact.test.ts).
        palm.add(riding ? new Vector3(-.077, -.018, .004) : new Vector3(.082, -.027, 0));
        atlas.deform(slot, palm, hand[0], hand[0], 0);
        palm.applyMatrix4(world);
        const grip = new Vector3().setFromMatrixPosition(frame);
        expect(grip.y).toBeGreaterThan(palm.y);
        const reach = .06 * fit.sy;
        expect(grip.distanceTo(palm)).toBeLessThan(reach);
        expect(grip.y).toBeGreaterThan(1.1 * fit.sy);
        const top = new Vector3(0, .7, 0).applyMatrix4(frame);
        expect(top.y - grip.y).toBeGreaterThan(.37 * fit.sy);
        // Allow the saddle to pitch, but the top must still be over the palm.
        expect(Math.hypot(top.x - palm.x, top.z - palm.z)).toBeLessThan(reach);
        const inverse = world.invert();
        top.applyMatrix4(inverse);
        grip.applyMatrix4(inverse);
        expect(Math.hypot(top.x - grip.x, top.z - grip.z)).toBeLessThan(.03);
        expect(Math.hypot(top.x, top.z)).toBeGreaterThan(.4);
      }
    }
    atlas.write(slot, rig!, 0, 0, 0, 0, 0, riding);
    addOutfit(batch, atlas, slot, new Matrix4(), rig!, profile, key, 0xffffff);
    expect(handles).toHaveLength(0);
  } finally {
    calls.mockRestore();
    batch.dispose();
    atlas.dispose();
    mount?.geometry.dispose();
    geometry.dispose();
  }
});
