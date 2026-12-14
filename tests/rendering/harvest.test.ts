import { expect, it } from 'vitest';
import { Scene, type BatchedMesh } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';

const farm: ProjectedEntityView = {
  id: 14,
  kind: 'building',
  layer: 'building',
  entityType: 'farm',
  owner: 1,
  x: 4,
  y: 10,
  tint: 0x3065be,
  generation: 0,
  footprintHeight: 1,
  footprintWidth: 1,
  size: 1,
  currentHp: 120,
  maxHp: 120,
  visualVariant: 'complete',
  isMemory: false,
  selected: false,
};

function field() {
  const scene = new Scene(),
    models = new WorldModels(scene),
    adapter = new AoeVoxelAdapter({ models: true });
  const draw = (views: ProjectedEntityView[], zoom = 2.32) => {
    adapter.createSnapshot(views, 0);
    const frame = adapter.modelFrame()!;
    models.update(frame, false, { width: 1280, height: 800, center: { x: 4, y: 0, z: 10 }, zoom });
    const batch = scene.getObjectByName('Foundry scenery') as BatchedMesh;
    const p = batch.geometry.getAttribute('position'),
      role = batch.geometry.getAttribute('finish'),
      dye = batch.geometry.getAttribute('heraldry');
    return frame.entities
      .filter((item) => !item.entity.isMemory)
      .map(({ entity }, index) => {
        const range = batch.getGeometryRangeAt(batch.getGeometryIdAt(index))!;
        const points = batch.geometry.index!.array;
        let soil = 0,
          high = 0,
          marker = 0,
          stubble = 0;
        let edge = -Infinity;
        for (let k = range.indexStart; k < range.indexStart + range.indexCount; k++) {
          const i = points[k];
          const y = p.getY(i);
          if (role.getX(i) === Finish.stone && y < 0.125) soil++;
          if (role.getX(i) === Finish.leaf && y > 0.126 && y < 0.195) stubble++;
          if (dye.getX(i) && y > 0.98) high++;
          if (dye.getX(i) && y < 0.91) marker++;
          if (role.getX(i) === Finish.leaf && y > 0.475 && y < 0.97 && p.getZ(i) > 0.35)
            edge = Math.max(edge, p.getX(i));
        }
        return {
          id: entity.id,
          high: high > 0,
          marker,
          soil,
          stubble,
          // The outside leaves lean across the last ridge. Follow the
          // moving edge to distinguish full plants from scattered faces.
          rows: edge === -Infinity ? 0 : 4 + Math.round((edge - 0.241) / 0.39),
          triangles: range.indexCount / 3,
        };
      });
  };
  return { draw, models };
}

it('removes complete rows down to the planted stubble and restores every row on reseed', () => {
  const { draw, models } = field();
  try {
    for (const zoom of [2.4, 1.2]) {
      const full = draw([farm], zoom)[0];
      let previous = Infinity;
      for (let n = 7; n >= 0; n--) {
        const [bed] = draw([{ ...farm, cropRows: n }], zoom);
        expect(bed.rows).toBe(n);
        expect(bed.high).toBe(true);
        expect(bed.stubble).toBeGreaterThan(85);
        expect(bed.soil).toBe(full.soil);
        expect(bed.triangles).toBeLessThan(previous);
        previous = bed.triangles;
      }
      expect(draw([farm], zoom)[0]).toEqual(full);
    }
  } finally {
    models.dispose();
  }
});

it('spaces scarecrows within each holding without losing color, independent of draw order and zoom', () => {
  const { draw, models } = field();
  const block = Array.from({ length: 4 }, (_, i) => ({
    ...farm,
    id: 100 + i,
    x: 4 + (i % 2),
    y: 10 + Math.floor(i / 2),
  }));
  const marked = (group: ReturnType<typeof draw>) => group.filter((r) => r.high).map((r) => r.id);
  try {
    const group = draw(block);
    expect(marked(group)).toHaveLength(1);
    for (const plot of group) {
      expect(plot.marker).toBeGreaterThan(9);
      expect(plot.rows).toBe(7);
    }
    const reversed = [...block].reverse().map((v) => ({ ...v, cropRows: 2 }));
    const cut = draw(reversed, 1.55);
    expect(marked(cut)).toEqual(marked(group));
    expect(cut.map((p) => p.rows)).toEqual([2, 2, 2, 2]);
    expect(models.stats().scenery).toBe(4);
    for (let i = 0; i < 4; i++) expect(models.surfaces.outlines(i)).toHaveLength(1);
    const lone = { ...block[3], owner: 2 };
    expect(marked(draw([...block.slice(0, 3), lone]))).toContain(lone.id);
    const edge = block.find((v) => v.id !== marked(group)[0])!;
    expect(marked(draw([edge, ...block.filter((v) => v !== edge).map((v) => ({ ...v, isMemory: true }))]))).toEqual([
      edge.id,
    ]);
  } finally {
    models.dispose();
  }
});

it('changes wheat detail when only the camera moves, including on a paused cut field', () => {
  const models = new WorldModels(new Scene()),
    adapter = new AoeVoxelAdapter({ models: true });
  try {
    adapter.createSnapshot([{ ...farm, cropRows: 4 }], 0);
    const frame = adapter.modelFrame()!;
    const cost = (zoom: number) => {
      models.update(frame, false, { width: 1024, height: 800, center: { x: 4, y: 0, z: 10 }, zoom });
      return models.stats().triangles;
    };
    const far = cost(1.22);
    expect(cost(2.34)).toBeGreaterThan(far + 1800);
    expect(cost(1.22)).toBe(far);
  } finally {
    models.dispose();
  }
});
