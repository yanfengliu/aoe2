import { land } from '../../scripts/foundry/previewLand.mjs';
import { describe, expect, it } from 'vitest';
import { exposure, wake } from '../../scripts/foundry/previewSea.mjs';
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { mirrorView, surfaceDepth, waterline } from '../../scripts/foundry/previewWave.mjs';

describe('map illustration water', () => {
  it('projects banks, waterline and reflected objects to the same pixels', () => {
    const eye = new PerspectiveCamera(33.5, 1.1, 0.1, 136);
    eye.position.set(2, 8, 19);
    eye.lookAt(-1, 2.97, -0.21);
    eye.updateMatrixWorld();
    const { camera, transform } = mirrorView(eye);
    expect(eye.position.y).toBe(8);
    expect(camera.position.y).toBeCloseTo(2 * waterline - 8, 7);
    for (const point of [new Vector3(-2, waterline, 3), new Vector3(1, 4, -1)]) {
      const physical = point.clone().applyMatrix4(transform);
      const virtual = point.clone();
      virtual.y = 2 * waterline - point.y;
      virtual.project(eye);
      expect(physical.x).toBeCloseTo(virtual.x, 7);
      expect(physical.y).toBeCloseTo(-virtual.y, 7);
      expect(physical.z).toBeCloseTo(virtual.z, 7);
    }
  });

  it('reduces swell to zero where the surface meets the bed', () => {
    for (const bed of [waterline, waterline + 1]) {
      expect(surfaceDepth(0.3, -1.4, bed)).toEqual({ depth: 0, height: waterline });
    }
    const samples = Array.from({ length: 64 }, (_, i) => surfaceDepth(i / 10, -1.4, waterline - 0.9));
    expect(samples.every(({ depth }) => depth === 0.9)).toBe(true);
    expect(Math.max(...samples.map(({ height }) => height))).toBeGreaterThan(waterline + 0.006);
    expect(Math.min(...samples.map(({ height }) => height))).toBeLessThan(waterline - 0.006);
    for (let i = 0; i < 20; i++) {
      const bed = waterline - 0.00001 * i;
      expect(surfaceDepth(i * 0.55, 1, bed).height).toBeGreaterThanOrEqual(bed);
    }
  });
});

// A shader-only color gradient can still leave boulders hovering over
// a visibly different mesh. Inspect the actual bank and its normals.
it('fits indexed, smooth banks to the same bed sampled for water and props', () => {
  const { ground, level } = land(3, 'islands', [], [], false, false, false);
  try {
    const p = ground.geometry.attributes.position;
    const normals = ground.geometry.attributes.normal;
    expect(ground.geometry.index).not.toBeNull();
    expect(ground.material.flatShading).toBe(false);
    let shore = 0;
    for (let i = 0; i < p.count; i += 13) {
      const y = p.getY(i);
      if (Math.abs(y - waterline) > 0.12) continue;
      shore++;
      expect(y).toBeCloseTo(level(p.getX(i), p.getZ(i)), 4);
      expect(normals.getY(i)).toBeGreaterThan(0.3);
    }
    expect(shore).toBeGreaterThan(50);
  } finally {
    ground.geometry.dispose();
    ground.material.dispose();
  }
});

describe('water in map illustrations', () => {
  it('blocks swell at a headland and rebuilds it downstream', () => {
    const width = 21;
    const wet = new Float32Array(14 * width).fill(2);
    const center = width * 2 + 10;
    const coast = exposure(wet, width, 0.1);
    expect(coast.every((v) => v === 1)).toBe(true);
    wet.fill(0, center - 4, center + 5);
    const quiet = exposure(wet, width, 0.1);
    expect(quiet[center]).toBe(0);
    expect(quiet[center + width]).toBeLessThan(0.1);
    expect(quiet[center - width]).toBe(1);
    expect(quiet[center + width + 5]).toBeLessThan(quiet[center + width - 5]);
    expect(quiet[center + width * 10]).toBeGreaterThan(quiet[center + width]);
    expect(quiet.every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('changes wave height at equal depth in the lee of a bank', () => {
    const open = surfaceDepth(0.3, -1.4, -1);
    const quiet = surfaceDepth(0.3, -1.4, -1, 0.17);
    expect(quiet.height - waterline).toBeCloseTo((open.height - waterline) * 0.17, 7);
    expect(quiet.depth).toBe(open.depth);
  });

  it('centres wake and contact on the waterline of an offset, rotated hull', () => {
    const boat = new Object3D();
    boat.position.set(-2, 5, 1);
    boat.rotation.y = Math.PI / 3;
    boat.scale.set(0.75, 1.1, 2);
    const hull = { bow: 1, stern: -2, halfBeam: 0.4 };
    const { keel, heading } = wake(boat, hull);
    expect(heading.length()).toBeCloseTo(1);
    expect(keel.w).toBeCloseTo(0.3);
    expect(keel.z).toBe(6);
    for (const sign of [-1, 1]) {
      const end = boat.localToWorld(new Vector3(0, 0, sign < 0 ? hull.stern : hull.bow));
      expect(keel.x + heading.x * keel.z * 0.5 * sign).toBeCloseTo(end.x, 7);
      expect(keel.y + heading.y * keel.z * 0.5 * sign).toBeCloseTo(end.z, 7);
    }
  });
});
