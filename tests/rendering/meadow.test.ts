import { Matrix4, type InstancedMesh } from 'three';
import { expect, it, vi } from 'vitest';
import { AoeDeGround } from '../../src/rendering/voxel/aoeDeGround';
import { DE_GROUND_KIND_CODE as kind, writeGroundKind } from '../../src/rendering/voxel/aoeDeGroundData';

const view = { center: { x: 22, y: 0, z: 20 }, width: 1440, height: 900, zoom: 2.4 };
const empty = (width = 48, height = 40) => {
  const cells = new Uint8Array(width * height * 4);
  const fields = cells.slice();
  for (let i = 0; i < cells.length; i += 4) {
    writeGroundKind(cells, i, kind.grass);
    fields[i] = fields[i + 1] = 255;
  }
  return { width, height, cells, fields };
};

function meshes(ground: AoeDeGround) {
  return ground.mesh.children.filter((o) => o.visible) as InstancedMesh[];
}

function anchors(ground: AoeDeGround) {
  const result = new Set<string>();
  const pose = new Matrix4();
  for (const mesh of meshes(ground)) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, pose);
      const x = pose.elements[12],
        y = pose.elements[13],
        z = pose.elements[14];
      if (y > 0 || y < -0.01) throw Error('Airborne plant');
      result.add([x, z].join(','));
    }
  }
  return result;
}

it('groups ripe seed heads into stands with short turf between them', () => {
  const ground = new AoeDeGround();
  try {
    ground.mesh.receiveShadow = true;
    ground.update(empty(), 0);
    ground.frame(view);
    const stalks = meshes(ground).find(o => o.name === 'Meadow timothy')!;
    const plants = new Map<string, number>();
    const pose = new Matrix4();
    for (let i = 0; i < stalks.count; i++) {
      stalks.getMatrixAt(i, pose);
      const cell = Math.floor(pose.elements[12]) + '/' + Math.floor(pose.elements[14]);
      plants.set(cell, (plants.get(cell) ?? 0) + 1);
    }
    const stands = [...plants.values()].filter(n => n >= 2);
    expect(stands.length).toBeGreaterThan(9);
    expect(stands.length).toBeLessThan(stalks.count / 2);
    expect(plants.size).toBeLessThan(170);
  } finally {
    ground.dispose();
  }
});

it('batches individually curved blades and seed heads, stable through time and camera motion', () => {
  const ground = new AoeDeGround();
  try {
    const map = empty();
    ground.update(map, 0);
    ground.frame(view);
    expect(meshes(ground)).toHaveLength(0);
    ground.mesh.receiveShadow = true;
    ground.frame(view);
    const batches = meshes(ground);
    expect(batches).toHaveLength(2);
    const before = anchors(ground);
    expect(before.size).toBeGreaterThan(140);
    const versions = batches.map((b) => b.instanceMatrix.version);
    for (const batch of batches) {
      expect(batch.isInstancedMesh).toBe(true);
      expect(batch.receiveShadow).toBe(true);
      expect(batch.castShadow).toBe(false);
      const g = batch.geometry;
      expect(g.index!.count / 3).toBeLessThanOrEqual(165);
      expect(new Set(g.getAttribute('position').array.filter((_, i) => i % 3 === 1)).size).toBeGreaterThan(20);
      expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
      expect(g.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
    }
    ground.update(map, 1234);
    ground.frame(view);
    expect(batches.map((b) => b.instanceMatrix.version)).toEqual(versions);
    ground.frame({ ...view, center: { ...view.center, x: 26 } });
    const moved = anchors(ground);
    expect(moved).not.toEqual(before);
    expect([...moved].filter((k) => before.has(k)).length).toBeGreaterThan(before.size * 0.35);
    ground.frame(view);
    expect(anchors(ground)).toEqual(before);
    ground.frame({ ...view, zoom: 0.8 });
    expect(meshes(ground)).toHaveLength(0);
    ground.setTier('single-sample');
    ground.frame(view);
    expect(meshes(ground)).toHaveLength(0);
  } finally {
    ground.dispose();
  }
});

it('keeps every plant on visible dry meadow, invalidates when the mask changes and restores after a failed swap', () => {
  const ground = new AoeDeGround();
  ground.mesh.receiveShadow = true;
  const map = empty();
  const release = vi.fn();
  try {
    ground.update(map, 0);
    ground.frame(view);
    const before = anchors(ground);
    for (const batch of meshes(ground)) {
      batch.geometry.addEventListener('dispose', release);
      batch.addEventListener('dispose', release);
    }
    const swap = ground.beginUpdate();
    for (let i = 0; i < map.cells.length; i += 4) {
      const x = (i >> 2) % map.width;
      if (x < 14) writeGroundKind(map.cells, i, 0);
      else if (x < 18) map.fields[i] = 117;
      else if (x < 21) writeGroundKind(map.cells, i, kind.water);
      else if (x < 24) map.cells[i + 1] = map.fields[i + 2] = 115;
      else if (x < 27) writeGroundKind(map.cells, i, kind.forest);
      if (x < 14) map.fields[i + 1] = 0;
    }
    ground.update(map, 1);
    ground.frame(view);
    const after = anchors(ground);
    expect(after.size).toBeGreaterThan(0);
    expect(after.size).toBeLessThan(before.size);
    for (const anchor of after) {
      expect(Number(anchor.split(',')[0])).toBeGreaterThanOrEqual(27);
      expect(before.has(anchor)).toBe(true);
    }
    map.fields.fill(0);
    ground.update(map, 1);
    ground.frame(view);
    expect(meshes(ground)).toHaveLength(0);
    swap.rollback();
    ground.frame(view);
    expect(anchors(ground)).toEqual(before);
    ground.frame({ ...view, center: { x: 300, y: 0, z: -500 } });
    expect(meshes(ground)).toHaveLength(0);
  } finally {
    ground.dispose();
  }
  expect(release).toHaveBeenCalledTimes(4);
});

it('submits whole blade fans as they resolve with zoom without reallocating them', () => {
  const ground = new AoeDeGround();
  try {
    ground.mesh.receiveShadow = true;
    ground.update(empty(), 0);
    ground.frame(view);
    const grass = meshes(ground).find((mesh) => mesh.name === 'Meadow sward')!;
    const original = grass.geometry;
    const counts: number[] = [];
    for (const zoom of [1.2, 1.55, 2.4, 1.2]) {
      ground.frame({ ...view, zoom });
      expect(ground.mesh.children).toContain(grass);
      expect(grass.geometry).toBe(original);
      counts.push(Math.min(original.drawRange.count, original.index!.count) / 3);
    }
    expect(counts).toEqual([40, 75, 100, 40]);
  } finally {
    ground.dispose();
  }
});

it('bounds the 4K pasture, excludes a full cell around water and shroud, and recovers after a collapsed viewport', () => {
  const ground = new AoeDeGround();
  const wide = { ...view, center: { x: 66, y: 0, z: 65 }, width: 3840, height: 2160, zoom: 1.2 };
  const map = empty(132, 130);
  for (let i = 0; i < map.width * map.height; ++i) {
    if (i % 71 === 0) {
      writeGroundKind(map.cells, i * 4, kind.water);
      map.fields[i * 4 + 3] = 255;
    } else if (i % 83 === 0) {
      writeGroundKind(map.cells, i * 4, 0);
      map.fields[i * 4] = map.fields[i * 4 + 1] = 0;
    }
  }
  try {
    ground.mesh.receiveShadow = true;
    ground.update(map, 0);
    ground.frame(wide);
    const limits = [2304, 256];
    expect(meshes(ground)).toHaveLength(2);
    meshes(ground).forEach((mesh, i) => {
      expect(mesh.count).toBeLessThanOrEqual(limits[i]);
      expect(mesh.instanceMatrix.count).toBe(limits[i]);
    });
    const plants = anchors(ground);
    expect(plants.size).toBeGreaterThan(480);
    for (const anchor of plants) {
      const [x, z] = anchor.split(',').map(Number).map(Math.floor);
      for (let i = z - 1; i <= z + 1; ++i)
        for (let j = x - 1; j <= x + 1; ++j) {
          const offset = (i * map.width + j) * 4;
          if (!map.fields[offset + 1] || map.fields[offset + 3]) throw Error('Exposed edge at ' + anchor);
        }
    }
    for (const size of [{ width: 0 }, { height: -1 }, { width: Infinity }]) {
      ground.frame({ ...wide, ...size });
      expect(meshes(ground).length).toBe(0);
    }
    ground.frame(wide);
    expect(anchors(ground)).toEqual(plants);
    ground.mesh.receiveShadow = false;
    ground.frame(wide);
    expect(meshes(ground)).toHaveLength(0);
  } finally {
    ground.dispose();
  }
});
