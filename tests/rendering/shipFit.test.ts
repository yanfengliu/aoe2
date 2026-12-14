import { describe, expect, it } from 'vitest';
import { Box3, Matrix4, Scene, Mesh, MeshBasicMaterial, Raycaster, type BatchedMesh, type InstancedBufferGeometry, Vector3, type BufferGeometry } from 'three';

import type { ProjectedEntityView, UnitType } from '../../src/game/simulation/types';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import { projectVoxelPointToIso } from '../../src/rendering/voxel/aoeVoxelGeometry';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { shipSection } from '../../src/rendering/foundry/shipSection';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { unitModel } from '../../src/rendering/foundry/modelSelection';

const ships = (Object.keys(ALL_UNIT_TYPES) as UnitType[]).filter(t => unitVisualProfile(t)?.role === 'ship');

function vessel(entityType: UnitType, id: number): ProjectedEntityView {
  return {
    id, entityType, layer: 'unit', kind: 'unit', x: id * 2, y: 3, owner: 1,
    tint: 0x5482c6, generation: 0, footprintHeight: 1, footprintWidth: 1,
    size: .5, currentHp: 40, maxHp: 40, visualVariant: 'complete', isMemory: false, selected: true,
  };
}

// Intersect actual presented triangles with the sea. Extents of the whole
// model include sails and masts, so they cannot tell if the hull is afloat.
function waterline(g: BufferGeometry, m: Matrix4) {
  const { position } = g.attributes;
  const v = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(m));
  const section = new Box3();
  const index = g.index!;
  for (let k = 0; k < index.count; k++) {
    const a = v[index.getX(k)];
    const b = v[index.getX(k % 3 === 2 ? k - 2 : k + 1)];
    if ((a.y > 0) === (b.y > 0)) continue;
    section.expandByPoint(a.clone().lerp(b, a.y / (a.y - b.y)));
  }
  return section.getSize(new Vector3());
}

describe('longship', () => {
  it('sews the same seven panels across both faces of the sail', () => {
    const { geometry } = decodeArtwork(artwork.longship);
    const sail = new Mesh(geometry, new MeshBasicMaterial());
    const marks = geometry.attributes.heraldry;
    const ray = new Raycaster();
    // Aim between mast and stays, inside the high prow. A stripe on a
    // single sheet would disappear from one side or poke through the other.
    for (const y of [1.265, 1.531, 1.958]) {
      for (const x of [-.645, -.424, -.22, .093, .22, .424, .645]) {
        for (const side of [1, -1]) {
          ray.set(new Vector3(x, y, side * .5), new Vector3(0, 0, -side));
          const hits = ray.intersectObject(sail);
          expect(hits.length).toBeGreaterThan(0);
          const dyed = marks.getX(hits[0].face!.a) > .6;
          expect(dyed, [x, y, side].join(',')).toBe(Math.round(Math.abs(x) / .22) % 2 === 0);
        }
      }
    }
    geometry.dispose();
    sail.material.dispose();
  });

  it('pulls both banks aft under water and raises the blades on their return', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const world = new WorldModels(scene);
    adapter.createSnapshot([vessel('galley', 2)], 0);
    const frame = adapter.modelFrame()!;
    const item = frame.entities[0];
    const units = scene.getObjectByName('Foundry rigid units') as BatchedMesh;
    const cues = scene.getObjectByName('Foundry silhouettes') as BatchedMesh;
    function stroke(angle: number, moving = 1) {
      const animationState = {
        ...item.animationState!, directionX: 0, directionZ: 1, phaseRadians: 0,
        gaitPhaseRadians: angle / 2, locomotionWeight: moving,
      };
      world.update({
        ...frame, entities: [{ ...item, animationState }], sampleTimeMs: 0, covered: new Set([2]),
        visibleTerrain: [{ ...item.entity, entityType: 'water', layer: 'terrain', kind: 'tile' }],
      });
      expect(world.stats().scenery).toBe(3);
      expect(world.stats().silhouettes).toBe(3);
      return [1, 2].map((slot) => {
        const bank = units.getMatrixAt(slot, new Matrix4());
        expect(bank.determinant()).toBeGreaterThan(0);
        expect(cues.getMatrixAt(slot, new Matrix4())).toEqual(bank);
        const { position } = units.geometry.attributes;
        const range = units.getGeometryRangeAt(units.getGeometryIdAt(slot))!;
        const layer = scene.getObjectByName('Foundry wakes') as Mesh<InstancedBufferGeometry>;
        const blade = layer.geometry.getAttribute(slot === 1 ? 'portRow' : 'starboardRow');
        expect(blade).toBeDefined();
        const tips = new Box3();
        // Test immersion against world water. Compare synchronisation
        // along the ship's own axes so pitch and roll cannot skew it.
        const root = units.getMatrixAt(0, new Matrix4());
        const toDeck = new Matrix4().extractRotation(root).transpose()
          .multiply(new Matrix4().makeTranslation(-root.elements[12], -root.elements[13], -root.elements[14]));
        const deck = new Box3();
        for (let i = range.vertexStart; i < range.vertexStart + range.vertexCount; i++) {
          if (position.getX(i) <= .39) continue;
          const tip = new Vector3().fromBufferAttribute(position, i).applyMatrix4(bank);
          tips.expandByPoint(tip);
          deck.expandByPoint(tip.applyMatrix4(toDeck));
        }
        // Four dip positions, measured from the rendered blades. Both
        // banks tilt with the hull, including the ends of each row.
        if (moving) {
          for (const row of [-1.5, -.5, .5, 1.5]) {
            const tip = new Vector3(.396, .0625, row * .42).applyMatrix4(bank);
            expect(Math.abs(tip.x - item.entity.x - .5)).toBeCloseTo(blade.getX(0), 2);
            const at = blade.getY(0) + (slot === 1 ? -row : row) * layer.geometry.getAttribute('shape').getX(0) * .42 / shipSection('longship').halfBeam;
            expect(tip.z - item.entity.y - .5).toBeCloseTo(at, 2);
            expect(tip.y).toBeCloseTo(blade.getZ(0) + (slot === 1 ? -row : row) * blade.getW(0), 4);
          }
        }
        if (slot === 2 && moving && (angle === 0 || angle === Math.PI)) {
          // The near blades alone are under the pointer. Picking must
          // follow them on the return and let go when they dip below water.
          for (const z of [-.63, -.21, .21, .63]) {
            const tip = new Vector3(.396, .0625, z).applyMatrix4(bank);
            const iso = projectVoxelPointToIso(tip);
            const hit = world.surfaces.height(0, item.entity, iso.x, iso.y);
            if (angle === 0) expect(hit).toBeGreaterThan(.04);
            else expect(hit).toBeNull();
          }
        }
        expect(tips.isEmpty()).toBe(false);
        const center = deck.getCenter(new Vector3());
        center.y = tips.getCenter(new Vector3()).y;
        return center;
      });
    }
    const still = stroke(0, 0);
    expect(stroke(Math.PI, 0)).toEqual(still);
    const pull = stroke(Math.PI);
    const recovery = stroke(0);
    const forward = stroke(Math.PI / 2);
    const aft = stroke(1.5 * Math.PI);
    for (const bank of [0, 1]) {
      expect(pull[bank].y).toBeLessThan(-.025);
      expect(recovery[bank].y).toBeGreaterThan(.04);
      expect(forward[bank].z - aft[bank].z).toBeGreaterThan(.17);
      expect(pull[bank].z).toBeCloseTo(recovery[bank].z, 4);
    }
    for (const [left, right] of [pull, recovery, forward, aft, still]) {
      expect(left.z).toBeCloseTo(right.z, 4);
      expect(left.x + right.x).toBeCloseTo(0, 4);
      expect(Math.abs(left.x - right.x)).toBeGreaterThan(.93);
    }
    world.dispose();
  });
});

describe('ship waterlines', () => {
  it('leaves the pier standing on piles, with open water between them', () => {
    const { geometry } = decodeArtwork(artwork.fishTrap);
    const pos = geometry.attributes.position;
    const index = geometry.index!;
    // The display base has two wide faces. No pier component spans its footprint.
    for (let k = 0; k < index.count; k += 3) {
      const a = new Vector3().fromBufferAttribute(pos, index.getX(k));
      const b = new Vector3().fromBufferAttribute(pos, index.getX(k + 1));
      const c = new Vector3().fromBufferAttribute(pos, index.getX(k + 2));
      const [w, h, d] = artwork.fishTrap.size;
      if (Math.max(a.y, b.y, c.y) > .1 * h) continue;
      expect(Math.abs(b.sub(a).cross(c.sub(a)).y)).toBeLessThan(w * d * .45);
    }
    geometry.dispose();
  });

  it('keeps the freestanding fish trap clear of a seawall and within its detail budget', () => {
    const { geometry } = decodeArtwork(artwork.fishTrap);
    const pos = geometry.attributes.position;
    const indices = geometry.index!;
    const [width, height, depth] = artwork.fishTrap.size;
    const net = new Box3();
    let wide = 0;
    for (let i = 0; i < indices.count; i += 3) {
      const points = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(pos, indices.getX(i + j)));
      if (points.some((p) => p.y > height * .45)) continue;
      const { x, y, z } = new Box3().setFromPoints(points).getSize(new Vector3());
      // Allow narrow piles and braces across the pier. A stone quay is
      // a solid face below the boards spanning most of the model.
      if (x > width * .68 && y > height * .2) wide++;
      // The net has diagonals between the two outboard piles.
      if (y > height * .12 && z > depth * .1 && points.every((p) => p.x > width * .38)) {
        for (const point of points) net.expandByPoint(point);
      }
    }
    expect(wide).toBe(0);
    expect(net.getSize(new Vector3()).z).toBeGreaterThan(depth * .7);
    expect(indices.count / 3).toBeLessThan(2_500);
    geometry.dispose();
  });

  it('does not pick the underwater portion of a rudder', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const world = new WorldModels(new Scene());
    const ship = vessel('fishing-ship', 4);
    adapter.createSnapshot([ship], 0);
    const frame = adapter.modelFrame()!;
    const item = frame.entities[0];
    const animationState = { ...item.animationState!, directionX: 0, directionZ: -1, phaseRadians: 0 };
    world.update({ ...frame, entities: [{ ...item, animationState }] });
    const model = new Matrix4().fromArray(world.inspectMatrix(item.identity, 'model-body')!);
    const probe = (y: number, z: number) => {
      const p = new Vector3(0, y, z).applyMatrix4(model);
      const iso = projectVoxelPointToIso(p);
      return world.surfaces.height(0, ship, iso.x, iso.y);
    };
    expect(probe(.52, 0)).toBeGreaterThan(0);
    expect(probe(.04, -1.23)).toBeNull();
    world.dispose();
  });

  it('turns the selection oval with the boat and keeps both ends clear', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const world = new WorldModels(scene);
    adapter.createSnapshot(ships.map(vessel), 0);
    const frame = adapter.modelFrame()!;
    for (const angle of [0, Math.PI / 4, -Math.PI / 2]) {
      const entities = frame.entities.map(item => ({
        ...item, animationState: { ...item.animationState!, directionX: Math.sin(angle), directionZ: Math.cos(angle) },
      }));
      world.update({ ...frame, entities }, true);
      const mesh = scene.getObjectByName('Foundry markers') as Mesh<InstancedBufferGeometry>;
      expect(mesh.geometry.instanceCount).toBe(2 * ships.length);
      const { anchor, marker } = mesh.geometry.attributes;
      for (let i = 0; i < ships.length; i++) {
        const slot = 2 * i;
        const { identity, entity } = entities[i];
        const model = new Matrix4().fromArray(world.inspectMatrix(identity, 'model-body')!);
        const key = unitModel(ships[i], unitVisualProfile(ships[i])!);
        const length = new Vector3().setFromMatrixScale(model).z * artwork[key].size[2];
        expect(marker.getY(slot), entity.entityType).toBeGreaterThan(length / 2);
        expect(marker.getX(slot)).toBeLessThan(marker.getY(slot));
        expect(anchor.getW(slot)).toBeCloseTo(angle, 4);
      }
    }
    world.dispose();
  });

  it('keeps the height of every tier and the size of its standard through pitch and roll', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const world = new WorldModels(scene);
    const batch = scene.getObjectByName('Foundry rigid units') as BatchedMesh;
    const scaleAt = (slot: number) => new Vector3().setFromMatrixScale(batch.getMatrixAt(slot, new Matrix4()));
    let flags = 0;
    try {
      for (const type of ships) {
        const profile = unitVisualProfile(type)!;
        const key = unitModel(type, profile);
        const { sx, sy, sz } = unitFit(key, profile);
        adapter.createSnapshot([vessel(type, 2)], 0);
        world.update({ ...adapter.modelFrame()!, sampleTimeMs: 2_313 });
        expect(scaleAt(0).distanceTo(new Vector3(sx, sy, sz)), type).toBeLessThan(1e-6);
        if (!profile.elite) continue;
        flags++;
        const pennant = key === 'longship' ? 3 : 1;
        expect(scaleAt(pennant).distanceTo(new Vector3(.553, .553, .553)), type).toBeLessThan(1e-6);
      }
      expect(flags).toBeGreaterThan(0);
    } finally { world.dispose(); }
  });

  it('follows the sea at a place and time independently of unit id and previous frames', () => {
    const adapter = new AoeVoxelAdapter({ models: true });
    const world = new WorldModels(new Scene());
    adapter.createSnapshot([vessel('galley', 5), vessel('galley', 8)], 0);
    const frame = adapter.modelFrame()!;
    const place = { x: 10, y: 5 };
    const entities = frame.entities.map(item => ({
      ...item, entity: { ...item.entity, ...place },
      animationState: { ...item.animationState!, directionX: 0, directionZ: 1 },
    }));
    const pose = (sampleTimeMs: number) => {
      world.update({ ...frame, entities, sampleTimeMs });
      const bodies = entities.map(item => Array.from(world.inspectMatrix(item.identity, 'model-body')!));
      expect(bodies[0]).toEqual(bodies[1]);
      return bodies[0]!;
    };
    try {
      const start = pose(3_750);
      const samples = Array.from({ length: 55 }, (_, i) => pose(i * 120));
      // Both axes lean independently. A purely vertical bob fails this.
      for (const i of [1, 9, 13]) {
        const values = samples.map(m => m[i]!);
        expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(.008);
      }
      expect(pose(3_750)).toEqual(start);
      expect(pose(3_750)).toEqual(start);
    } finally { world.dispose(); }
  });

  it('keeps every hull in the water over two crossing wave trains', () => {
    expect(ships.length).toBeGreaterThanOrEqual(16);
    const adapter = new AoeVoxelAdapter({ models: true });
    const world = new WorldModels(new Scene());
    adapter.createSnapshot(ships.map(vessel), 0);
    const frame = adapter.modelFrame()!;
    const entities = frame.entities.map(item => ({
      ...item, animationState: { ...item.animationState!, phaseRadians: 0, directionX: 0, directionZ: 1 },
    }));
    expect(entities).toHaveLength(ships.length);
    const times = [630, 1890, ...Array.from({ length: 32 }, (_, n) => n * 149)];
    for (const sampleTimeMs of times) {
      world.update({ ...frame, entities, sampleTimeMs });
      for (const { entity, identity } of entities) {
        const type = entity.entityType as UnitType;
        const key = unitModel(type, unitVisualProfile(type)!);
        const { geometry } = decodeArtwork(artwork[key]);
        const m = new Matrix4().fromArray(world.inspectMatrix(identity, 'model-body')!);
        const section = waterline(geometry, m);
        expect(section.z, type).toBeGreaterThan(1.04);
        expect(section.x, type).toBeGreaterThan(.18);
        expect(section.z, type).toBeLessThan(1.65);
        geometry.dispose();
      }
    }
    world.dispose();
  });
});
