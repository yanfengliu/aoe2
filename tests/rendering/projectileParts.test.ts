import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import type { ProjectedFrameView, ProjectedProjectileView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { createAoeVoxelOverlayParts, type VoxelOverlayEntity } from '../../src/rendering/voxel/aoeVoxelOverlayParts';
import { createProjectileParts } from '../../src/rendering/voxel/aoeVoxelProjectileParts';

function frame(
  projectiles: ProjectedProjectileView[],
  tick = 10,
): ProjectedFrameView {
  return {
    tick,
    playerId: 1,
    seed: 'projectile-parts',
    mapWidth: 32,
    mapHeight: 32,
    visibleCells: [],
    exploredCells: [],
    recentUnitDeaths: [],
    projectiles,
  };
}

function shot(overrides: Partial<ProjectedProjectileView> = {}): ProjectedProjectileView {
  return {
    id: 1,
    originX: 4,
    originY: 4,
    aimX: 12,
    aimY: 4,
    launchTick: 0,
    impactTick: 10,
    visual: 'arrow',
    ...overrides,
  };
}

// Inspect the production snapshot. A group of differently sized cubes
// could pass a heading test while still drawing a blunt, stepped head.
function arrowAt(tick: number, alpha = 0, direction: Partial<ProjectedProjectileView> = {}) {
  const adapter = new AoeVoxelAdapter({ models: true });
  const snapshot = adapter.createSnapshot([], tick * 100, {
    frame: frame([shot({ fromBuilding: true, ...direction })], tick),
    projectileAlpha: alpha, placementPreview: null, selectionPreviewEntityIds: [],
  });
  const batch = snapshot.batches.find(b => b.instanceKeys.includes('ui:projectile:1'))!;
  const geometry = snapshot.resources.find(r => r.key === batch.geometryKey);
  if (geometry?.kind !== 'geometry') throw Error('Missing arrow mesh');
  const material = snapshot.resources.find(r => r.key === batch.materialKey);
  const pivot = new Vector3().copy(geometry.pivot);
  const matrix = new Matrix4().fromArray(batch.matrices, 16 * batch.instanceKeys.indexOf('ui:projectile:1'));
  const vertices = Array.from(geometry.indices, i => {
    const local = new Vector3().fromArray(geometry.positions, i * 3).sub(pivot);
    return { local, world: local.clone().applyMatrix4(matrix), tint: geometry.colors?.slice(i * 3, i * 3 + 3) };
  });
  return { vertices, matrix, material };
}

describe('projectile rendering', () => {
  it('draws nothing when the sky is empty', () => {
    expect(createProjectileParts(frame([]))).toEqual([]);
    expect(createProjectileParts(null)).toEqual([]);
  });

  it('places the shot along its flight path according to the tick', () => {
    // Half way through a 10-tick flight from x=4 to x=12. Positions are
    // cell-centered, matching where units are drawn.
    const [part] = createProjectileParts(frame([shot()], 5));
    expect(part).toBeDefined();
    expect(part!.centerX).toBeCloseTo(8.5, 6);
    expect(part!.centerZ).toBeCloseTo(4.5, 6);
  });

  it('moves the shot forward as ticks advance, and never past its aim point', () => {
    const at = (tick: number) => createProjectileParts(frame([shot()], tick))[0]!.centerX;
    expect(at(0)).toBeCloseTo(4.5, 6);
    expect(at(2)).toBeGreaterThan(at(0));
    expect(at(7)).toBeGreaterThan(at(2));
    expect(at(10)).toBeCloseTo(12.5, 6);
    // A frame past impact clamps to the aim point rather than overshooting.
    expect(at(40)).toBeCloseTo(12.5, 6);
  });

  it('arcs the shot above the ground and brings it back down', () => {
    const height = (tick: number) => createProjectileParts(frame([shot()], tick))[0]!.centerY;
    // Rises through the first half, falls through the second.
    expect(height(5)).toBeGreaterThan(height(0));
    expect(height(5)).toBeGreaterThan(height(10));
    // Never underground.
    for (let tick = 0; tick <= 10; tick += 1) expect(height(tick)).toBeGreaterThan(0);
  });

  it('points the shot along its direction of travel', () => {
    const east = createProjectileParts(frame([shot()], 5))[0]!;
    const north = createProjectileParts(
      frame([shot({ aimX: 4, aimY: -4 })], 5),
    )[0]!;
    expect(east.yaw ?? 0).not.toBeCloseTo(north.yaw ?? 0, 3);
  });

  it('flies a slim, fletched arrow from above the wall and pitches its head down towards impact', () => {
    const flight = [shot({ fromBuilding: true })];
    const launch = createProjectileParts(frame(flight, 0))[0]!;
    expect(launch.centerY).toBeGreaterThan(1.5);
    const { vertices, matrix, material } = arrowAt(8);
    const shaft = new Vector3().setFromMatrixPosition(matrix);
    const tip = vertices.reduce((a, b) => a.local.z > b.local.z ? a : b);
    const feather = vertices.reduce((a, b) => a.local.z < b.local.z ? a : b);
    expect(tip.world.x).toBeGreaterThan(shaft.x);
    expect(tip.world.y).toBeLessThan(shaft.y);
    expect(feather.world.x).toBeLessThan(shaft.x);
    expect(feather.world.y).toBeGreaterThan(shaft.y);
    expect(material).toMatchObject({ vertexColors: true });
    expect(tip.tint).not.toEqual(feather.tint);
    const middle = vertices.filter(v => Math.abs(v.local.z) < .29);
    expect(middle.length).toBeGreaterThan(0);
    const width = Math.max(...middle.map(v => Math.hypot(v.local.x, v.local.y)));
    expect(2 * width * new Vector3().setFromMatrixScale(matrix).x).toBeLessThan(.05);
    const between = createProjectileParts(frame(flight, 5), .5)[0]!;
    expect(between.centerX).toBeCloseTo(8.9);
  });

  it('has one sharp tip, a wider blade, and separated vanes sweeping back from the shaft', () => {
    const { vertices } = arrowAt(5);
    const tip = Math.max(...vertices.map(v => v.local.z));
    const ring = vertices.filter(v => v.local.z === tip);
    expect(ring.every(({ local }) => Math.hypot(local.x, local.y) < .001)).toBe(true);
    expect(vertices.some(({ local: p }) => p.z > .29 && Math.abs(p.x) > .3)).toBe(true);
    const vanes = vertices.filter(({ local: p }) => p.z < -.3 && Math.hypot(p.x, p.y) > .3);
    const angles = vanes.map(({ local: p }) => Math.atan2(p.y, p.x).toFixed(2));
    expect(new Set(angles).size).toBeGreaterThanOrEqual(3);
    // The surface that reaches the rasterizer must survive float32 packing.
    for (let i = 0; i < vertices.length; i += 3) {
      const [a, b, c] = vertices.slice(i, i + 3).map(v => v.world);
      expect(b.clone().sub(a).cross(c.clone().sub(a)).length()).toBeGreaterThan(1e-8);
    }
  });

  it('keeps the point aligned with the flight tangent in every quadrant', () => {
    for (const dx of [-3, 0, 3]) for (const dy of [-3, 0, 3]) {
      if (!dx && !dy) continue;
      const direction = { aimX: 4 + dx, aimY: 4 + dy };
      const { matrix } = arrowAt(6, 0, direction);
      const forward = new Vector3(0, 0, 1).transformDirection(matrix);
      const at = (t: number) => {
        const p = createProjectileParts(frame([shot({ fromBuilding: true, ...direction })], t))[0]!;
        return new Vector3(p.centerX, p.centerY, p.centerZ);
      };
      expect(forward.dot(at(7).sub(at(5)).normalize())).toBeCloseTo(1, 5);
    }
  });

  it('removes the whole arrow as interpolation carries it into fog, and removes it on impact', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const keys = (tick: number, alpha: number, visibleCells: number[], inFlight = true) => {
      const snapshot = adapter.createSnapshot([], (tick + alpha) * 100, {
        frame: { ...frame(inFlight ? [shot({ fromBuilding: true })] : [], tick), visibleCells },
        projectileAlpha: alpha, placementPreview: null, selectionPreviewEntityIds: [],
      });
      return snapshot.batches.flatMap(b => b.instanceKeys).filter(k => k.startsWith('ui:projectile:'));
    };
    // At tick 6 the shaft is in cell 8. At 6.5 it is in cell 9.
    const visible = [4 * 32 + 8];
    expect(keys(6, 0, visible)).toEqual(['ui:projectile:1']);
    expect(keys(6, .5, visible)).toEqual([]);
    expect(keys(6, .75, [...visible, 4 * 32 + 9])).toEqual(['ui:projectile:1']);
    expect(keys(10, 0, visible, false)).toEqual([]);
  });

  it('gives each projectile class its own look', () => {
    const kinds: Array<ProjectedProjectileView['visual']> = [
      'arrow', 'bolt', 'stone', 'boulder', 'cannonball',
    ];
    const parts = kinds.map((visual) => createProjectileParts(
      frame([shot({ visual })], 5),
    )[0]!);
    // Siege ordnance reads heavier than an arrow.
    const byKind = new Map(kinds.map((kind, index) => [kind, parts[index]!]));
    expect(byKind.get('boulder')!.width).toBeGreaterThan(byKind.get('arrow')!.width);
    expect(byKind.get('stone')!.width).toBeGreaterThan(byKind.get('arrow')!.width);
    expect(byKind.get('cannonball')!.tint).not.toBe(byKind.get('arrow')!.tint);
    // An arrow is a shaft: longer than it is wide.
    expect(byKind.get('arrow')!.depth).toBeGreaterThan(byKind.get('arrow')!.width);
  });

  it('keys every part uniquely and stably so instancing stays coherent', () => {
    const parts = createProjectileParts(frame([
      shot({ id: 1 }),
      shot({ id: 2, originY: 9, aimY: 9 }),
      shot({ id: 3, originY: 14, aimY: 14 }),
    ], 5));
    expect(parts).toHaveLength(3);
    expect(new Set(parts.map((part) => part.key)).size).toBe(parts.length);
    // Same shot, same frame -> identical key.
    const again = createProjectileParts(frame([shot({ id: 1 })], 5));
    expect(again[0]!.key).toBe(parts[0]!.key);
  });

  it('draws a zero-length flight without producing a degenerate box', () => {
    const parts = createProjectileParts(frame([
      shot({ originX: 5, originY: 5, aimX: 5, aimY: 5, launchTick: 3, impactTick: 3 }),
    ], 3));
    expect(parts.length).toBeGreaterThan(0);
    expect(parts[0]!.width).toBeGreaterThan(0);
    expect(parts[0]!.height).toBeGreaterThan(0);
    expect(parts[0]!.depth).toBeGreaterThan(0);
    expect(Number.isFinite(parts[0]!.yaw ?? 0)).toBe(true);
  });
});

// Exercise the same visible-building list used by the production overlay.
const clearSky = Array.from({ length: 32 * 32 }, (_, i) => i);
const source: VoxelOverlayEntity = {
  entity: {
    id: 91, kind: 'building', layer: 'building', entityType: 'town-center', owner: 1,
    x: 4, y: 4, footprintWidth: 4, footprintHeight: 4, size: 4, tint: 0xffffff,
    visualVariant: 'complete', currentHp: 2400, maxHp: 2400, selected: false, isMemory: false,
  },
  identity: 'town', ground: 0, visualTop: 3.5, parts: [],
};
function volley(count: number, aimX = 12, aimY = 5) {
  return Array.from({ length: count }, (_, index) => shot({ id: index + 12, fromBuilding: true, aimX, aimY }));
}
function arrows(
  shots: ProjectedProjectileView[], time: number, sources = [source], visibleCells = clearSky,
) {
  const tick = Math.floor(time);
  return createAoeVoxelOverlayParts(sources, {
    frame: { ...frame(shots, tick), visibleCells },
    placementPreview: null, projectileAlpha: time - tick, selectionPreviewEntityIds: [],
  }).filter(part => part.surface === 'arrow');
}

describe('garrison volleys', () => {
  it('spaces the full crew along the flight as well as across it without losing a shot', () => {
    const full = volley(10, 12, 6);
    const start = arrows(full, 0);
    const middle = arrows(full, 5);
    const fractions = middle.map((part, i) =>
      (part.centerX - start[i]!.centerX) / (12.5 - start[i]!.centerX));
    expect(Math.max(...fractions) - Math.min(...fractions)).toBeGreaterThan(.1);
    for (const t of fractions) expect(t).toBeGreaterThan(.4);
    for (const t of fractions) expect(t).toBeLessThan(.6);
  });

  it.each([1, 2, 5, 10])('launches %i distinct arrows from the facing side and converges at the recorded aim', count => {
    const shots = volley(count);
    for (const tick of [0, 3.5, 6, 8]) {
      const flying = arrows(shots, tick);
      expect(flying).toHaveLength(count);
      expect(flying.map(p => p.key)).toEqual(shots.map(s => 'ui:projectile:' + s.id));
      const positions = new Set(flying.map(p => [p.centerX, p.centerY, p.centerZ].join(',')));
      expect(positions.size).toBe(count);
      if (tick === 0) for (const p of flying) {
        expect(p.centerX).toBeGreaterThan(6);
        expect(p.centerX).toBeLessThanOrEqual(8);
        expect(p.centerZ).toBeGreaterThan(4);
        expect(p.centerZ).toBeLessThan(8);
        expect(p.centerY).toBeGreaterThan(1.5);
      }
    }
    for (const p of arrows(shots, 10)) {
      expect(p.centerX).toBeCloseTo(12.5);
      expect(p.centerY).toBeCloseTo(.42);
      expect(p.centerZ).toBeCloseTo(5.5);
    }
  });

  it('keeps each shaft tangent to its own path, even directly behind or beside the building', () => {
    for (const [x, y] of [[1, 5], [5, 1], [6, 8], [12, 12], [12, 1]]) {
      const shots = volley(5, x, y);
      const a = arrows(shots, 3);
      const b = arrows(shots, 4);
      const c = arrows(shots, 5);
      expect(b).toHaveLength(5);
      for (const [i, shaft] of b.entries()) {
        const yaw = shaft.yaw!;
        const pitch = shaft.pitch!;
        const heading = new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
        const path = new Vector3(c[i]!.centerX - a[i]!.centerX, c[i]!.centerY - a[i]!.centerY, c[i]!.centerZ - a[i]!.centerZ);
        expect(heading.dot(path.normalize())).toBeCloseTo(1, 5);
      }
    }
  });

  it('keeps unrelated shots independent and never reads a remembered firing position', () => {
    const crew = volley(5);
    const other = [shot({ id: 1 }), shot({ id: 2, fromBuilding: true, launchTick: 1 })];
    expect(arrows([...other, ...crew], 5).slice(2)).toEqual(arrows(crew, 5));
    const remembered = { ...source, entity: { ...source.entity, isMemory: true } };
    expect(arrows(crew, 5, [remembered])).toEqual(arrows(crew, 5, []));
    expect(arrows([other[0]!], 5)).toEqual(createProjectileParts(frame([other[0]!], 5)));
  });

  it('hides a port or a flight through fog even while the recorded anchor cell remains visible', () => {
    const single = volley(1, 12, 4);
    // The origin cell and the interpolated route have independent sight checks.
    expect(arrows(single, 0, [source], [4 * 32 + 4])).toEqual([]);
    expect(arrows(single, 5, [source], [4 * 32 + 8])).toEqual([]);
    const center = arrows(single, 5.5)[0]!;
    const display = Math.floor(center.centerZ - .5) * 32 + Math.floor(center.centerX - .5);
    expect(arrows(single, 5.5, [source], [4 * 32 + 8, display])).toHaveLength(1);
  });
});
