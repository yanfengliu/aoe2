import { expect, it } from 'vitest';
import { type BatchedMesh, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Scene, Vector3 } from 'three';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import type { UnitType } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { resolveUnitAnimationState } from '../../src/rendering/voxel/aoeVoxelUnitAnimation';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { forwardRadians, unit } from './helpers/voxelUnitAnimationFixtures';

const vehicles = (Object.keys(ALL_UNIT_TYPES) as UnitType[]).filter((type) => {
  const p = unitVisualProfile(type);
  return p?.role === 'siege' || p?.signature === 'wagon-plating';
});

it.each(vehicles)('rolls both %s axles without slipping, including across a phase wrap', (entityType) => {
  const view = unit({ entityType, x: 0, y: 0 });
  const key = modelFor(view)!;
  const pairs = artwork[key].axles;
  expect(pairs).toHaveLength(2);
  const scene = new Scene(),
    models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.createSnapshot([view], 0);
  const frame = adapter.modelFrame()!;
  const body = frame.entities[0];
  const start = resolveUnitAnimationState(view, 'road', undefined, 0);
  const phase = 2 * Math.PI - 0.012;
  const end = resolveUnitAnimationState(
    { ...view, y: 0.1 },
    'road',
    { ...start.history, gaitPhaseRadians: phase },
    120,
  );
  const stop = resolveUnitAnimationState({ ...view, y: 0.1 }, 'road', end.history, 800);
  expect(end.state.gaitPhaseRadians).toBeLessThan(phase);
  expect(stop.state.gaitPhaseRadians).toBe(end.state.gaitPhaseRadians);

  function draw(gaitPhaseRadians: number, side = false) {
    const animationState = { ...start.state, gaitPhaseRadians, directionX: side ? 1 : 0, directionZ: side ? 0 : 1 };
    models.update({ ...frame, entities: [{ ...body, animationState }] });
    expect(models.surfaces.outlines(0)!.length).toBeGreaterThanOrEqual(3);
    const batch = scene.getObjectByName('Foundry rigid units') as BatchedMesh;
    return [0, 1, 2].map((i) => batch.getMatrixAt(i, new Matrix4()));
  }
  try {
    const before = draw(phase);
    const after = draw(end.state.gaitPhaseRadians);
    const turn = draw(end.state.gaitPhaseRadians, true);
    const angle = (m: Matrix4) => Math.atan2(m.elements[6], m.elements[5]);
    for (const [i, offset] of pairs!.entries()) {
      const wheel = key === 'catapult' ? (i === 0 ? 'highAxle' : 'lowAxle') : 'cartAxle';
      const r = artwork[wheel].size[1] / 2;
      const distance = forwardRadians(angle(before[i + 1]), angle(after[i + 1])) * r * after[0].elements[0];
      expect(distance).toBeCloseTo(0.1, 5);
      for (const rendered of [before, after, turn]) {
        const body = rendered[0],
          m = rendered[i + 1];
        const center = new Vector3(0, r, 0).applyMatrix4(m);
        const expected = new Vector3(offset.x, 0, offset.z).applyMatrix4(body);
        const scale = new Vector3().setFromMatrixScale(body);
        expected.y += r * scale.x;
        expect(center.distanceTo(expected)).toBeLessThan(0.00001);
        const radii = new Vector3().setFromMatrixScale(m);
        expect(radii.y).toBeCloseTo(scale.x, 5);
        expect(radii.z).toBeCloseTo(scale.x, 5);
      }
    }
  } finally {
    models.dispose();
  }
});

it('centers the wheels under the bed even when the flag and handles change the overall bounds', () => {
  const cart = artwork.cart;
  expect(cart.axles).toHaveLength(2);
  const { geometry } = decodeArtwork(cart);
  try {
    const p = geometry.getAttribute('position');
    const boards = [];
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) - 0.4725) < 0.0001) boards.push(i);
    }
    expect(boards.length).toBeGreaterThan(30);
    const midpoint = (coords: number[]) => (Math.min(...coords) + Math.max(...coords)) / 2;
    const x = midpoint(boards.map((i) => p.getX(i)));
    const z = midpoint(boards.map((i) => p.getZ(i)));
    for (const a of cart.axles!) expect(a.x).toBeCloseTo(x, 4);
    expect(midpoint(cart.axles!.map((a) => a.z))).toBeCloseTo(z, 4);
  } finally {
    geometry.dispose();
  }
});

it.each(['cartAxle', 'highAxle', 'lowAxle'] as const)('connects both %s hubs along the wheel axis', (key) => {
  const model = artwork[key];
  const { geometry } = decodeArtwork(model);
  const mesh = new Mesh(geometry, new MeshBasicMaterial());
  const r = model.size[1] / 2;
  const ray = new Raycaster();
  // The bounding box also spans the empty space between two isolated
  // wheels. Hit the actual beam from above and below across its width.
  try {
    for (let j = -16; j <= 16; j++) {
      for (const side of [-1, 1]) {
        const x = (model.size[0] * 0.41 * j) / 16;
        ray.set(new Vector3(x, r + side * 0.185, 0), new Vector3(0, -side, 0));
        const hit = ray.intersectObject(mesh)[0];
        expect(hit, `beam at ${x}`).toBeDefined();
        const height = side * (hit.point.y - r);
        expect(height).toBeGreaterThan(0.016);
        expect(height).toBeLessThan(0.155);
      }
    }
  } finally {
    geometry.dispose();
    mesh.material.dispose();
  }
});
