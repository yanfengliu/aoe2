import { BatchedMesh, Color, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { AUTHORITATIVE_BUILDING_FOOTPRINTS } from '../../src/game/content/buildingFootprints';
import type { ArchitectureStyle } from '../../src/game/simulation/architectureStyles';
import type { BuildingType, ProjectedEntityView, UnitType } from '../../src/game/simulation/types';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

const units = Object.keys(ALL_UNIT_TYPES) as UnitType[];
const styles = {
  'western-european': true, 'central-european': true, 'east-asian': true,
  'middle-eastern': true, mediterranean: true, mesoamerican: true,
} satisfies Record<ArchitectureStyle, true>;

function view(type: ProjectedEntityView['entityType'], layer: 'unit' | 'resource' | 'building'): ProjectedEntityView {
  const footprint = AUTHORITATIVE_BUILDING_FOOTPRINTS[type as BuildingType];
  return {
    entityType: type, kind: layer, layer, id: 3, generation: 0, owner: 1, x: 0, y: 0,
    tint: 0xe7ece6, size: .5, footprintWidth: footprint?.width ?? 1, footprintHeight: footprint?.height ?? 1,
    currentHp: 50, maxHp: 50, visualVariant: 'complete', isMemory: false, selected: false,
  };
}

// Inspect only the live slots in the submitted batches. A new asset name,
// a retired slot or a dyed instance without any marked cloth cannot pass.
function withRoster(run: (draw: (entity: ProjectedEntityView) => BatchedMesh[]) => void) {
  const scene = new Scene();
  const world = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  try {
    run(entity => {
      adapter.createSnapshot([entity]);
      world.update(adapter.modelFrame());
      return scene.children.filter((o): o is BatchedMesh => o instanceof BatchedMesh && o.visible);
    });
  } finally {
    world.dispose();
  }
}

function markedColors(batches: BatchedMesh[]) {
  const colors = new Set<number>();
  for (const batch of batches) {
    const marks = batch.geometry.getAttribute('heraldry');
    for (let i = 0; i < batch.instanceCount; i++) {
      if (!batch.getVisibleAt(i)) continue;
      const { vertexStart, vertexCount } = batch.getGeometryRangeAt(batch.getGeometryIdAt(i))!;
      let marked = 0;
      for (let v = vertexStart; v < vertexStart + vertexCount; v++) {
        if (marks.getX(v) > .45) marked++;
      }
      if (marked >= 3) colors.add(batch.getColorAt(i, new Color()).getHex());
    }
  }
  return colors;
}

// Compare outlines in hull space. Merely enlarging a ship or assigning a
// different geometry ID would still leave the same shape in this check.
function outline(batches: BatchedMesh[]): string {
  const pivot = batches[0].getMatrixAt(0, new Matrix4()).invert();
  const heights = new Map<number, number>();
  const point = new Vector3();
  for (const batch of batches) {
    const positions = batch.geometry.getAttribute('position');
    for (let i = 0; i < batch.instanceCount; i++) {
      if (!batch.getVisibleAt(i)) continue;
      const matrix = batch.getMatrixAt(i, new Matrix4()).premultiply(pivot);
      const { vertexStart, vertexCount } = batch.getGeometryRangeAt(batch.getGeometryIdAt(i))!;
      for (let v = vertexStart; v < vertexStart + vertexCount; v++) {
        point.fromBufferAttribute(positions, v).applyMatrix4(matrix);
        const column = Math.round((point.z - point.x) * 16);
        const row = Math.round((point.y - .4 * (point.z + point.x)) * 16);
        heights.set(column, Math.max(row, heights.get(column) ?? -Infinity));
      }
    }
  }
  return JSON.stringify([...heights].sort(([a], [b]) => a - b));
}

describe('player and vessel identity in the submitted models', () => {
  it('changes visible heraldry across owners on every unit, villager variant, sheep and regional building', () => {
    withRoster(draw => {
      const check = (entity: ProjectedEntityView) => {
        const blue = markedColors(draw(entity));
        const red = markedColors(draw({ ...entity, owner: 2 }));
        const label = [entity.entityType, entity.id, entity.architecture].join(' ');
        expect.soft([...blue].some(color => !red.has(color)) && red.size > 0, label).toBe(true);
      };
      for (const type of units) check(view(type, 'unit'));
      for (const id of [4, 5]) check({ ...view('villager', 'unit'), id });
      check(view('sheep', 'resource'));
      check(view('farm', 'resource'));
      for (const architecture of Object.keys(styles) as ArchitectureStyle[]) {
        for (const type of Object.keys(AUTHORITATIVE_BUILDING_FOOTPRINTS) as BuildingType[]) {
          check({ ...view(type, 'building'), architecture });
        }
      }
    });
  });

  it.each(['camel', 'elephant'] as const)('keeps the %s saddlecloth on both sides through idle and gait', id => {
    const { geometry, rig } = decodeArtwork(artwork[id]);
    const { position, joints, heraldry } = geometry.attributes;
    const cloth: number[] = [], coat: number[] = [];
    for (let i = 0; i < position.count; i++) (heraldry.getX(i) > 0 ? cloth : coat).push(i);
    expect(cloth.length).toBeGreaterThan(0);
    // Use the dominant joint, regardless of the order of the two influences.
    const anchors = cloth.map(i => joints.getZ(i) > .5 ? joints.getY(i) : joints.getX(i));
    expect(new Set(anchors).size).toBeGreaterThan(1);
    const atlas = new PoseAtlas();
    const points = Array.from({ length: position.count }, () => new Vector3());
    for (const walking of [0, 1]) {
      for (const phase of [0, .25, .5, .75]) {
        atlas.write(0, rig!, phase, phase, walking, 0, 0, false);
        for (const [i, p] of points.entries()) {
          p.fromBufferAttribute(position, i);
          atlas.deform(0, p, joints.getX(i), joints.getY(i), joints.getZ(i));
        }
        const xs = cloth.map(i => points[i].x);
        expect(Math.min(...xs)).toBeLessThan(-.3);
        expect(Math.max(...xs)).toBeGreaterThan(.3);
        // Include the distance from a surface point to the underlying
        // triangle's nearest corner. Meshes are expressed in model metres.
        const longest = Math.max(...cloth.map(i => {
          let distance = Infinity;
          for (const j of coat) distance = Math.min(distance, points[i].distanceToSquared(points[j]));
          return Math.sqrt(distance);
        }));
        expect(longest).toBeLessThan(.34);
      }
    }
    atlas.dispose();
    geometry.dispose();
  });

  it('covers the crest of the camel hump without exposed triangles', () => {
    const { geometry } = decodeArtwork(artwork.camel, undefined, 'camel');
    const { position, heraldry, finish } = geometry.attributes;
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    let samples = 0;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      // Sample the back below the central panel in the shared bind space.
      if (finish.getX(i) !== Finish.fur || position.getY(i) < 1.82 || Math.abs(x) > .33 || z < -.985 || z > -.18) continue;
      samples++;
      ray.ray.origin.set(x, 4, z);
      // The cut leather saddle now rests on top of the blanket. The
      // first face below it still has to be team fabric, even at the peak.
      const hit = ray.intersectObject(mesh, false).find(item => finish.getX(item.face!.a) !== Finish.leather);
      expect(hit, String(i)).toBeDefined();
      const top = hit!.face!;
      expect(finish.getX(top.a)).toBe(Finish.cloth);
      expect(heraldry.getX(top.a), String(i)).toBeGreaterThan(0);
    }
    expect(samples).toBeGreaterThan(30);
    mesh.material.dispose();
    geometry.dispose();
  });

  it('marks a narrow band on owned sheep and leaves the neutral flock wool colored', () => {
    const { geometry } = decodeArtwork(artwork.sheep);
    const marks = geometry.getAttribute('heraldry');
    const dyed = marks.array.filter(value => value > 0).length;
    expect(dyed).toBeGreaterThan(3);
    expect(dyed / marks.count).toBeLessThan(.12);
    geometry.dispose();
    withRoster(draw => {
      const sheep = view('sheep', 'resource');
      const neutral = markedColors(draw({ ...sheep, owner: null }));
      expect(neutral).toEqual(new Set([sheep.tint]));
      const colors = new Set<number>();
      for (let owner = 1; owner <= 8; owner++) {
        const submitted = markedColors(draw({ ...sheep, owner }));
        expect(submitted.size).toBe(1);
        for (const color of submitted) colors.add(color);
      }
      expect(colors.size).toBe(8);
      expect(colors.has(sheep.tint)).toBe(false);
    });
  });

  it('gives each roster entry its own appearance at equal owner, heading and pose', () => {
    // One set of batch tables for the entire run. Record the submitted
    // geometry and dyes, ignoring names, scale and small changes in pose.
    withRoster(draw => {
      const seen = new Map<string, UnitType>();
      for (const type of units) {
        const identity: number[] = [];
        for (const batch of draw(view(type, 'unit'))) {
          identity.push(batch.name === 'Foundry actors' ? 1 : 0);
          for (let i = 0; i < batch.instanceCount; i++) {
            if (!batch.getVisibleAt(i)) continue;
            const range = batch.getGeometryRangeAt(batch.getGeometryIdAt(i))!;
            identity.push(range.vertexCount, range.count,
              ...batch.getColorAt(i, new Color()).toArray());
          }
        }
        const key = identity.map(n => Math.round(n * 1000)).join(',');
        expect.soft(seen.get(key), type).toBeUndefined();
        seen.set(key, type);
      }
      expect(seen.size).toBe(units.length);
    });
  });

  it('gives different ship roles and upgrades distinct assembled silhouettes at equal pose', () => {
    withRoster(draw => {
      const ships = units.filter(type => unitVisualProfile(type)!.role === 'ship');
      const seen = new Map<string, UnitType>();
      expect(ships).toContain('trade-cog');
      for (const type of ships) {
        const shape = outline(draw(view(type, 'unit')));
        expect.soft(seen.get(shape), type).toBeUndefined();
        seen.set(shape, type);
      }
    });
  });
});
