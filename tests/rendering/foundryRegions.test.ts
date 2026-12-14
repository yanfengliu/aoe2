import { describe, expect, it } from 'vitest';

import { AUTHORITATIVE_BUILDING_FOOTPRINTS } from '../../src/game/content/buildingFootprints';
import { architectureStyleFor } from '../../src/game/simulation/architectureStyles';
import type { BuildingType, ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { buildingScale } from '../../src/rendering/foundry/buildingShape';
import { buildingModel, buildingFamily, modelFor } from '../../src/rendering/foundry/modelSelection';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

const examples = ['Britons', 'Teutons', 'Turks', 'Japanese', 'Italians', 'Mayans'];
const buildings = ['town-center', 'house', 'monastery', 'castle', 'wonder'] as const;

function sample(type: BuildingType, civ: string): ProjectedEntityView {
  const { width, height } = AUTHORITATIVE_BUILDING_FOOTPRINTS[type];
  return {
    id: 7, generation: 0, entityType: type, kind: 'building', layer: 'building', x: 3, y: 2, owner: 1,
    footprintWidth: width, footprintHeight: height, size: 1, tint: 0x2020ff, architecture: architectureStyleFor(civ),
    visualVariant: 'complete', selected: false, currentHp: 50, maxHp: 50, isMemory: false,
  };
}

describe('regional architecture in the model renderer', () => {
  it.each(examples)('places repeatable, individually built houses in a %s street', civ => {
    const types = new Set<string>();
    const peaks = new Map<string, number>([
      ['croft', 2.23], ['gable', 2.5],
      ['alpineHouse', 2.229], ['alpineCourt', 2.229],
      ['lagoonHouse', 2.387], ['lagoonCourt', 2.387],
    ]);
    for (let x = 0; x <= 36; x += 2) {
      const view = { ...sample('house', civ), x };
      const key = modelFor(view)!;
      expect(modelFor({ ...view, id: 71, generation: 2, owner: 6, isMemory: true })).toBe(key);
      expect(modelFor({ ...view, visualVariant: 'damaged' })).toBe(key);
      expect(buildingModel('house', view.architecture, x, view.y)).toBe(key);
      expect(buildingFamily(key)).toBe('cottage');
      expect(artwork[key].hull?.fire).toHaveLength(3);
      const { sx, sy, sz } = buildingScale(key, 2, 2, view.architecture);
      const [w, h, d] = artwork[key].size;
      expect(Math.max(sx * w, sz * d)).toBeLessThanOrEqual(2);
      expect(h * sy).toBeGreaterThan(1.4);
      // Check individual rooflines including the standard, small
      // chimneys and the villa's tower. The square lot stays fixed.
      if (peaks.has(key)) expect(h * sy).toBeCloseTo(peaks.get(key)!, 2);
      else expect(h * sy).toBeLessThan(2.15);
      if (types.has(artwork[key].points)) continue;
      const { geometry } = decodeArtwork(artwork[key]);
      expect(geometry.getAttribute('heraldry').array.some(v => v > 0), key).toBe(true);
      geometry.dispose();
      types.add(artwork[key].points);
    }
    expect(types.size).toBeGreaterThanOrEqual(civ === 'Britons' ? 3 : 2);
  });

  it.each(['house', 'town-center', 'stone-gate', 'palisade-wall', 'farm', 'wonder'] as const)(
    'raises an open building site within the %s footprint and replaces it on completion', type => {
      const building = sample(type, 'Britons');
      const { footprintWidth: width, footprintHeight: depth } = building;
      const adapter = new AoeVoxelAdapter({ models: true });
      const stages = new Set<string>();
      let top = 0;
      for (const currentHp of [1, 25, 43]) {
        const site = { ...building, visualVariant: 'construction' as const, currentHp };
        const key = modelFor(site);
        expect(key).toBeDefined();
        if (!key) throw Error('Missing construction model');
        expect(key).not.toBe(modelFor(building));
        // The fog projection keeps the type and construction tag but hides HP.
        const memory = { ...site, owner: 3, isMemory: true };
        expect(modelFor({ ...memory, currentHp: null, maxHp: null })).toBe('framing');
        expect(modelFor(memory)).toBe('framing');
        const mesh = artwork[key];
        stages.add(mesh.points);
        const { sx, sy, sz } = buildingScale(key, width, depth, site.architecture, 'junction');
        const [w, h, d] = mesh.size;
        expect(w * sx).toBeLessThanOrEqual(width);
        expect(d * sz).toBeLessThanOrEqual(depth);
        expect(w * sx).toBeGreaterThan(0.8 * width);
        expect(d * sz).toBeGreaterThan(0.8 * depth);
        expect(h * sy).toBeGreaterThan(top);
        expect(h * sy).toBeLessThan(1.6);
        top = h * sy;
        const { geometry } = decodeArtwork(mesh);
        expect(geometry.getAttribute('heraldry').array.some(v => v > 0)).toBe(true);
        geometry.dispose();
        adapter.createSnapshot([site]);
        const item = adapter.modelFrame()!.entities[0]!;
        expect(item.parts.some(p => p.surface === 'shadow')).toBe(true);
        expect(adapter.latestHitState()!.entities[0]!.parts.length).toBe(mesh.hull!.slabs.length);
      }
      expect(stages.size).toBe(3);
      adapter.createSnapshot([building]);
      expect(modelFor(adapter.modelFrame()!.entities[0]!.entity)).toBe(modelFor(building));
    },
  );

  it.each(buildings)('matches each of the six silhouettes, fires and picking bands for %s', type => {
    const shapes = new Set<string>();
    for (const civ of examples) {
      const view = sample(type, civ);
      const key = modelFor(view)!;
      expect(modelFor({ ...view, isMemory: true })).toBe(key);
      expect(modelFor({ ...view, visualVariant: 'damaged' })).toBe(key);
      expect(modelFor({ ...view, visualVariant: 'construction' })).not.toBe(key);
      const mesh = artwork[key];
      shapes.add(mesh.points);
      expect(mesh.hull?.fire, key).toHaveLength(3);
      expect(mesh.hull?.slabs, key).toHaveLength(8);
      const { geometry } = decodeArtwork(mesh);
      expect(geometry.getAttribute('heraldry').array.some(v => v > 0), key).toBe(true);
      geometry.dispose();
      const adapter = new AoeVoxelAdapter({ models: true });
      adapter.createSnapshot([view]);
      const item = adapter.modelFrame()!.entities[0]!;
      const hits = adapter.latestHitState()!.entities[0]!.parts;
      expect(hits.length).toBe(8);
      expect(item.parts.some(p => p.surface === 'shadow')).toBe(true);
      expect(item.visualTop, key).toBeGreaterThan(type === 'house' ? 1.3 : 2.25);
      expect(item.visualTop, key).toBeLessThan(6.5);
    }
    expect(shapes.size).toBe(examples.length);
  });
});
