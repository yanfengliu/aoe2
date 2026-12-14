import { expect, it } from 'vitest';
import { type BatchedMesh, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Scene, Vector3 } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { ISO_TILE_WIDTH, ISO_TILE_HEIGHT } from '../../src/rendering/isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../../src/rendering/voxel/aoeVoxelGeometry';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';

const stable: ProjectedEntityView = {
  id: 14,
  kind: 'building',
  layer: 'building',
  entityType: 'stable',
  owner: 1,
  x: 4,
  y: 10,
  tint: 0x3065be,
  generation: 0,
  footprintHeight: 3,
  footprintWidth: 3,
  size: 1,
  currentHp: 120,
  maxHp: 120,
  visualVariant: 'complete',
  isMemory: false,
  selected: false,
};

function yard() {
  const scene = new Scene(),
    models = new WorldModels(scene),
    adapter = new AoeVoxelAdapter({ models: true });
  const draw = (entity: ProjectedEntityView, t: number) => {
    adapter.createSnapshot([entity], t);
    const frame = adapter.modelFrame()!;
    models.update(frame);
    return frame.entities[0];
  };
  const matrix = (name: string) =>
    (scene.getObjectByName('Foundry ' + name) as BatchedMesh).getMatrixAt(0, new Matrix4());
  return { models, matrix, draw };
}

it('keeps the horse and paddock in one building selection and shows no live occupant in fog', () => {
  const { models, matrix, draw } = yard();
  try {
    const item = draw(stable, 0);
    expect(models.stats().actors).toBe(1);
    expect(models.stats().triangles).toBeLessThan(12000);
    expect(models.stats().scenery).toBe(1);
    expect(models.inspectMatrix(item.identity, 'model-body')).toEqual(matrix('scenery').elements);
    const rings = models.surfaces.outlines(0)!;
    expect(rings).toHaveLength(2);
    const [horse] = rings;
    const x = horse.reduce((sum, p) => sum + p.x, 0) / horse.length;
    const y = horse.reduce((sum, p) => sum + p.y, 0) / horse.length;
    // Compare this exact hit with a ray through the empty stall. A hit
    // on the building alone can still pass a simple non-null assertion.
    const { geometry } = decodeArtwork(artwork.stable);
    const material = new MeshBasicMaterial({ side: DoubleSide });
    try {
      const stall = new Mesh(geometry, material);
      stall.matrixWorld.copy(matrix('scenery'));
      const height = 5;
      const center = (y + height * rise) / ISO_TILE_HEIGHT;
      const offset = x / ISO_TILE_WIDTH;
      const direction = -rise / ISO_TILE_HEIGHT;
      const ray = new Raycaster(
        new Vector3(center + offset, height, center - offset),
        new Vector3(direction, -1, direction).normalize(),
      );
      const without = ray.intersectObject(stall)[0]?.point.y ?? 0;
      expect(models.surfaces.height(0, stable, x, y)).toBeGreaterThan(without + 0.03);
    } finally {
      material.dispose();
      geometry.dispose();
    }
    draw({ ...stable, isMemory: true }, 590);
    expect(models.stats().actors).toBe(0);
    expect(models.surfaces.outlines(0)).toBeUndefined();
    draw({ ...stable, visualVariant: 'damaged' }, 960);
    expect(models.stats().actors).toBe(1);
    expect(models.surfaces.outlines(0)).toHaveLength(2);
  } finally {
    models.dispose();
  }
});

it('lays individual clay tiles over the stalls and preserves the rectangular yard', () => {
  const { geometry } = decodeArtwork(artwork.stable, undefined, 'stable');
  try {
    const surface = geometry.getAttribute('finish'),
      heraldry = geometry.getAttribute('heraldry');
    let tiles = 0,
      dye = 0,
      ground = 0;
    const p = geometry.getAttribute('position');
    for (let k = 0; k < surface.count; k++) {
      if (p.getY(k) < 0.081 && surface.getX(k) === Finish.stone) ground++;
      if (surface.getX(k) === Finish.roof) tiles++;
      if (heraldry.getX(k)) dye++;
    }
    expect(tiles).toBeGreaterThan(400);
    expect(ground).toBeGreaterThan(65);
    expect(dye).toBeGreaterThan(24);
    expect(artwork.stable.size[0]).toBeCloseTo(3.09, 4);
    expect(artwork.stable.size[2]).toBeCloseTo(2.887, 4);
  } finally {
    geometry.dispose();
  }
});

it('keeps hooves on the floor as the unsaddled horse looks around inside the stable yard', () => {
  const { draw, matrix, models } = yard();
  const atlas = new PoseAtlas(1);
  try {
    draw(stable, 0);
    const key = 'paddockHorse';
    expect(artwork).toHaveProperty(key);
    const model = artwork[key];
    const local = matrix('scenery').invert().multiply(matrix('actors'));
    for (const detail of [undefined, 'field'] as const) {
      const { geometry, rig } = decodeArtwork(model, detail, key);
      try {
        const p = geometry.getAttribute('position'),
          skin = geometry.getAttribute('joints'),
          finish = geometry.getAttribute('finish');
        const point = new Vector3(),
          hooves = [0, 0, 0, 0];
        let nearest = Infinity,
          farthest = -Infinity,
          floor = Infinity,
          ceiling = -Infinity;
        let movement = 0,
          divider = Infinity,
          wall = -Infinity;
        const first = new Vector3();
        let tip = 0;
        for (const i of geometry.index!.array) if (p.getZ(i) > p.getZ(tip)) tip = i;
        expect(finish.array.filter((v) => v === Finish.fur).length).toBeGreaterThan(100);
        const active = new Set(geometry.index!.array);
        for (let step = 0; step < 32; step++) {
          atlas.write(0, rig!, step / 32, 0, 0, 0, 0, false);
          hooves.fill(Infinity);
          for (const i of active) {
            point.fromBufferAttribute(p, i);
            const which = (point.x > 0 ? 1 : 0) + (point.z > 0 ? 2 : 0);
            atlas.deform(0, point, skin.getX(i), skin.getY(i), skin.getZ(i));
            point.applyMatrix4(local);
            if (i === tip) {
              if (step === 0) first.copy(point);
              else movement = Math.max(movement, point.distanceTo(first));
            }
            if (point.z <= 0.658) {
              divider = Math.min(divider, point.x);
              wall = Math.max(wall, point.x);
            }
            nearest = Math.min(nearest, point.z);
            farthest = Math.max(farthest, point.z);
            hooves[which] = Math.min(hooves[which], point.y);
          }
          floor = Math.min(floor, ...hooves);
          ceiling = Math.max(ceiling, ...hooves);
        }
        expect(divider).toBeGreaterThan(0.088);
        expect(wall).toBeLessThan(1.273);
        expect(nearest).toBeGreaterThan(-1.24);
        expect(farthest).toBeLessThan(1.26);
        expect(movement).toBeGreaterThan(0.025);
        expect(floor).toBeGreaterThan(0.057);
        expect(ceiling).toBeLessThan(0.097);
      } finally {
        geometry.dispose();
      }
    }
  } finally {
    models.dispose();
    atlas.dispose();
  }
});

it('leaves a shallow pool open below the stone rim in front of the stall', () => {
  const { geometry } = decodeArtwork(artwork.stable, undefined, 'stable');
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const trough = new Mesh(geometry, material);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  const top = (offset: number) => {
    ray.ray.origin.set(-0.808 + offset, 0.674, 0.897);
    const first = ray.intersectObject(trough)[0];
    return first.point.y;
  };
  try {
    const lip = Math.min(top(-0.365), top(0.365));
    for (const dx of [-0.245, 0, 0.245]) {
      const depth = lip - top(dx);
      expect(depth).toBeGreaterThan(0.016);
      expect(depth).toBeLessThan(0.069);
    }
  } finally {
    geometry.dispose();
    material.dispose();
  }
});
