import { describe, expect, it } from 'vitest';
import { Matrix4, Scene, type BatchedMesh } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { resourceFit } from '../../src/rendering/foundry/modelShape';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { projectVoxelPointToIso } from '../../src/rendering/voxel/aoeVoxelGeometry';

type Ore = 'stone-mine' | 'gold-mine';
function ore(entityType: Ore, x: number, y: number): ProjectedEntityView {
  return {
    id: 1 + 60 * y + x,
    entityType,
    x,
    y,
    generation: 0,
    owner: null,
    kind: 'resource',
    layer: 'resource',
    size: 0.8,
    tint: 0xa0a090,
    footprintWidth: 1,
    footprintHeight: 1,
    visualVariant: 'default',
    isMemory: false,
    selected: false,
    currentHp: null,
    maxHp: null,
  };
}

describe.each(['stone-mine', 'gold-mine'] as const)('%s outcrops', (type) => {
  it('breaks up small deposits with distinct rock profiles which do not change under fog or selection', () => {
    const pick = (x: number, y: number) => modelFor(ore(type, x, y))!;
    const forms = new Set<ArtworkId>();
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 14; x++) {
        const here = pick(x, y);
        expect(here).toBeDefined();
        expect(modelFor({ ...ore(type, x, y), id: 789, generation: 2, isMemory: true })).toBe(here);
        expect(modelFor({ ...ore(type, x, y), selected: true })).toBe(here);
        expect(here).not.toBe(pick(x + 1, y));
        expect(here).not.toBe(pick(x, y + 1));
        expect(new Set([here, pick(x + 1, y), pick(x, y + 1), pick(x + 1, y + 1)]).size).toBeGreaterThanOrEqual(3);
        forms.add(here);
      }
    expect(new Set([...forms].map((id) => artwork[id].points)).size).toBeGreaterThanOrEqual(3);
  });

  it('separates adjacent axes, even on diagonals with the same mesh', () => {
    function angle(x: number, y: number) {
      const view = ore(type, x, y);
      return resourceFit(modelFor(view)!, view).yaw;
    }
    let parallel = 0;
    for (let y = 1; y <= 20; y++)
      for (let x = 1; x <= 20; x++) {
        const here = angle(x, y);
        for (const [dx, dy] of [[1, 0], [1, 1], [0, 1], [-1, 1]]) {
          // A half-turn also lines up the seam of a long boulder.
          parallel = Math.max(parallel, Math.abs(Math.cos(here - angle(x + dx, y + dy))));
        }
      }
    expect(Math.acos(parallel)).toBeGreaterThan(Math.PI / 8);
  });

  it('keeps the gold visible at the crown, cool stone free of plinths, and every face neutral to team dye', () => {
    const ids = new Set(Array.from({ length: 16 }, (_, i) => modelFor(ore(type, i % 4, i >> 2))!));
    for (const id of ids) {
      const model = artwork[id];
      const { geometry } = decodeArtwork(model);
      try {
        const { color, heraldry, position } = geometry.attributes;
        const index = geometry.index!;
        let gold = 0,
          pale = 0;
        for (let i = 0; i < index.count; i++) {
          const j = index.getX(i);
          const y = position.getY(j) / model.size[1];
          const r = color.getX(j),
            g = color.getY(j),
            b = color.getZ(j);
          if (y > 0.68 && r > 0.78 && g > 0.42 && b < 0.38) gold++;
          if (y > 0.64 && b > 0.44 && r > 0.38) pale++;
        }
        expect(index.count / 3, id).toBeLessThanOrEqual(800);
        expect(
          heraldry.array.every((v) => !v),
          id,
        ).toBe(true);
        // Low faces may include bright chips. The old plinth connected
        // the entire footprint. Sum the ground area of low triangles,
        // including their backs, relative to the whole bounding rectangle.
        const [w, h, d] = model.size;
        let base = 0,
          paleBase = 0;
        for (let i = 0; i < index.count; i += 3) {
          const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
          if (tri.some((v) => position.getY(v) > 0.18 * h)) continue;
          const [a, b, c] = tri;
          const x = (v: number) => position.getX(v) - position.getX(a);
          const z = (v: number) => position.getZ(v) - position.getZ(a);
          const area = Math.abs(x(b) * z(c) - x(c) * z(b)) / (2 * w * d);
          base += area;
          if (tri.every((v) => color.getZ(v) > 0.45 && color.getX(v) > 0.38)) paleBase += area;
        }
        expect(base, id).toBeLessThan(0.8);
        expect(paleBase, id).toBeLessThan(0.1);
        if (type === 'gold-mine') expect(gold, id).toBeGreaterThan(12);
        else {
          expect(gold, id).toBe(0);
          expect(pale, id).toBeGreaterThan(18);
        }
      } finally {
        geometry.dispose();
      }
    }
  });

  it('reveals fractured surfaces up close with mineral seams joined to the host stone', () => {
    const scene = new Scene();
    const models = new WorldModels(scene);
    const adapter = new AoeVoxelAdapter({ models: true });
    const shapes = new Map<ArtworkId, ProjectedEntityView>();
    for (let i = 0; i < 16; i++) {
      const view = ore(type, i % 4, i >> 2);
      shapes.set(modelFor(view)!, view);
    }
    try {
      let field = 0,
        near = 0;
      for (const [id] of shapes) {
        const source = artwork[id];
        expect(source.close, id).toBeDefined();
        const coarse = decodeArtwork(source).geometry;
        const fine = decodeArtwork(source, 'close', id).geometry;
        try {
          const { color, position, heraldry } = fine.attributes;
          const faces = fine.index!.array;
          field += coarse.index!.count / 3;
          near += faces.length / 3;
          expect(faces.length, id).toBeGreaterThan(2 * coarse.index!.count);
          expect(faces.length / 3, id).toBeLessThan(7200);
          expect(
            heraldry.array.every((v) => v === 0),
            id,
          ).toBe(true);
          const stone = new Set<string>(),
            metal = new Set<string>(),
            pigments = new Set<string>();
          const pointKey = (i: number) => [position.getX(i), position.getY(i), position.getZ(i)].join(',');
          for (let i = 0; i < position.count; i++) {
            const r = color.getX(i),
              g = color.getY(i),
              b = color.getZ(i);
            const seam = r > 0.68 && r > b * 2 && g > 0.241;
            const key = pointKey(i);
            (seam ? metal : stone).add(key);
            pigments.add([r, g, b].map((n) => Math.round(n * 255)).join(','));
          }
          // Adjacent faces can use different pigments. Compare geometric
          // edges after decoding, without relying on shared indices.
          const edges = new Map<string, number>();
          let collapsed = 0;
          for (let i = 0; i < faces.length; i += 3) {
            for (let j = 0; j < 3; j++) {
              const a = faces[i + j]!,
                b = faces[i + ((j + 1) % 3)]!;
              if (Math.min(position.getY(a), position.getY(b)) < source.size[1] * 0.25) continue;
              const ends = [pointKey(a), pointKey(b)];
              if (ends[0] === ends[1]) collapsed++;
              const edge = ends.sort().join('/');
              edges.set(edge, (edges.get(edge) ?? 0) + 1);
            }
          }
          const loose = [...edges.values()].filter((n) => n === 1).length;
          expect(loose, id).toBe(0);
          expect(collapsed, id).toBe(0);
          expect(pigments.size, id).toBeGreaterThan(64);
          if (type === 'gold-mine') {
            expect([...metal].filter((v) => stone.has(v)).length, id).toBeGreaterThan(30);
          } else expect(metal.size, id).toBe(0);
        } finally {
          coarse.dispose();
          fine.dispose();
        }
      }
      adapter.createSnapshot([...shapes.values()]);
      const frame = adapter.modelFrame()!;
      for (const [zoom, total] of [
        [1, field],
        [2.4, near],
        [1, field],
      ]) {
        models.update(frame, false, zoom);
        expect(models.stats().triangles).toBe(total);
        for (const [i, { entity }] of frame.entities.entries()) {
          const point = projectVoxelPointToIso({ x: entity.x + 0.5, z: entity.y + 0.5, y: 0.17 });
          expect(models.surfaces.height(i, entity, point.x, point.y)).toBeGreaterThan(0);
          // In particular, a click must not fall down the crevice
          // between upright slabs when rotating across the diagonal.
          const mesh = scene.getObjectByName('Foundry scenery') as BatchedMesh;
          const home = mesh.getMatrixAt(i, new Matrix4());
          const { sx, sy, sz } = resourceFit(modelFor(entity)!, entity);
          const dimensions = new Matrix4().makeScale(sx, sy, sz);
          const pose = new Matrix4();
          for (let degrees = 0; degrees < 360; degrees += 2) {
            pose
              .makeRotationY((degrees * Math.PI) / 180)
              .multiply(dimensions)
              .copyPosition(home);
            mesh.setMatrixAt(i, pose);
            expect(
              models.surfaces.height(i, entity, point.x, point.y),
              modelFor(entity) + ' ' + degrees + '°',
            ).toBeGreaterThan(0);
          }
          mesh.setMatrixAt(i, home);
        }
      }
    } finally {
      models.dispose();
    }
  });

  it('cuts the upper beds in stages while keeping the foot, exposed seams, matching picks and fog intact', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const models = new WorldModels(scene);
    const shapes = new Map<ArtworkId, ProjectedEntityView>();
    for (let i = 0; i < 16; i++) {
      const e = ore(type, i % 4, i >> 2);
      shapes.set(modelFor(e)!, e);
    }
    expect(shapes.size).toBe(3);
    const samples = [...shapes.values()];
    try {
      for (const zoom of [1, 2.4]) {
        const draw = (oreCut?: 1 | 2 | 3) => {
          adapter.createSnapshot(samples.map(e => ({ ...e, oreCut })));
          const frame = adapter.modelFrame()!;
          models.update(frame, false, zoom);
          expect(models.stats().scenery).toBe(3);
          const batch = scene.getObjectByName('Foundry scenery') as BatchedMesh;
          const { position, color } = batch.geometry.attributes;
          return frame.entities.map(({ entity, ground }, i) => {
            const key = modelFor(entity)!;
            const { vertexStart, vertexCount } = batch.getGeometryRangeAt(batch.getGeometryIdAt(i))!;
            const matrix = batch.getMatrixAt(i, new Matrix4());
            const { sx, sy, sz } = resourceFit(key, entity);
            const pristine = resourceFit(key, { ...entity, oreCut: undefined });
            expect(sx).toBe(pristine.sx);
            expect(sz).toBe(pristine.sz);
            expect(matrix.elements[5]).toBeCloseTo(sy);
            expect(resourceFit(key, { ...entity, isMemory: true })).toEqual(pristine);
            const heights: number[] = [];
            let seams = 0;
            for (let j = vertexStart; j < vertexStart + vertexCount; ++j) {
              heights.push(position.getY(j) * sy);
              if (color.getX(j) > .68 && color.getX(j) > 2 * color.getZ(j) && color.getY(j) > .24) seams++;
            }
            expect(seams > 0).toBe(type === 'gold-mine');
            expect(Math.min(...heights)).toBeCloseTo(0, 4);
            const crown = Math.max(...heights);
            expect(crown).toBeGreaterThan(.132);
            const pick = projectVoxelPointToIso({ x: entity.x + .5, z: entity.y + .5, y: ground + .08 });
            expect(models.surfaces.height(i, entity, pick.x, pick.y)).toBeGreaterThan(0);
            return { heights, crown, id: batch.getGeometryIdAt(i) };
          });
        };
        const full = draw();
        let previous = full;
        for (const stage of [1, 2, 3] as const) {
          const cut = draw(stage);
          cut.forEach(({ heights, crown, id }, i) => {
            expect(id).not.toBe(previous[i].id);
            expect(crown).toBeLessThan(previous[i].crown - .021);
            expect(heights).toHaveLength(full[i].heights.length);
            // Leave loose rubble on the floor and work into the standing
            // rock. Whole-model shrinking would move the chips as well.
            let bed = 0, exposed = 0, raised = 0;
            for (let j = 0; j < heights.length; j++) {
              const y = heights[j];
              const start = full[i].heights[j];
              if (y > previous[i].heights[j] + 1e-5) raised++;
              if (start > .01 && start < .055 && Math.abs(start - y) < 1e-5) bed++;
              if (start - y > .03) exposed++;
            }
            expect(raised).toBe(0);
            expect(bed).toBeGreaterThan(8);
            expect(exposed).toBeGreaterThan(12);
          });
          previous = cut;
        }
        expect(draw()).toEqual(full);
      }
    } finally {
      models.dispose();
    }
  });

  it('keeps a pickable core in every yaw and a footprint near one tile', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const world = new WorldModels(new Scene());
    try {
      const entities = Array.from({ length: 100 }, (_, i) => ore(type, i % 10, Math.floor(i / 10)));
      adapter.createSnapshot(entities);
      const frame = adapter.modelFrame()!;
      world.update(frame);
      expect(world.stats().scenery).toBe(entities.length);
      for (const [i, item] of frame.entities.entries()) {
        const view = item.entity;
        const id = modelFor(view)!;
        const { sx, sy, sz } = resourceFit(id, view);
        const [w, h, d] = artwork[id].size;
        expect(h * sy).toBeGreaterThan(0.37);
        expect(h * sy).toBeLessThan(0.63);
        expect(Math.max(sx * w, sz * d)).toBeLessThan(1.15);
        const point = projectVoxelPointToIso({ x: view.x + 0.5, z: view.y + 0.5, y: 0.17 });
        expect(world.surfaces.height(i, view, point.x, point.y), id).toBeGreaterThan(0);
      }
    } finally {
      world.dispose();
    }
  });
});
