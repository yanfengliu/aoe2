import { expect, it } from 'vitest';
import { type BatchedMesh, Matrix4, Scene, Vector3 } from 'three';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { resolveUnitAnimationState } from '../../src/rendering/voxel/aoeVoxelUnitAnimation';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unit } from './helpers/voxelUnitAnimationFixtures';

const rams = ['battering-ram', 'capped-ram', 'siege-ram'] as const;

it('changes the roof and side armour itself at both upgrades', () => {
  const ids = rams.map(entityType => modelFor(unit({ entityType }))!);
  expect(new Set(ids.map(k => artwork[k].points)).size).toBe(rams.length);
  const plates = ids.map(key => {
    const { geometry } = decodeArtwork(artwork[key], undefined, key);
    try {
      const { position, finish, heraldry } = geometry.attributes;
      let metal = 0, dye = 0, oak = 0;
      for (let i = 0; i < position.count; i++) {
        if (finish.getX(i) === Finish.wood) oak++;
        if (position.getY(i) < 1.12) continue;
        if (finish.getX(i) === Finish.metal) metal++;
        if (heraldry.getX(i) > .7) dye++;
      }
      expect(oak).toBeGreaterThan(45);
      expect(dye).toBeGreaterThan(12);
      return metal;
    } finally {
      geometry.dispose();
    }
  });
  expect(plates[1]).toBeGreaterThan(plates[0]);
  expect(plates[2]).toBeGreaterThan(plates[1]);
});

// Read the coordinates of a point in the sculptor's frame from the
// packed mesh. The two axle slots belong to the same body throughout.
function point(id: ArtworkId, x: number, y: number, z: number) {
  const { size, origin } = artwork[id];
  return new Vector3(x - origin[0] - size[0] / 2, y - origin[1], z - origin[2] - size[2] / 2);
}

it.each(rams)('suspends the %s head from both moving links while the wheels stay planted', entityType => {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const view = unit({
    entityType, x: 3, y: 3,
    attackAnimation: { tick: 0, sourceX: 3, sourceY: 3, targetX: 4, targetY: 3 },
  });
  adapter.createSnapshot([view], 0);
  const frame = adapter.modelFrame()!;
  const body = frame.entities[0];
  const hit = resolveUnitAnimationState(view, 'contact', undefined, 0);
  const testTier = modelFor(view)!;
  function read(ms: number) {
    const animationState = resolveUnitAnimationState(view, 'contact', undefined, ms).state;
    models.update({ ...frame, entities: [{ ...body, animationState }] });
    expect(models.surfaces.outlines(0)!.length).toBeGreaterThanOrEqual(6);
    const batch = scene.getObjectByName('Foundry rigid units') as BatchedMesh;
    const [cart, rear, front, shaft, aft, fore] = Array.from({ length: 6 }, (_, i) => batch.getMatrixAt(i, new Matrix4()));
    // The new head must actually project past the canopy. Verify the
    // furthest vertex in the rendered geometry, in world coordinates.
    const range = batch.getGeometryRangeAt(batch.getGeometryIdAt(3))!;
    let extent = -Infinity, top = -Infinity;
    const tip = new Vector3(), p = new Vector3();
    for (let i = 0; i < range.vertexCount; i++) {
      p.fromBufferAttribute(batch.geometry.attributes.position, range.vertexStart + i).applyMatrix4(shaft);
      if (p.x > extent) { extent = p.x; tip.copy(p); }
      top = Math.max(top, p.y);
    }
    // Two parallel links hold the log level and at a fixed distance
    // from the headstock. Both top and bottom pins agree in world space.
    for (const [side, arm] of [[-1, aft], [1, fore]] as const) {
      const crossbar = point(testTier, 0, 1.29, side * .52).applyMatrix4(cart);
      const lower = point('ramLog', 0, 0, side * .52).applyMatrix4(shaft);
      const upperEye = point('ramSling', 0, 0, 0).applyMatrix4(arm);
      const lowerEye = point('ramSling', 0, -.51, 0).applyMatrix4(arm);
      expect(upperEye.distanceTo(crossbar)).toBeLessThan(.001);
      expect(lowerEye.distanceTo(lower)).toBeLessThan(.001);
      expect(lower.distanceTo(crossbar)).toBeCloseTo(.51 * new Vector3().setFromMatrixScale(cart).x, 4);
    }
    return { parked: [cart, rear, front].flatMap(p => p.elements), extent: extent - 3.5, top, tip };
  }
  try {
    expect(hit.state.attackWeight).toBe(1);
    const strike = read(0);
    const back = read(230);
    const rest = read(850);
    expect(strike.parked).toEqual(rest.parked);
    expect(back.parked).toEqual(rest.parked);
    expect(strike.extent).toBeGreaterThan(1.04);
    expect(strike.extent).toBeLessThan(1.28);
    expect(strike.extent - rest.extent).toBeGreaterThan(.19);
    expect(strike.top - rest.top).toBeGreaterThan(.055);
    expect(back.extent).toBeLessThan(rest.extent - .025);
    expect(read(0)).toEqual(strike);
  } finally {
    models.dispose();
  }
});
