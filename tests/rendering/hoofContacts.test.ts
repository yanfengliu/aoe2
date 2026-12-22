import { InstancedBufferAttribute, type InstancedMesh, Matrix4, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { GroundContacts } from '../../src/rendering/foundry/GroundContacts';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';

const kinds = ['horse', 'dray', 'elephant', 'camel', 'boar', 'deer', 'sheep', 'wolf'] as const;
const joint = new Matrix4(), point = new Vector3(), stamp = new Matrix4();

it.each(kinds)('%s has four distinct supports at both detail levels', key => {
  for (const detail of [undefined, 'field'] as const) {
    const { geometry, rig } = decodeArtwork(artwork[key], detail, key);
    try {
      const pads = rig?.feet ?? [];
      expect(pads).toHaveLength(4);
      expect(new Set(pads.map(p => p.joint)).size).toBe(4);
      expect(new Set(pads.map(p => Math.sign(p.x) + 2 * Math.sign(p.z))).size).toBe(4);
      expect(pads.every(p => p.y >= 0 && p.y <= .01)).toBe(true);
    } finally {
      geometry.dispose();
    }
  }
});

it.each(['horse', 'boar'] as const)('ties every %s contact to the foot pose, fading out on lift', key => {
  const { geometry, rig } = decodeArtwork(artwork[key], undefined, key);
  const scene = new Scene(), contacts = new GroundContacts(scene), atlas = new PoseAtlas();
  const scale = .34, floor = .18;
  let lightest = 1, deepest = 0;
  try {
    for (let frame = 0; frame < 32; frame++) {
      const angle = frame / 32 * 2 * Math.PI;
      const world = new Matrix4().makeRotationY(angle).scale(new Vector3(scale, scale, scale))
        .setPosition(5 + frame * .07, floor, 6);
      atlas.write(0, rig!, .2, frame / 32, 1, 0, 0, false);
      contacts.begin(true, 1);
      contacts.feet(world, rig!, atlas, 0, floor, angle);
      contacts.end();
      const mesh = scene.getObjectByName('Foundry contacts') as InstancedMesh;
      expect(mesh.count).toBe(4);
      const tones = mesh.geometry.getAttribute('color') as InstancedBufferAttribute;
      expect(tones).toBeInstanceOf(InstancedBufferAttribute);
      for (const [i, pad] of rig!.feet!.entries()) {
        point.set(pad.x, pad.y, pad.z).applyMatrix4(atlas.joint(0, pad.joint, joint)).applyMatrix4(world);
        mesh.getMatrixAt(i, stamp);
        expect(stamp.elements[12]).toBeCloseTo(point.x, 5);
        expect(stamp.elements[14]).toBeCloseTo(point.z, 5);
        expect(stamp.elements[13]).toBeCloseTo(floor + .006, 5);
        const height = (point.y - floor) / scale;
        const opacity = tones.getW(i);
        lightest = Math.min(lightest, opacity);
        deepest = Math.max(deepest, opacity);
        if (height < .008) expect(opacity).toBeGreaterThan(.9);
        if (height > .12) expect(opacity).toBe(0);
      }
    }
    expect(deepest).toBeGreaterThan(.9);
    expect(lightest).toBeLessThan(key === 'horse' ? .02 : .7);
    contacts.begin(false, 1);
    contacts.feet(new Matrix4(), rig!, atlas, 0, 0, 0);
    contacts.end();
    expect(contacts.count).toBe(0);
    expect(scene.getObjectByName('Foundry contacts')!.visible).toBe(false);
  } finally {
    contacts.dispose();
    atlas.dispose();
    geometry.dispose();
  }
});
