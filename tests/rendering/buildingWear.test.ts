import { Matrix4 } from 'three';
import { it, expect } from 'vitest';
import { type ArtworkId } from '../../src/rendering/foundry/artwork';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { createTreeFields } from '../../src/rendering/foundry/treeShade';
import { finishTexture } from '../../src/rendering/foundry/finishTexture';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { regional, streets } from '../../src/game/content/buildingAppearance';
import { buildingModels } from '../../src/rendering/foundry/modelSelection';

function surfaces(ids: ArtworkId[], fixed = false) {
  const texture = finishTexture();
  const batch = new ModelBatch(null, 'scenery', { texture, treeFields: createTreeFields() });
  try {
    const result = new Map<ArtworkId, Map<number, Set<number>>>();
    for (const key of ids) {
      batch.begin();
      for (const x of [7, 21])
        batch.put(key, new Matrix4().makeTranslation(x, 0, 4), 0x2269d1, 1, undefined, fixed ? 'isometric' : undefined);
      batch.end();
      const mesh = batch.mesh,
        g = mesh.geometry;
      expect(mesh.getGeometryIdAt(0)).toBe(mesh.getGeometryIdAt(1));
      const range = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!;
      const detail = g.getAttribute('weather'),
        finish = g.getAttribute('finish'),
        dye = g.getAttribute('heraldry');
      expect(detail, key).toBeDefined();
      const panels = new Map<number, Set<number>>();
      let dyed = 0,
        visible = 0,
        distorted = 0;
      for (let i = range.indexStart; i < range.indexStart + range.indexCount; i += 3) {
        const vs = [g.index!.getX(i), g.index!.getX(i + 1), g.index!.getX(i + 2)];
        for (const v of vs) {
          if (dye.getX(v) > 0 && detail.getW(v) > 0) dyed++;
          if (detail.getW(v) > 0) visible++;
        }
        if (detail.getW(vs[0]) !== 2) continue;
        const [a, b, c] = vs;
        const area =
          (detail.getX(b) - detail.getX(a)) * (detail.getY(c) - detail.getY(a)) -
          (detail.getY(b) - detail.getY(a)) * (detail.getX(c) - detail.getX(a));
        if (
          Math.abs(area) !== 1 ||
          vs.some((v) => detail.getZ(v) !== detail.getZ(a) || detail.getW(v) !== 2 || finish.getX(v) !== finish.getX(a))
        )
          distorted++;
        const kind = finish.getX(a);
        const t = panels.get(kind) ?? new Set<number>();
        t.add(detail.getZ(a));
        panels.set(kind, t);
      }
      expect({ dyed, distorted }, key).toEqual({ dyed: 0, distorted: 0 });
      if (['limestone', 'oak', 'gold', 'farm', 'sails', 'flame', 'ram', 'footings', 'horse'].includes(key))
        expect(visible, key).toBe(0);
      else expect(visible, key).toBeGreaterThan(80);
      result.set(key, panels);
    }
    return result;
  } finally {
    batch.dispose();
    texture.dispose();
  }
}

it('assigns wear to the actual bonded stone, shingles, and reeds, with flat pigment across each panel', () => {
  for (const fixed of [false, true]) {
    const panels = surfaces(['town', 'keep', 'stable', 'barracks', 'cottage', 'gable'], fixed);
    for (const key of ['town', 'keep', 'barracks'] as const) {
      expect(panels.get(key)?.get(Finish.stone)?.size ?? 0, key).toBeGreaterThan(45);
    }
    for (const key of ['town', 'stable', 'gable'] as const)
      expect(panels.get(key)?.get(Finish.roof)?.size ?? 0, key).toBeGreaterThan(30);
    expect(panels.get('cottage')?.get(Finish.bark)?.size ?? 0).toBeGreaterThan(35);
  }
});

it('includes every regional frontage and keeps building weather off player cloth, crops and other models', () => {
  const all = new Set<ArtworkId>([
    ...Object.values(buildingModels),
    ...Object.values(regional).flatMap((g) => Object.values(g)),
    ...Object.values(streets).flat(),
  ]);
  surfaces([...all, 'oak', 'limestone', 'gold', 'sails', 'flame', 'ram', 'footings', 'horse']);
});
