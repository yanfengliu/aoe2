import { Matrix4, RepeatWrapping, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { finishTexture } from '../../src/rendering/foundry/finishTexture';
import { Finish, surfaceType } from '../../src/rendering/foundry/surfaceTypes';
import type { ArtworkId } from '../../src/rendering/foundry/artwork';

describe('model surfaces under daylight', () => {
  it('receives shadows on solid models and leaves memory, effects and silhouettes unshadowed', () => {
    const scene = new Scene();
    const models = new WorldModels(scene);
    try {
      const receivers = scene.children.filter((node) => node.receiveShadow);
      expect(receivers.map((node) => node.name).sort()).toEqual([
        'Foundry actors',
        'Foundry rigid units',
        'Foundry scenery',
      ]);
      expect(receivers.every((node) => node.castShadow)).toBe(true);
    } finally {
      models.dispose();
    }
  });
  it('shares tileable, mipmapped surface data without sharing GPU lifetimes', () => {
    const a = finishTexture(),
      b = finishTexture();
    try {
      expect(a).not.toBe(b);
      expect(a.image.data).toBe(b.image.data);
      expect(a.wrapS).toBe(RepeatWrapping);
      expect(a.wrapT).toBe(RepeatWrapping);
      expect(a.generateMipmaps).toBe(true);
      const data = a.image.data;
      if (!data) throw new Error('The detail tile has no texels');
      for (let channel = 0; channel < 4; channel++) {
        let mean = 0,
          range = 0;
        for (let i = channel; i < data.length; i += 4) {
          mean += data[i];
          range += Math.abs(data[i] - 128);
        }
        expect((mean * 4) / data.length).toBeGreaterThan(109);
        expect((mean * 4) / data.length).toBeLessThan(147);
        expect((range * 4) / data.length).toBeGreaterThan(11);
      }
    } finally {
      a.dispose();
      b.dispose();
    }
  });
  it('supplies unit-length normal directions only on lit, animated meshes', () => {
    const atlas = new PoseAtlas(),
      texture = finishTexture();
    const actors = new ModelBatch(null, 'poses', { texture, atlas });
    const scenery = new ModelBatch(null, 'buildings', { texture });
    const cues = new ModelBatch(null, 'cues', { atlas, cue: true });
    try {
      for (const batch of [actors, scenery, cues]) {
        batch.begin();
        batch.put(batch === scenery ? 'town' : 'sheep', new Matrix4(), 0x1541dc);
        batch.end();
      }
      expect(scenery.mesh.geometry.hasAttribute('normal')).toBe(false);
      expect(cues.mesh.geometry.hasAttribute('normal')).toBe(false);
      const normal = actors.mesh.geometry.getAttribute('normal');
      expect(normal?.array).toBeInstanceOf(Int8Array);
      expect(normal.normalized).toBe(true);
      const used = normal.count - actors.mesh.unusedVertexCount;
      let lit = 0;
      for (let k = 0; k < used; k++) {
        const length = Math.hypot(normal.getX(k), normal.getY(k), normal.getZ(k));
        if (Math.abs(length - 1) < 0.008) lit++;
      }
      expect(lit / used).toBeGreaterThan(0.98);
    } finally {
      actors.dispose();
      scenery.dispose();
      cues.dispose();
      atlas.dispose();
      texture.dispose();
    }
  });

  it('keeps the warm paving stone separate from timber', () => {
    const town = surfaceType('town', false);
    for (const swatch of [0xad9883, 0xa28b79, 0x937d70, 0xb39f87, 0x968576, 0x9c8b79, 0xa5957d, 0xbfaf96]) {
      expect(town(swatch, 0)).toBe(Finish.stone);
    }
    expect(town(0x7c4c2a, 0)).toBe(Finish.wood);
  });

  it.each<[ArtworkId, Finish[]]>([
    ['town', [Finish.wood, Finish.stone, Finish.cloth, Finish.roof]],
    ['keep', [Finish.stone, Finish.roof, Finish.cloth]],
    ['gold', [Finish.stone, Finish.gold]],
    ['oak', [Finish.bark, Finish.leaf]],
    ['sheep', [Finish.fur, Finish.cloth]],
    ['boar', [Finish.bristle]],
    ['galleon', [Finish.wood, Finish.cloth]],
    ['lancer', [Finish.leather, Finish.cloth, Finish.skin]],
    ['horseman', [Finish.metal, Finish.cloth, Finish.skin]],
    ['rider', [Finish.metal, Finish.cloth, Finish.skin]],
    ['camelRider', [Finish.leather, Finish.cloth, Finish.skin]],
  ])('retains surface types in the visible %s batch across a dye change', (key, expected) => {
    const texture = finishTexture();
    const batch = new ModelBatch(null, 'test', { texture });
    try {
      batch.begin();
      batch.put(key, new Matrix4(), 0x1541dc);
      batch.put(key, new Matrix4().makeTranslation(2, 0, 0), 0xc6351c);
      batch.end();
      const kinds = batch.mesh.geometry.getAttribute('finish');
      const seen = new Set(kinds.array);
      for (const kind of expected) expect(seen.has(kind), key + ' ' + kind).toBe(true);
    } finally {
      batch.dispose();
      texture.dispose();
    }
  });
});
