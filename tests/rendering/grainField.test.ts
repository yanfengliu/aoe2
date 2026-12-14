import { expect, it } from 'vitest';
import { Scene } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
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

function mesh(close: boolean) {
  return decodeArtwork(artwork.farm, close ? 'close' : undefined, 'farm').geometry;
}

it('plants grain heads on seven soil ridges with a separate dyed scarecrow in the same plot at both distances', () => {
  const [width, height, depth] = artwork.farm.size;
  expect(width).toBeCloseTo(2.973, 3);
  expect(depth).toBeCloseTo(2.932, 3);
  for (const close of [false, true]) {
    const geometry = mesh(close);
    try {
      const p = geometry.getAttribute('position'),
        finish = geometry.getAttribute('finish'),
        dye = geometry.getAttribute('heraldry');
      const rows = Array.from({ length: 7 }, () => new Set<number>());
      let soil = 0,
        coat = 0,
        wood = 0;
      for (let i = 0; i < p.count; i++) {
        const surface = finish.getX(i),
          y = p.getY(i);
        if (y <= 0.13 && surface === Finish.stone) soil++;
        if (y > height * 0.48 && dye.getX(i) && surface === Finish.cloth) coat++;
        if (y > 0.48 && surface === Finish.wood) wood++;
        // Tips are shared by the faces of each ear. All the grain stays
        // below the chest of the worker walking on this cell.
        if (y > 0.54 && y < 0.97 && surface === Finish.leaf) {
          const row = Math.round(p.getX(i) / 0.39) + 3;
          rows[row]?.add(Math.round(p.getZ(i) * 500));
          expect(y / height).toBeLessThan(0.57);
        }
      }
      expect(soil).toBeGreaterThan(150);
      expect(coat).toBeGreaterThan(24);
      expect(wood).toBeGreaterThan(7);
      expect(Math.min(...rows.map((r) => r.size))).toBeGreaterThan(close ? 95 : 24);
      expect(geometry.index!.count / 3).toBeLessThan(close ? 12000 : 4600);
    } finally {
      geometry.dispose();
    }
  }
});

it('uses a single field at strategic zoom and in memory, and the full stalks on approach', () => {
  const models = new WorldModels(new Scene()),
    adapter = new AoeVoxelAdapter({ models: true });
  const draw = (zoom: number, isMemory = false) => {
    adapter.createSnapshot([{ ...farm, isMemory }], 0);
    models.update(adapter.modelFrame()!, false, { width: 1280, height: 800, center: { x: 4, y: 0, z: 10 }, zoom });
    return models.stats();
  };
  try {
    const distant = draw(1.21);
    const close = draw(2.3);
    expect(distant.scenery).toBe(1);
    expect(close.scenery).toBe(1);
    expect(close.triangles - distant.triangles).toBeGreaterThan(3600);
    const seen = draw(2.3, true);
    expect(seen.memory).toBe(1);
    // Translucent memory draws the field once for depth and once for color.
    const field = mesh(false);
    try {
      expect(seen.triangles).toBe(2 * field.index!.count / 3);
    } finally {
      field.dispose();
    }
    expect(draw(1.21).triangles).toBe(distant.triangles);
  } finally {
    models.dispose();
  }
});
