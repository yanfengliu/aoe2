import { expect, it } from 'vitest';
import { ISO_TILE_HEIGHT } from '../../src/rendering/isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../../src/rendering/voxel/aoeVoxelGeometry';
import { type InstancedMesh, Box3, Color, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster,
  Scene, Vector3, Vector4 } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { trimBuildingFaces } from '../../src/rendering/foundry/buildingFaces';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { flues } from '../../src/rendering/foundry/hearth';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';

it('anchors each chimney to the actual soot cap or forge lip, clear in full and trimmed geometry', () => {
  const tint = new Color(), vertex = new Vector3(), down = new Vector3(0, -1, 0);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const found: ArtworkId[] = [];
  try {
    for (const key of Object.keys(artwork) as ArtworkId[]) {
      const model = artwork[key];
      if (!model.hull || model.rig) continue;
      const { geometry } = decodeArtwork(model, undefined, key);
      try {
        const { finish, position, color } = geometry.attributes;
        const mouth = new Box3();
        for (let i = 0; i < position.count; i++) {
          if (finish.getX(i) === Finish.stone && tint.fromBufferAttribute(color, i).getHex() === 0x201f1a) {
            mouth.expandByPoint(vertex.fromBufferAttribute(position, i));
          }
        }
        if (mouth.isEmpty() && key !== 'forge') continue;
        found.push(key);
        expect(flues[key], key).toBeDefined();
        const [x, y, z] = flues[key]!;
        if (key !== 'forge') {
          const center = mouth.getCenter(new Vector3()).setY(mouth.max.y);
          expect(center.distanceTo(new Vector3(x, y, z)), key).toBeLessThan(0.001);
        }
        const mesh = new Mesh(geometry, material);
        const topAt = (dx: number, dz: number) => new Raycaster(
          new Vector3(x + dx, 12, z + dz), down,
        ).intersectObject(mesh)[0]?.point.y;
        for (const trim of [false, true]) {
          if (trim) trimBuildingFaces(geometry);
          if (key === 'forge') {
            expect(topAt(0, 0)).toBeCloseTo(y - 0.101, 2);
            for (const [dx, dz] of [[-0.25, 0], [0.25, 0], [0, 0.25], [0, -0.25]]) {
              expect(topAt(dx, dz)).toBeCloseTo(y, 3);
            }
          } else expect(topAt(0, 0), key).toBeCloseTo(y, 3);
        }
      } finally {
        geometry.dispose();
      }
    }
    expect(found).toHaveLength(8);
    expect(Object.keys(flues).sort()).toEqual(found.sort());
  } finally {
    material.dispose();
  }
});

const hall: ProjectedEntityView = {
  id: 32, kind: 'building', layer: 'building', entityType: 'town-center', owner: 1,
  x: 8, y: 9, tint: 0x3065be, generation: 0, footprintHeight: 4, footprintWidth: 4,
  size: 1, currentHp: 120, maxHp: 120, visualVariant: 'complete', isMemory: false, selected: false,
};

it('draws a district of overlapping chimney plumes in depth order without allocating batch textures', () => {
  const { scene, models, adapter } = settlement();
  function present(n: number) {
    adapter.createSnapshot(Array.from({ length: n }, (_, i) => ({
      ...hall, id: 100 + i, x: hall.x + i * 3, y: hall.y + i * 3,
    })), 210);
    models.update(adapter.modelFrame());
    const mesh = scene.getObjectByName('Foundry smoke') as InstancedMesh;
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.count).toBe(n * 4);
    expect(scene.children.filter(obj => obj.name === mesh.name)).toEqual([mesh]);
    expect(mesh.visible).toBe(n > 0);
    return mesh;
  }
  try {
    const first = present(1);
    let retired = false;
    first.addEventListener('dispose', () => { retired = true; });
    const busy = present(40);
    expect(retired).toBe(true);
    const matrix = new Matrix4();
    let depth = -Infinity;
    const color = busy.geometry.getAttribute('color');
    expect(color.itemSize).toBe(4);
    for (let i = 0; i < busy.count; i++) {
      busy.getMatrixAt(i, matrix);
      const [x, y, z] = matrix.elements.slice(12);
      const next = x + z + y * ISO_TILE_HEIGHT / rise;
      expect(next).toBeGreaterThanOrEqual(depth - 1e-5);
      expect(color.getW(i)).toBeLessThan(0.3);
      depth = next;
    }
    expect(present(0)).toBe(busy);
    expect(present(1)).toBe(busy);
  } finally {
    models.dispose();
  }
});

function settlement() {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  function sample(t: number, changes: Partial<ProjectedEntityView> = {}) {
    adapter.createSnapshot([{ ...hall, ...changes }], t);
    models.update(adapter.modelFrame());
    const smoke = scene.getObjectByName('Foundry smoke') as InstancedMesh;
    const puffs = [];
    for (let i = 0; i < smoke.count; i++) {
      const matrix = new Matrix4();
      smoke.getMatrixAt(i, matrix);
      puffs.push({
        position: new Vector3().setFromMatrixPosition(matrix),
        size: new Vector3().setFromMatrixScale(matrix).x,
        color: new Vector4().fromArray(smoke.geometry.getAttribute('color').array, i * 4),
      });
    }
    return puffs;
  }
  return { sample, models, scene, adapter };
}

it('lets wisps rise and thin from a lit chimney without fire, new click surfaces or wall-clock drift', () => {
  const { sample, models } = settlement();
  try {
    const first = sample(0);
    expect(first.length).toBeGreaterThan(1);
    expect(first.length).toBeLessThanOrEqual(4);
    expect(models.stats().fires).toBe(0);
    expect(models.surfaces.outlines(0)).toHaveLength(1);
    expect(first.some(({ color }) => color.w > 0.05)).toBe(true);
    for (const { color } of first) {
      expect(Math.min(color.x, color.y, color.z)).toBeGreaterThan(0.4);
      expect(color.w).toBeGreaterThanOrEqual(0);
      expect(color.w).toBeLessThan(0.3);
    }
    expect(sample(0)).toEqual(first);
    expect(models.stats().matrixWrites).toBe(0);
    const later = sample(200);
    expect(later.some(({ position, size, color }, i) =>
      position.y > first[i].position.y && size > first[i].size && color.w < first[i].color.w)).toBe(true);
    expect(sample(0, { id: 67 })).toEqual(first);
    expect(sample(0, { x: 20 }).map(p => p.position.y)).not.toEqual(first.map(p => p.position.y));
  } finally {
    models.dispose();
  }
});

it('keeps domestic smoke off remembered buildings, open construction, unvented roofs and damage fires', () => {
  const { sample, models, scene, adapter } = settlement();
  try {
    expect(sample(0)).not.toHaveLength(0);
    expect(sample(0, { isMemory: true })).toEqual([]);
    expect(sample(0, { visualVariant: 'construction' })).toEqual([]);
    expect(sample(0, { architecture: 'east-asian' })).toEqual([]);
    const preview = {
      active: true, buildingType: 'blacksmith' as const, cellX: 3, cellY: 6,
      width: 3, height: 3, isValid: true,
    };
    models.update({ ...adapter.modelFrame()!, entities: [], preview });
    expect(scene.getObjectByName('Foundry preview')!.visible).toBe(true);
    expect(scene.getObjectByName('Foundry smoke')!.visible).toBe(false);
    const fire = sample(0, { visualVariant: 'damaged', currentHp: 10 });
    expect(models.stats().fires).toBe(3);
    expect(fire.length).toBeGreaterThan(0);
    expect(fire.every(({ color }) => Math.min(color.x, color.y, color.z) < 0.4)).toBe(true);
  } finally {
    models.dispose();
  }
});
