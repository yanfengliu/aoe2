import { expect, it } from 'vitest';
import { type BatchedMesh, FrontSide, Matrix4, Scene, Vector3 } from 'three';
import type { BuildingType, ProjectedEntityView } from '../../src/game/simulation/types';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { ISO_TILE_HEIGHT } from '../../src/rendering/isometricProjection';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { AOE_DAYLIGHT } from '../../src/rendering/voxel/aoeVoxelDaylight';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../../src/rendering/voxel/aoeVoxelGeometry';

const hall = (type: BuildingType, size = 3): ProjectedEntityView => ({
  id: 6,
  entityType: type,
  layer: 'building',
  kind: 'building',
  x: 5,
  y: 5,
  owner: 1,
  tint: 0x5482c6,
  generation: 0,
  footprintHeight: size,
  footprintWidth: size,
  size,
  currentHp: 40,
  maxHp: 40,
  visualVariant: 'complete',
  isMemory: false,
  selected: false,
});

function compare(
  check: (full: WorldModels, fixed: WorldModels, draw: (e: ProjectedEntityView) => [BatchedMesh, BatchedMesh]) => void,
) {
  const a = new Scene(),
    b = new Scene();
  const full = new WorldModels(a),
    fixed = new WorldModels(b, 'isometric');
  const adapter = new AoeVoxelAdapter({ models: true });
  try {
    check(full, fixed, (entity) => {
      adapter.createSnapshot([entity], 0);
      const frame = adapter.modelFrame();
      full.update(frame, true);
      fixed.update(frame, true);
      const name = entity.isMemory ? 'Foundry memory' : 'Foundry scenery';
      return [a.getObjectByName(name) as BatchedMesh, b.getObjectByName(name) as BatchedMesh];
    });
  } finally {
    full.dispose();
    fixed.dispose();
  }
}

function snapshot(mesh: BatchedMesh, slot = 0) {
  const { indexStart, indexCount, vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(slot))!;
  const indices = mesh.geometry.index!.array.subarray(indexStart, indexStart + indexCount);
  const transform = mesh.getMatrixAt(slot, new Matrix4());
  const points = Array.from({ length: vertexCount }, (_, i) =>
    new Vector3().fromBufferAttribute(mesh.geometry.attributes.position, vertexStart + i).applyMatrix4(transform),
  );
  return { indices, points, base: vertexStart };
}

// Check coverage against the two actual world directions after placement,
// independently of the conservative angle bounds used during mesh upload.
function retained(full: BatchedMesh, subset: BatchedMesh) {
  const a = snapshot(full),
    b = snapshot(subset);
  expect(b.points.length).toBe(a.points.length);
  const camera = new Vector3(1, ISO_TILE_HEIGHT / rise, 1);
  const sun = new Vector3().copy(AOE_DAYLIGHT.sunOffset);
  const normal = new Vector3(),
    edge = new Vector3();
  let j = 0;
  for (let i = 0; i < a.indices.length; i += 3) {
    const u = a.indices[i] - a.base,
      v = a.indices[i + 1] - a.base,
      w = a.indices[i + 2] - a.base;
    if (
      j < b.indices.length &&
      b.indices[j] - b.base === u &&
      b.indices[j + 1] - b.base === v &&
      b.indices[j + 2] - b.base === w
    ) {
      j += 3;
      continue;
    }
    normal.subVectors(a.points[v], a.points[u]).cross(edge.subVectors(a.points[w], a.points[u]));
    if (normal.dot(camera) > 0 || normal.dot(sun) < 0) throw Error('Lost a visible face or a shadow caster');
  }
  expect(j).toBe(b.indices.length);
  return 1 - b.indices.length / a.indices.length;
}

it('omits hidden faces from the fixed view without touching visible or shadow-casting triangles', () => {
  compare((_, __, draw) => {
    let saved = 0;
    const cases: [BuildingType, number][] = [
      ['town-center', 4],
      ['castle', 4],
      ['wonder', 4],
      ['mill', 2],
      ['house', 2],
      ['mining-camp', 2],
      ['lumber-camp', 2],
      ['blacksmith', 3],
      ['archery-range', 3],
      ['siege-workshop', 3],
      ['market', 3],
      ['barracks', 3],
      ['monastery', 3],
      ['dock', 3],
      ['stable', 3],
    ];
    for (const [type, n] of cases) {
      const [a, b] = draw(hall(type, n));
      expect(b.material).toMatchObject({ side: FrontSide, shadowSide: null });
      saved += retained(a, b);
      if (type === 'mill') expect(snapshot(b, 1).indices.length).toBe(snapshot(a, 1).indices.length);
    }
    expect(saved / cases.length).toBeGreaterThan(0.21);
  });
});
it('keeps the full view click surface around every opening in a forge', () => {
  compare((full, fixed, draw) => {
    const e = hall('blacksmith');
    const [a, b] = draw(e);
    let inside = 0;
    for (let x = -78; x <= 78; x += 12)
      for (let y = 82; y <= 264; y += 12) {
        const result = full.surfaces.height(0, e, x, y);
        if (result != null) inside++;
        expect(fixed.surfaces.height(0, e, x, y)).toBe(result);
      }
    expect(inside).toBeGreaterThan(36);
    expect(retained(a, b)).toBeGreaterThan(0.18);
  });
});
it('separates scaled variants in the same batch and keeps the full faces when the angle is outside the bound', () => {
  compare((_, __, draw) => {
    for (const n of [3, 16, 3]) {
      const [a, b] = draw(hall('blacksmith', n));
      const skipped = retained(a, b);
      if (n === 3) expect(skipped).toBeGreaterThan(0.18);
      else expect(skipped).toBe(0);
    }
    const [a, b] = draw({ ...hall('stone-gate', 1), footprintHeight: 4 });
    expect(retained(a, b)).toBe(0);
  });
});
