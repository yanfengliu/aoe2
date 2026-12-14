import { describe, expect, it } from 'vitest';

import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { modelHull } from '../../src/rendering/foundry/modelShape';
import { SHADOW_PROJECTION as sun } from '../../src/rendering/voxel/aoeVoxelDaylight';
import type { VoxelPart } from '../../src/rendering/voxel/aoeVoxelRecipeTypes';
import { MAX_SHADOW_PIECES } from '../../src/rendering/voxel/aoeVoxelShadowTiling';

function sample(entityType: ProjectedEntityView['entityType'], heading: number, memory = false) {
  const wildlife = entityType === 'boar' || entityType === 'deer';
  const layer = wildlife ? 'resource' : 'unit';
  const model: ProjectedEntityView = {
    id: 14,
    generation: 1,
    layer,
    kind: layer,
    entityType,
    x: 11.25,
    y: 9.375,
    owner: wildlife ? null : 1,
    size: 1,
    elevation: 0,
    footprintWidth: 1,
    footprintHeight: 1,
    selected: false,
    currentHp: null,
    maxHp: null,
    tint: 0xfafafa,
    isMemory: memory,
    visualVariant: 'default',
  };
  const motion = {
    mode: 'moving' as const,
    directionX: Math.sin(heading),
    directionZ: Math.cos(heading),
    phaseRadians: 0,
    gaitPhaseRadians: 0,
    locomotionWeight: 1,
    speedWorldUnitsPerSecond: 1,
    attackPhase: 0,
    attackWeight: 0,
    ambientSuppressionWeight: 0,
    workPhase: 0,
    workWeight: 0,
    targetDistance: 0,
  };
  const animal = { x: model.x, z: model.y, heading, step: 0, moving: 0 };
  return modelHull(model, 'pose', 0, undefined, motion, animal)!;
}

function bounds(parts: VoxelPart[], yaw: number) {
  // A fixed sun moves a point along its rays, never sideways. Measure
  // the two support lines independently of the silhouette tiler.
  const cross = (x: number, z: number) => (x * sun.z - z * sun.x) / Math.hypot(sun.x, sun.z);
  const body: number[] = [];
  const shadow: number[] = [];
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const part of parts) {
    const { centerX: x, centerZ: z, groundAxes: axes } = part;
    if (part.surface === 'shadow') {
      const a = x - (axes!.x.x + axes!.z.x) / 2,
        b = z - (axes!.x.z + axes!.z.z) / 2;
      shadow.push(cross(a, b), cross(a + axes!.x.x, b + axes!.x.z), cross(a + axes!.z.x, b + axes!.z.z));
    } else {
      for (const i of [-0.5, 0.5])
        for (const j of [-0.5, 0.5]) {
          const u = part.width * i,
            v = part.depth * j;
          body.push(cross(x + c * u + s * v, z - s * u + c * v));
        }
    }
  }
  return { body, shadow };
}

describe.each([
  'villager',
  'militia',
  'battering-ram',
  'scout',
  'knight',
  'fishing-ship',
  'galley',
  'boar',
  'deer',
] as const)('%s under a fixed sun', (type) => {
  it('keeps the projected edges aligned through a whole turn', () => {
    for (let i = 0; i < 32; i++) {
      const yaw = (i * Math.PI) / 16;
      const { body, shadow } = bounds(sample(type, yaw), yaw);
      expect(body.length).toBeGreaterThan(0);
      expect(shadow.length).toBeGreaterThan(0);
      expect(shadow.length / 3).toBeLessThanOrEqual(MAX_SHADOW_PIECES);
      expect(Math.min(...shadow), 'left edge at step ' + i).toBeCloseTo(Math.min(...body), 5);
      expect(Math.max(...shadow), 'right edge at step ' + i).toBeCloseTo(Math.max(...body), 5);
    }
  });
  it('casts nothing from a remembered model', () => {
    expect(sample(type, Math.PI / 4, true).some((part) => part.surface === 'shadow')).toBe(false);
  });
});

it('keeps the camel and rider inside the triangle budget through a turn', () => {
  for (const type of ['mameluke', 'heavy-camel'] as const) {
    for (let degrees = 0; degrees < 360; degrees++) {
      const yaw = (degrees * Math.PI) / 180;
      const { body, shadow } = bounds(sample(type, yaw), yaw);
      expect(shadow.length / 3, type + ' at ' + degrees + ' degrees').toBeLessThanOrEqual(MAX_SHADOW_PIECES);
      expect(Math.min(...shadow)).toBeCloseTo(Math.min(...body), 5);
      expect(Math.max(...shadow)).toBeCloseTo(Math.max(...body), 5);
    }
  }
});
