import { Matrix4, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { unitModel } from '../../src/rendering/foundry/modelSelection';
import { addOutfit } from '../../src/rendering/foundry/outfit';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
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

it.each(['monk', 'missionary'] as const)('keeps the relic upright in the %s palm while moving', type => {
  const profile = unitVisualProfile(type)!;
  const key = unitModel(type, profile);
  const riding = type === 'missionary';
  const { geometry, rig } = decodeArtwork(artwork[key]);
  const atlas = new PoseAtlas();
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
      atlas.write(0, rig!, t, t, moving, 0, 0, riding);
      addOutfit(batch, atlas, 0, new Matrix4(), rig!, profile, key, 0xffffff, undefined, i % 2 === 0, 'relic');
      expect(handles).toHaveLength(1);
      const frame = handles.pop()!;
      const palm = new Vector3(hand[13] + (riding ? -.078 : .082), hand[14] - .027, hand[15])
        .applyMatrix4(atlas.joint(0, hand[0], new Matrix4()));
      const grip = new Vector3().setFromMatrixPosition(frame);
      expect(grip.distanceTo(palm)).toBeLessThan(.06);
      expect(grip.y).toBeGreaterThan(1.1);
      const top = new Vector3(0, .7, 0).applyMatrix4(frame);
      expect(top.y - grip.y).toBeGreaterThan(.37);
      expect(Math.hypot(top.x - grip.x, top.z - grip.z)).toBeLessThan(.03);
      expect(Math.hypot(top.x, top.z)).toBeGreaterThan(.4);
    }
    atlas.write(0, rig!, 0, 0, 0, 0, 0, riding);
    addOutfit(batch, atlas, 0, new Matrix4(), rig!, profile, key, 0xffffff);
    expect(handles).toHaveLength(0);
  } finally {
    calls.mockRestore();
    batch.dispose();
    atlas.dispose();
    geometry.dispose();
  }
});
