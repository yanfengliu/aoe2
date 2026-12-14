import { afterAll, expect, it } from 'vitest';
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { placeBuilding } from '../../src/rendering/foundry/placeBuilding';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import type { ArchitectureStyle } from '../../src/game/simulation/architectureStyles';

const styles: ArchitectureStyle[] = [
  'western-european',
  'central-european',
  'middle-eastern',
  'east-asian',
  'mediterranean',
  'mesoamerican',
];

const batch = new ModelBatch(null, 'mill');
afterAll(() => batch.dispose());

function matrices(ms: number, style: ArchitectureStyle, x = 3, z = 8) {
  const out = { mill: new Matrix4(), sails: new Matrix4() };
  batch.begin();
  placeBuilding(batch, 'mill', x, z, 2, 2, 0.25, 0x274bbb, ms, style);
  batch.end();
  batch.mesh.getMatrixAt(0, out.mill);
  batch.mesh.getMatrixAt(1, out.sails);
  return out;
}

function model(id: 'mill' | 'sails') {
  const { geometry } = decodeArtwork(artwork[id], undefined, id);
  geometry.computeBoundingBox();
  return geometry;
}

// The old blade tips passed *inside* the balcony. Both packed meshes
// are translated on bake. In the live view only the sails spin and
// their uniform scale can differ from the tower's horizontal scale.
it('keeps the rotating sail disk ahead of the tower, gallery and railing throughout its turn', () => {
  const tower = model('mill'),
    rotor = model('sails');
  const outline = tower.getAttribute('position');
  const p = new Vector3(),
    hub = new Vector3();
  for (const style of styles) {
    const start = matrices(0, style);
    rotor.boundingBox!.getCenter(hub).applyMatrix4(start.sails);
    expect(hub.x).toBeCloseTo(3, 4);
    let front = -Infinity;
    for (let i = 0; i < outline.count; i++) {
      p.fromBufferAttribute(outline, i).applyMatrix4(start.mill);
      // Exclude only the axle and its support at the hub.
      if (Math.hypot(p.x - hub.x, p.y - hub.y) > 0.186) front = Math.max(front, p.z);
    }
    let clearance = Infinity;
    for (let j = 0; j < 48; j++) {
      const pair = matrices(317 * j, style);
      const disk = rotor.boundingBox!.clone().applyMatrix4(pair.sails);
      expect(disk.getCenter(p).distanceTo(hub)).toBeLessThan(0.00001);
      clearance = Math.min(clearance, disk.min.z - front);
    }
    expect(clearance, style).toBeGreaterThan(0.023);
  }
  tower.dispose();
  rotor.dispose();
});

it('couples the moving hub to the tower on the same axis, with no daylight gap', () => {
  const tower = model('mill'),
    rotor = model('sails');
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const base = new Mesh(tower, material),
    wheel = new Mesh(rotor, material);
  const ray = new Raycaster(),
    hub = new Vector3();
  for (const style of styles) {
    for (const ms of [0, 1294, 7481]) {
      const pair = matrices(ms, style);
      base.matrixWorld.copy(pair.mill);
      wheel.matrixWorld.copy(pair.sails);
      rotor.boundingBox!.getCenter(hub).applyMatrix4(pair.sails);
      for (const side of [-0.039, 0.039]) {
        ray.ray.origin.set(hub.x + side, hub.y + 0.011, hub.z + 0.501);
        ray.ray.direction.set(0, 0, -1);
        const end = ray.intersectObject(base)[0]?.point.z;
        ray.ray.origin.z = hub.z - 0.38;
        ray.ray.direction.z = 1;
        const bearing = ray.intersectObject(wheel)[0]?.point.z;
        expect(end - bearing).toBeGreaterThan(0.004);
        expect(end - bearing).toBeLessThan(0.15);
      }
    }
  }
  material.dispose();
  tower.dispose();
  rotor.dispose();
});

it('fits cloth to all four wooden spars with metal fastenings', () => {
  const g = model('sails');
  const finish = g.getAttribute('finish'),
    pos = g.getAttribute('position');
  const hub = g.boundingBox!.getCenter(new Vector3()),
    point = new Vector3();
  const cloth = [0, 0, 0, 0];
  let fittings = 0,
    wood = 0;
  for (let i = 0; i < pos.count; i++) {
    const material = finish.getX(i);
    point.fromBufferAttribute(pos, i).sub(hub);
    if (material === Finish.cloth && point.length() > 0.5) {
      cloth[(point.x > 0 ? 1 : 0) + (point.y > 0 ? 2 : 0)]++;
    }
    if (material === Finish.wood && point.length() > 1.05) wood++;
    if (material === Finish.metal) fittings++;
  }
  expect(Math.min(...cloth)).toBeGreaterThan(36);
  expect(wood).toBeGreaterThan(16);
  expect(fittings).toBeGreaterThan(16);
  g.dispose();
});

// At 741 ms the spars point almost exactly along X. The old pair
// overlapped by 0.28 tiles even though neither touched its own railing.
it('keeps the entire sweep inside each lot, including when mills stand side by side', () => {
  const tower = model('mill'),
    rotor = model('sails');
  const point = new Vector3(),
    scale = new Vector3();
  const p = rotor.getAttribute('position');
  try {
    for (const style of styles) {
      const left = matrices(741, style),
        right = matrices(741, style, 5);
      let end = -Infinity,
        start = Infinity;
      for (let i = 0; i < p.count; i++) {
        end = Math.max(end, point.fromBufferAttribute(p, i).applyMatrix4(left.sails).x);
        start = Math.min(start, point.fromBufferAttribute(p, i).applyMatrix4(right.sails).x);
      }
      expect(start - end, style).toBeGreaterThan(0.03);
      const fixed = tower.boundingBox!.clone().applyMatrix4(left.mill);
      const disk = rotor.boundingBox!.clone().applyMatrix4(left.sails);
      expect(Math.min(fixed.min.z, disk.min.z)).toBeGreaterThan(7.01);
      expect(Math.max(fixed.max.z, disk.max.z)).toBeLessThan(8.99);
      // Bound the trajectory at every phase using each actual vertex.
      const origin = artwork.sails.origin,
        span = artwork.sails.size;
      scale.setFromMatrixScale(left.sails);
      let radius = 0;
      for (let i = 0; i < p.count; i++) {
        radius = Math.max(
          radius,
          Math.hypot((p.getX(i) + origin[0] + span[0] / 2) * scale.x, (p.getY(i) + origin[1]) * scale.y),
        );
      }
      expect(radius).toBeGreaterThan(0.79);
      expect(radius).toBeLessThan(0.985);
    }
  } finally {
    tower.dispose();
    rotor.dispose();
  }
});
