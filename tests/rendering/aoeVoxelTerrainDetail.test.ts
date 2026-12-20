import { Matrix4, Plane, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_ACTIVE_INSTANCE_ANIMATIONS_V1 } from 'voxel/core';

import type { ProjectedEntityView, TerrainKind } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import {
  voxelPartWorldCorners,
  voxelPartWorldCornersAtTime,
} from '../../src/rendering/voxel/aoeVoxelGeometry';
import { STANDING_BATCH_COUNT } from '../../src/rendering/voxel/aoeVoxelLaneBatches';
import { matrixForPart } from '../../src/rendering/voxel/aoeVoxelRecipeTypes';
import { copyAoeVoxelResources, makePartBatches } from '../../src/rendering/voxel/aoeVoxelResources';
import { createTerrainDetailParts } from '../../src/rendering/voxel/aoeVoxelTerrain';

function terrain(kind: TerrainKind, x: number, z: number): ProjectedEntityView {
  return {
    id: z * 64 + x,
    generation: 0,
    kind: 'tile',
    layer: 'terrain',
    entityType: kind,
    owner: null,
    x,
    y: z,
    elevation: 0,
    tint: kind === 'water' ? 0x39788a : kind === 'hill' ? 0x817460 : 0x587f4e,
    size: 1,
    footprintWidth: 1,
    footprintHeight: 1,
    visualVariant: 'default',
    selected: false,
    currentHp: null,
    maxHp: null,
    isMemory: false,
  };
}

function patch(kind: TerrainKind, size = 16): ProjectedEntityView[] {
  return Array.from({ length: size * size }, (_, index) => (
    terrain(kind, index % size, Math.floor(index / size))
  ));
}

describe('AoE voxel terrain surface detail', () => {
  it('uses a distinct deterministic detail grammar for every terrain family', () => {
    const entities = (['grass', 'forest', 'hill', 'water'] as const)
      .flatMap((kind, row) => patch(kind, 12).map((entity) => ({
        ...entity,
        y: entity.y + row * 12,
      })));
    const forward = createTerrainDetailParts(entities);
    const reverse = createTerrainDetailParts([...entities].reverse());

    expect(reverse).toEqual(forward);
    const keys = forward.map((part) => part.key);
    expect(keys.some((key) => key.includes('grass-fleck'))).toBe(true);
    expect(keys.some((key) => key.includes('grass-tuft'))).toBe(true);
    expect(keys.some((key) => key.includes('forest-leaf-litter'))).toBe(true);
    expect(keys.some((key) => key.includes('forest-log'))).toBe(true);
    expect(keys.some((key) => key.includes('hill-strata'))).toBe(true);
    expect(keys.some((key) => key.includes('hill-rock'))).toBe(true);
    expect(createTerrainDetailParts(patch('water'))).toEqual([]);
    expect(keys.some(key => key.includes('shore'))).toBe(false);
  });

  it('draws every land detail in one static batch with fewer faces than a box', () => {
    const land = (['grass', 'forest', 'hill'] as const).flatMap((kind, row) =>
      patch(kind).map(cell => ({ ...cell, y: cell.y + row * 16, id: cell.id + row * 1024 })));
    const snapshot = new AoeVoxelAdapter().createSnapshot(land, 1);
    const details = createTerrainDetailParts(land);
    const batch = snapshot.batches.find(b => b.instanceKeys.some(k => k.includes('grass-tuft')))!;
    expect(batch.instanceKeys.length).toBeGreaterThan(500);
    expect(batch.instanceKeys.slice().sort()).toEqual(details.map(part => part.key).sort());
    expect(snapshot.batches).toHaveLength(STANDING_BATCH_COUNT);
    expect(snapshot.batches.filter(b => b.instanceKeys.length > 0)).toEqual([batch]);
    expect(batch.animation).toBeUndefined();
    expect(batch.materialKey).toBe('aoe2:material:matte');
    const mesh = snapshot.resources.find(r => r.kind === 'geometry' && r.key === batch.geometryKey);
    if (mesh?.kind !== 'geometry') throw Error('Missing land detail geometry');
    expect(mesh.indices.length / 3).toBeLessThan(12);
    expect(mesh.pivot).toEqual({ x: 0.5, y: 0.5, z: 0.5 });
    const points = Array.from(mesh.indices, i => new Vector3().fromArray(mesh.positions, i * 3));
    const peak = points.filter(point => point.y > 0.99);
    expect(peak.length).toBeGreaterThan(0);
    expect(peak.every(point => point.equals(peak[0]))).toBe(true);
    for (let i = 0; i < points.length; i += 3) {
      const triangle = new Triangle(points[i], points[i + 1], points[i + 2]);
      const plane = triangle.getPlane(new Plane());
      expect(triangle.getArea()).toBeGreaterThan(0.001);
      expect(plane.normal.y).toBeGreaterThan(0);
      expect(Math.max(...points.map(point => plane.distanceToPoint(point)))).toBeLessThan(1e-6);
      for (let j = i; j < i + 3; j++) {
        const normal = new Vector3().fromArray(mesh.normals, mesh.indices[j] * 3);
        expect(normal.distanceTo(plane.normal)).toBeLessThan(1e-6);
      }
    }
    // Even the most steeply leaning blades must touch the ground.
    const blades = details.filter(part => part.key.includes('grass-tuft'));
    expect(blades.length).toBeGreaterThan(80);
    for (const blade of blades) {
      const pose = new Matrix4().fromArray(matrixForPart(blade));
      const worldY = points.map(p => p.clone().subScalar(0.5).applyMatrix4(pose).y);
      expect(Math.min(...worldY)).toBeLessThanOrEqual(0);
      expect(Math.max(...worldY)).toBeGreaterThan(0);
    }
    mesh.positions.fill(NaN);
    const next = copyAoeVoxelResources().find(r => r.key === batch.geometryKey);
    expect(next?.kind === 'geometry' && next.positions.every(Number.isFinite)).toBe(true);
  });

  it('seats every sampled cairn inside its base while leaving its peak visible', () => {
    const hills = createTerrainDetailParts(patch('hill', 48));
    const stones = new Map(hills.map(part => [part.key, part]));
    const tops = hills.filter(part => part.key.endsWith(':hill-rock-v3-1'));
    expect(tops.length).toBeGreaterThan(100);
    const resource = copyAoeVoxelResources().find(r => r.key === 'aoe2:geometry:land-facet');
    if (resource?.kind !== 'geometry') throw Error('Missing land detail geometry');
    const points = Array.from(resource.indices, i => new Vector3().fromArray(resource.positions, i * 3));
    // Test the underside centre against all face planes in the lower stone's local space.
    for (const top of tops) {
      const base = stones.get(top.key.slice(0, -1) + '0')!;
      const inverse = new Matrix4().fromArray(matrixForPart(base)).invert();
      const seat = new Vector3(top.centerX, top.centerY - top.height / 2, top.centerZ)
        .applyMatrix4(inverse).addScalar(0.5);
      expect(seat.y).toBeGreaterThan(0);
      for (let i = 0; i < points.length; i += 3) {
        const plane = new Plane().setFromCoplanarPoints(points[i], points[i + 1], points[i + 2]);
        expect(plane.distanceToPoint(seat)).toBeLessThan(-0.03);
      }
      expect(top.centerY + top.height / 2).toBeGreaterThan(base.centerY + base.height / 2);
    }
  });

  describe('ground decoration variant library', () => {
    it('keeps rock strata fine, short and scattered across cells', () => {
      const parts = createTerrainDetailParts(patch('hill', 18)).filter(part => part.key.includes('hill-strata-dark'));
      expect(parts.length).toBeGreaterThan(12);
      expect(parts.every(part => part.height < .015 && part.width < .425)).toBe(true);
      expect(new Set(parts.map(part => Math.round((part.centerX % 1) * 100))).size).toBeGreaterThan(10);
    });

    it('gives co-cell flecks distinct heights so sparse slot changes cannot flip coplanar paint', () => {
      const flecks = createTerrainDetailParts(patch('grass', 24)).filter(p => p.key.includes('grass-fleck-'));
      const first = flecks.find(p => p.key.endsWith('grass-fleck-0'))!;
      const second = flecks.find(p => p.key.endsWith('grass-fleck-1'))!;
      expect(second.centerY - first.centerY).toBeGreaterThanOrEqual(.001);
      expect(flecks.every(p => p.height < .012)).toBe(true);
    });
    it('pulls grass tufts from several distinct cluster variants with varied blades', () => {
      const parts = createTerrainDetailParts(patch('grass', 24));
      const blades = parts.filter((part) => part.key.includes('grass-tuft'));
      expect(blades.length).toBeGreaterThanOrEqual(80);
      expect(blades.every(blade => blade.width < .019 && blade.depth < .012)).toBe(true);
      const variants = new Set(blades.map((part) => /grass-tuft-v(\d+)/.exec(part.key)?.[1]));
      variants.delete(undefined);
      expect(variants.size).toBeGreaterThanOrEqual(4);
      // Cluster sizes differ between variants.
      const perTile = new Map<string, number>();
      for (const blade of blades) {
        const tile = blade.key.split(':').slice(0, 3).join(':');
        perTile.set(tile, (perTile.get(tile) ?? 0) + 1);
      }
      expect(new Set(perTile.values()).size).toBeGreaterThanOrEqual(3);
      // Blade geometry and colour vary, not one stamped pair.
      expect(new Set(blades.map((part) => part.height)).size).toBeGreaterThanOrEqual(6);
      expect(new Set(blades.map((part) => part.tint)).size).toBeGreaterThanOrEqual(3);
      expect(new Set(blades.map((part) => `${String(part.yaw ?? 0)}|${String(part.roll ?? 0)}`)).size)
        .toBeGreaterThanOrEqual(8);
    });

    it('roots each tuft in one clump and opens its blades out toward the tips', () => {
      const groups=new Map<string,{foot:Vector3;tip:Vector3}[]>();
      for(const blade of createTerrainDetailParts(patch('grass',24))){
        if(!blade.key.includes('grass-tuft-'))continue;
        const key=blade.key.split(':').slice(0,3).join(':');
        const matrix=new Matrix4().fromArray(matrixForPart(blade));
        const group=groups.get(key)??[];
        group.push({foot:new Vector3(0,-.5,0).applyMatrix4(matrix),tip:new Vector3(0,.5,0).applyMatrix4(matrix)});
        groups.set(key,group);
      }
      expect(groups.size).toBeGreaterThan(60);
      const spread=(centres:Vector3[])=>Math.max(...centres.flatMap(a=>centres.map(b=>Math.hypot(a.x-b.x,a.z-b.z))));
      for(const group of groups.values()){
        expect(group.length).toBeGreaterThanOrEqual(4);
        expect(group.length).toBeLessThanOrEqual(6);
        const roots=spread(group.map(leaf=>leaf.foot));
        expect(roots).toBeLessThan(.041);
        expect(spread(group.map(leaf=>leaf.tip))).toBeGreaterThan(roots+.028);
      }
    });

    it('scatters flecks with varied placement, size, and tint instead of one centered stamp', () => {
      const parts = createTerrainDetailParts(patch('grass', 24));
      const flecks = parts.filter((part) => part.key.includes('grass-fleck'));
      expect(flecks.length).toBeGreaterThanOrEqual(60);
      expect(new Set(flecks.map((part) => Math.round((part.centerX % 1) * 100))).size)
        .toBeGreaterThanOrEqual(8);
      expect(new Set(flecks.map((part) => part.width)).size).toBeGreaterThanOrEqual(4);
      expect(new Set(flecks.map((part) => part.tint)).size).toBeGreaterThanOrEqual(2);
    });

    it('groups meadow flowers in sparse rooted clumps with a bloom on each stem', () => {
      const size = 48;
      const details = createTerrainDetailParts(patch('grass', size));
      const flowers = details.filter(part => part.key.includes(':wildflower-'));
      const tiles = new Set(flowers.map(part => part.key.split(':').slice(0, 3).join(':')));
      expect(tiles.size).toBeGreaterThan(size * size * .04);
      expect(tiles.size).toBeLessThan(size * size * .1);
      // Keep the land lane sparse even on an open grass map.
      expect(details.length).toBeLessThan(3 * size * size);
      const blooms = flowers.filter(p => p.key.includes('wildflower-bloom-'));
      expect(blooms.length).toBeGreaterThanOrEqual(tiles.size * 3);
      expect(new Set(blooms.map(p => p.tint)).size).toBeGreaterThanOrEqual(3);
      const byKey = new Map(flowers.map(p => [p.key, p]));
      for (const bloom of blooms) {
        const stem = byKey.get(bloom.key.replace('-bloom-', '-stem-'))!;
        const pose = new Matrix4().fromArray(matrixForPart(stem));
        const foot = new Vector3(0, -.5, 0).applyMatrix4(pose);
        // The high point of the land facet must be embedded in the lower
        // part of the flower head, even when its supporting stem is bent.
        const tip = new Vector3(-.06, .5, .22).applyMatrix4(pose);
        expect(foot.y).toBeLessThanOrEqual(0);
        expect(tip.y).toBeGreaterThan(.085);
        tip.applyMatrix4(new Matrix4().fromArray(matrixForPart(bloom)).invert());
        expect(Math.hypot(tip.x, tip.z)).toBeLessThan(.2);
        expect(tip.y).toBeGreaterThan(-.5);
        expect(tip.y).toBeLessThan(-.12);
      }
      for (const flower of flowers) {
        const [, x, z] = flower.key.split(':').map(Number);
        for (const corner of voxelPartWorldCorners(flower)) {
          if (corner.x < x || corner.z < z || corner.x > x + 1 || corner.z > z + 1
            || corner.y < -.02 || corner.y > .26) throw Error(`Flower left its plot: ${flower.key}`);
        }
      }
    });

    it('drops occasional pebbles on grass with varied sizes and greys', () => {
      const parts = createTerrainDetailParts(patch('grass', 24));
      const pebbles = parts.filter((part) => part.key.includes('grass-pebble'));
      expect(pebbles.length).toBeGreaterThanOrEqual(12);
      expect(new Set(pebbles.map((part) => part.width)).size).toBeGreaterThanOrEqual(3);
      expect(new Set(pebbles.map((part) => part.tint)).size).toBeGreaterThanOrEqual(2);
    });

    it('builds hill stone from formation variants scattered inside the tile', () => {
      const parts = createTerrainDetailParts(patch('hill', 24));
      const rocks = parts.filter((part) => part.key.includes('hill-rock'));
      expect(rocks.length).toBeGreaterThanOrEqual(60);
      const variants = new Set(rocks.map((part) => /hill-rock-v(\d+)/.exec(part.key)?.[1]));
      variants.delete(undefined);
      expect(variants.size).toBeGreaterThanOrEqual(3);
      // Formation anchors move around the tile instead of sitting at one spot.
      expect(new Set(rocks.map((part) => Math.round((part.centerX % 1) * 50))).size)
        .toBeGreaterThanOrEqual(6);
      expect(new Set(rocks.map((part) => part.tint)).size).toBeGreaterThanOrEqual(3);
      expect(new Set(rocks.map((part) => part.width)).size).toBeGreaterThanOrEqual(6);
    });

    it('stays deterministic and bounded per tile', () => {
      const entities = patch('grass', 24);
      const forward = createTerrainDetailParts(entities);
      expect(createTerrainDetailParts([...entities].reverse())).toEqual(forward);
      const perTile = new Map<string, number>();
      for (const part of forward) {
        const tile = part.key.split(':').slice(0, 3).join(':');
        perTile.set(tile, (perTile.get(tile) ?? 0) + 1);
      }
      expect(Math.max(...perTile.values())).toBeLessThanOrEqual(12);
    });
  });

  it('requires no geometry, materials, animation slots or draw lanes to cover open water', () => {
    const snapshot = new AoeVoxelAdapter().createSnapshot(patch('water', 32), 531);
    expect(snapshot.resources.every(r => !/water|ripple/.test(r.key))).toBe(true);
    expect(snapshot.batches.every(b => !b.animation && !b.instanceKeys.length)).toBe(true);
    expect(snapshot.batches.every(b => !b.key.includes('water'))).toBe(true);
  });

  it('keeps excess animated parts in a static fallback lane without dropping any', () => {
    const sample = createTerrainDetailParts(patch('grass'))[0]!;
    const base = {
      ...sample,
      surface: 'matte' as const,
      animation: {
        periodMs: 1500, phaseRadians: 0,
        translationAmplitude: { x: .02, y: .01, z: .01 },
        rotationAmplitude: { x: 0, y: .02, z: 0 },
        scaleAmplitude: { x: 0, y: 0, z: 0 },
      },
    };
    const input = Array.from(
      { length: MAX_ACTIVE_INSTANCE_ANIMATIONS_V1 + 1 },
      (_, index) => ({ ...base, key: `test:overflow:${String(index)}:part` }),
    );
    const batches = makePartBatches(input, 11);
    const animated = batches.find((batch) => batch.key === 'aoe2:batch:matte-animated-parts')!;
    const fallback = batches.find((batch) => batch.key === 'aoe2:batch:matte-parts')!;

    expect(animated.instanceKeys).toHaveLength(MAX_ACTIVE_INSTANCE_ANIMATIONS_V1);
    expect(fallback.instanceKeys).toHaveLength(1);
    expect(new Set([...animated.instanceKeys, ...fallback.instanceKeys])).toEqual(
      new Set(input.map((part) => part.key)),
    );
    expect(fallback.animation).toBeUndefined();
  });

  it('keeps detail inside each flat cell and out of the terrain picking state', () => {
    const entities = Array.from({ length: 64 }, (_, index) => {
      const x = index % 8;
      const z = Math.floor(index / 8);
      const kind: TerrainKind = z < 4
        ? (x < 4 ? 'grass' : 'water')
        : (x < 4 ? 'forest' : 'hill');
      return terrain(kind, x, z);
    });
    const details = createTerrainDetailParts(entities);
    for (const entity of entities) {
      const prefix = `terrain:${String(entity.x)}:${String(entity.y)}:`;
      for (const part of details.filter((candidate) => candidate.key.startsWith(prefix))) {
        const samples = part.animation
          ? Array.from({ length: 65 }, (_, index) => (
              index / 64 * part.animation!.periodMs
            )).flatMap((time) => voxelPartWorldCornersAtTime(part, time))
          : voxelPartWorldCorners(part);
        for (const corner of samples) {
          expect(corner.x).toBeGreaterThanOrEqual(entity.x - 0.01);
          expect(corner.x).toBeLessThanOrEqual(entity.x + 1.01);
          expect(corner.z).toBeGreaterThanOrEqual(entity.y - 0.01);
          expect(corner.z).toBeLessThanOrEqual(entity.y + 1.01);
          expect(corner.y).toBeGreaterThanOrEqual(-0.02);
          expect(corner.y).toBeLessThan(0.5);
        }
      }
    }

    const adapter = new AoeVoxelAdapter();
    const snapshot = adapter.createSnapshot(patch('water', 8), 500);
    expect(snapshot.chunks).toEqual([]);
    expect(adapter.latestHitState()?.entities).toEqual([]);
  });

  it('does not animate or reveal water detail in explored fog', () => {
    const snapshot = new AoeVoxelAdapter().createSnapshot(patch('water', 8), 500, {
      frame: {
        tick: 10,
        playerId: 1,
        seed: 'terrain-detail-fog',
        mapWidth: 8,
        mapHeight: 8,
        visibleCells: [],
        exploredCells: Array.from({ length: 64 }, (_, index) => index),
        recentUnitDeaths: [],
        projectiles: [],
      },
      placementPreview: null,
      selectionPreviewEntityIds: [],
    });
    const terrainKeys = snapshot.batches
      .flatMap((batch) => batch.instanceKeys)
      .filter((key) => key.startsWith('terrain:'));

    expect(terrainKeys).toEqual([]);
    expect(snapshot.batches.every(batch => !batch.animation)).toBe(true);
  });
});
