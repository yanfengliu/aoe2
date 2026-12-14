import { expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { shadeSize, shadeSteps } from '../../src/rendering/foundry/landscapeLight';
import { decodeArtwork, unpackBytes } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { modelHull, resourceFit } from '../../src/rendering/foundry/modelShape';
import { SHADOW_PROJECTION as sun } from '../../src/rendering/voxel/aoeVoxelDaylight';
import { MAX_SHADOW_PIECES } from '../../src/rendering/voxel/aoeVoxelShadowTiling';

function grove() {
  const views = new Map<ArtworkId, ProjectedEntityView[]>();
  for (const entityType of ['tree', 'stone-mine', 'gold-mine', 'berry-bush'] as const) {
    for (let id = 0; id < 200; id++) {
      const view: ProjectedEntityView = {
        id,
        entityType,
        x: id % 18,
        y: id >> 4,
        layer: 'resource',
        kind: 'resource',
        generation: 0,
        owner: null,
        size: 0.8,
        tint: 0x365f1a,
        footprintWidth: 1,
        footprintHeight: 1,
        visualVariant: 'default',
        isMemory: false,
        selected: false,
        currentHp: null,
        maxHp: null,
      };
      const key = modelFor(view)!;
      const entries = views.get(key) ?? [];
      if (entries.length < 4) entries.push(view);
      views.set(key, entries);
    }
  }
  return views;
}

function shadow(view: ProjectedEntityView) {
  const triangles = modelHull(view, 'tree', 0)!.filter((p) => p.surface === 'shadow');
  expect(triangles.length).toBeLessThanOrEqual(MAX_SHADOW_PIECES);
  return triangles.flatMap((p) => {
    const { x, z } = p.groundAxes!;
    const a = p.centerX - view.x - 0.5 - (x.x + z.x) / 2;
    const b = p.centerZ - view.y - 0.5 - (x.z + z.z) / 2;
    return [
      [a, b],
      [a + x.x, b + x.z],
      [a + z.x, b + z.z],
    ];
  });
}

const headings = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);
function edge(points: number[][], dx: number, dz: number) {
  let max = -Infinity;
  for (const [x, z] of points) max = Math.max(max, x * dx + z * dz);
  return max;
}

it('fits the software shadow to projected leaves and rock faces across 16 bearings', () => {
  const views = grove();
  expect(views.size).toBeGreaterThanOrEqual(17);
  expect(shadeSize * shadeSteps).toBeLessThanOrEqual(2048);
  expect((Object.values(artwork).filter((m) => m.shade).length + 1) * shadeSize).toBeLessThanOrEqual(2048);
  for (const [key, entries] of views) {
    const { geometry } = decodeArtwork(artwork[key], 'field');
    const coverage = unpackBytes(artwork[key].shade!.coverage);
    expect(coverage.length * 4).toBe(shadeSteps * shadeSize * shadeSize);
    const positions = geometry.getAttribute('position');
    const indices = [...new Set(geometry.index!.array)];
    try {
      for (const e of entries) {
        const { sx, sy, sz, yaw } = resourceFit(key, e);
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        const body = indices.map((i) => {
          const x = positions.getX(i) * sx,
            y = positions.getY(i) * sy,
            z = positions.getZ(i) * sz;
          return [x * c + z * s + sun.x * y, z * c - x * s + sun.z * y];
        });
        const shade = shadow(e);
        expect(shade.length).toBeGreaterThan(0);
        // The shared mesh must tile each pixel once. All triangles in a
        // convex fan have the same winding and a common first corner.
        for (let i = 0; i < shade.length; i += 3) {
          const [ax, az] = shade[i],
            [bx, bz] = shade[i + 1],
            [cx, cz] = shade[i + 2];
          expect(ax).toBeCloseTo(shade[0][0], 8);
          expect(az).toBeCloseTo(shade[0][1], 8);
          expect((bx - ax) * (cz - az) - (bz - az) * (cx - ax)).toBeLessThan(0);
        }
        for (const [dx, dz] of headings) {
          const diff = edge(shade, dx, dz) - edge(body, dx, dz);
          expect(diff, key + ' at ' + e.id).toBeLessThanOrEqual(0.003);
          expect(diff, key + ' at ' + e.id).toBeGreaterThan(-0.058);
        }
        expect(shadow({ ...e, isMemory: true })).toEqual([]);
      }
    } finally {
      geometry.dispose();
    }
  }
});
