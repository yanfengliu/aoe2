import { Matrix4, Vector3, type InstancedMesh } from 'three';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { artwork } from '../../src/rendering/foundry/artwork';
import { expect, it, vi } from 'vitest';
import { AoeDeGround } from '../../src/rendering/voxel/aoeDeGround';
import { DE_GROUND_KIND_CODE as kind, writeGroundKind } from '../../src/rendering/voxel/aoeDeGroundData';

it('packs two distinct, tapered spikes, lit stems and folded leaves in one low-cost reed mesh', () => {
  const { geometry } = decodeArtwork(artwork.cattails);
  const index = geometry.index!;
  const p = geometry.getAttribute('position');
  try {
    expect(index.count / 3).toBeLessThanOrEqual(160);
    const tips: number[] = [];
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3();
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(p, index.getX(i));
      b.fromBufferAttribute(p, index.getX(i + 1));
      c.fromBufferAttribute(p, index.getX(i + 2));
      if (a.y > 0.205 && a.y > b.y && a.y > c.y) tips.push(a.y);
      expect(b.sub(a).cross(c.sub(a)).lengthSq()).toBeGreaterThan(1e-12);
    }
    expect(tips).toHaveLength(10);
    expect(new Set(tips).size).toBe(2);
    expect(Math.max(...tips) - Math.min(...tips)).toBeGreaterThan(0.04);
    const surfaces = artwork.cattails.finishes!;
    for (const k of ['leaf', 'bristle', 'wood'] as const) expect(surfaces[k]?.length).toBeGreaterThan(0);
  } finally {
    geometry.dispose();
  }
});

const view = { center: { x: 22, y: 0, z: 20 }, width: 1440, height: 900, zoom: 2.4 };

// The four shores use the renderer's two input textures, including the
// difference between remembered terrain, unknown cells and a visible lake.
function bank(dx: number, dz: number) {
  const width = 48,
    height = 40;
  const cells = new Uint8Array(width * height * 4);
  const fields = cells.slice();
  const edge: number[] = [],
    pool: number[] = [];
  for (let z = 0; z < height; z++)
    for (let x = 0; x < width; x++) {
      const k = 4 * (z * width + x);
      const d = (x - 22) * dx + (z - 20) * dz;
      writeGroundKind(cells, k, d > 0 ? kind.water : kind.grass);
      fields[k] = fields[k + 1] = 255;
      if (d > 0) fields[k + 3] = 255;
      if (d === 0) edge.push(k);
      if (d === 1) pool.push(k);
    }
  return { cells, fields, width, height, edge, pool };
}

function reeds(ground: AoeDeGround): InstancedMesh | undefined {
  return ground.mesh.children.find((o) => o.visible && o.name === 'Meadow cattails') as InstancedMesh | undefined;
}

it.each([
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
])('roots the reeds on the visible land side facing water at %i,%i', (dx, dz) => {
  const ground = new AoeDeGround();
  ground.mesh.receiveShadow = true;
  const map = bank(dx, dz);
  const pose = new Matrix4();
  try {
    ground.update(map, 0);
    ground.frame(view);
    const batch = reeds(ground)!;
    expect(batch?.count).toBeGreaterThan(2);
    expect(batch.count).toBeLessThan(31);
    const footprints = new Set<string>();
    const heights = new Set<number>();
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, pose);
      const x = pose.elements[12],
        z = pose.elements[14];
      const face = (x - 22.5) * dx + (z - 20.5) * dz;
      expect(face).toBeGreaterThan(0.17);
      expect(face).toBeLessThan(0.43);
      expect(pose.elements[13]).toBeLessThanOrEqual(0);
      expect(pose.elements[13]).toBeGreaterThan(-0.01);
      footprints.add([x, z].join(','));
      heights.add(pose.elements[5]);
    }
    expect(footprints.size).toBe(batch.count);
    expect(heights.size).toBeGreaterThan(2);
    const before = batch.instanceMatrix.array.slice(0, 16 * batch.count);
    const version = batch.instanceMatrix.version;
    ground.update(map, 825);
    ground.frame(view);
    expect(batch.instanceMatrix.version).toBe(version);
    ground.frame({ ...view, center: { ...view.center, z: 10 } });
    ground.frame(view);
    expect(batch.instanceMatrix.array.slice(0, 16 * batch.count)).toEqual(before);
    ground.frame({ ...view, zoom: 0.84 });
    expect(reeds(ground)).toBeUndefined();
    ground.setTier('single-sample');
    ground.frame(view);
    expect(reeds(ground)).toBeUndefined();
  } finally {
    ground.dispose();
  }
});

it('invalidates cut banks for either side of the fog, building plots and rolled-back changes', () => {
  const ground = new AoeDeGround();
  ground.mesh.receiveShadow = true;
  const map = bank(1, 0);
  const release = vi.fn();
  try {
    ground.update(map, 0);
    ground.frame(view);
    const batch = reeds(ground)!;
    expect(batch?.count).toBeGreaterThan(2);
    batch.addEventListener('dispose', release);
    batch.geometry.addEventListener('dispose', release);
    const before = batch.instanceMatrix.array.slice(0, 16 * batch.count);
    for (const site of ['hidden land', 'hidden water', 'unknown', 'covered', 'hill', 'dry'] as const) {
      const next = bank(1, 0);
      if (site === 'hidden land') for (const i of next.edge) next.fields[i] = 117;
      if (site === 'hidden water') for (const i of next.pool) next.fields[i] = 117;
      if (site === 'unknown')
        for (const i of next.pool) {
          next.fields.fill(0, i, i + 4);
          writeGroundKind(next.cells, i, 0);
        }
      if (site === 'covered') for (const i of next.edge) next.fields[i + 2] = next.cells[i + 1] = 255;
      if (site === 'hill') for (const i of next.edge) writeGroundKind(next.cells, i, kind.hill);
      if (site === 'dry')
        for (const i of next.pool) {
          next.fields[i + 3] = 0;
          writeGroundKind(next.cells, i, kind.forest);
        }
      const change = ground.beginUpdate();
      ground.update(next, 0);
      ground.frame(view);
      expect(reeds(ground), site).toBeUndefined();
      change.rollback();
      ground.frame(view);
      expect(reeds(ground)).toBe(batch);
      expect(batch.instanceMatrix.array.slice(0, 16 * batch.count)).toEqual(before);
    }
  } finally {
    ground.dispose();
  }
  expect(release).toHaveBeenCalledTimes(2);
});
