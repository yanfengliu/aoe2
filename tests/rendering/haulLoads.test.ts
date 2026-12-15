import { Box3, Color, Mesh, MeshBasicMaterial, Ray, Raycaster, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { haulLoads } from '../../scripts/foundry/haulLoads.mjs';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

const cargo = ['woodLoad', 'stoneLoad', 'goldLoad', 'foodLoad'] as const;
const loads = haulLoads();

it('bakes four distinct bundles identically each time without an art catalog', () => {
  expect(Object.keys(loads).sort()).toEqual([...cargo].sort());
  expect(new Set(cargo.map(id => loads[id].points)).size).toBe(cargo.length);
  expect(haulLoads()).toEqual(loads);
});

it.each(cargo)('ships the same %s surfaces, topology and colors as the offline recipe', id => {
  // Compare packed finishes too. The untextured decoder skips material ranges.
  expect(artwork[id]).toEqual(loads[id]);
  const { geometry: actual } = decodeArtwork(artwork[id]);
  const { geometry: source } = decodeArtwork(loads[id]);
  try {
    expect(actual.index!.array).toEqual(source.index!.array);
    for (const key of Object.keys(source.attributes)) {
      expect(actual.attributes[key].array).toEqual(source.attributes[key].array);
    }
  } finally {
    actual.dispose();
    source.dispose();
  }
});

it.each(cargo)('%s fits a villager, sits upright and survives packing without collapsed faces', id => {
  const { geometry, rig } = decodeArtwork(loads[id]);
  try {
    expect(rig).toBeUndefined();
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    expect(bounds.min.y).toBeCloseTo(0, 5);
    expect(bounds.max.y).toBeGreaterThanOrEqual(.48);
    expect(bounds.max.y).toBeLessThanOrEqual(.58);
    expect(bounds.min.x).toBeCloseTo(-bounds.max.x, 5);
    expect(bounds.min.z).toBeCloseTo(-bounds.max.z, 5);
    expect(bounds.max.x).toBeGreaterThanOrEqual(.225);
    expect(bounds.max.x).toBeLessThanOrEqual(.3);
    expect(bounds.max.z).toBeGreaterThanOrEqual(.14);
    expect(bounds.max.z).toBeLessThanOrEqual(.18);
    expect(geometry.getAttribute('heraldry').array.every(t => t === 0)).toBe(true);
    const points = geometry.getAttribute('position');
    const colors = geometry.getAttribute('color');
    const pigments = Array.from({ length: points.count }, (_, i) => new Color().fromBufferAttribute(colors, i).getHex());
    expect(new Set(pigments).size).toBeGreaterThanOrEqual(12);
    const faces = geometry.index!.array;
    expect(faces.length / 3).toBeLessThan(600);
    const triangle = new Triangle();
    let smallest = Infinity;
    for (let i = 0; i < faces.length; i += 3) {
      triangle.a.fromBufferAttribute(points, faces[i]);
      triangle.b.fromBufferAttribute(points, faces[i + 1]);
      triangle.c.fromBufferAttribute(points, faces[i + 2]);
      smallest = Math.min(smallest, triangle.getArea());
    }
    expect(smallest).toBeGreaterThan(1e-7);
  } finally {
    geometry.dispose();
  }
});

// Quantization can separate a barley ear from a stalk or a strap from
// the willow. Follow actual contacts, allowing disjoint paint vertices.
it.each(cargo)('%s has no detached pieces', id => {
  const { geometry } = decodeArtwork(loads[id]);
  const ray = new Ray(), hit = new Vector3();
  function crosses(edges: Vector3[], [a, b, c]: Vector3[]): boolean {
    return edges.some((p, i) => {
      if (p.equals(a) || p.equals(b) || p.equals(c)) return true;
      const q = edges[(i + 1) % 3];
      ray.origin.copy(p);
      ray.direction.subVectors(q, p).normalize();
      return !!ray.intersectTriangle(a, b, c, false, hit) && p.distanceToSquared(hit) <= p.distanceToSquared(q);
    });
  }
  try {
    const position = geometry.getAttribute('position');
    const indices = geometry.index!.array;
    const triangles = Array.from({ length: indices.length / 3 }, (_, i) => {
      const corners = [0, 1, 2].map(j => new Vector3().fromBufferAttribute(position, indices[3 * i + j]));
      return { corners, box: new Box3().setFromPoints(corners) };
    });
    const joined = [triangles[0]];
    const loose = new Set(triangles.slice(1));
    for (const a of joined) {
      for (const b of loose) {
        if (a.box.intersectsBox(b.box) && (crosses(a.corners, b.corners) || crosses(b.corners, a.corners))) {
          joined.push(b);
          loose.delete(b);
        }
      }
    }
    expect(loose.size).toBe(0);
  } finally {
    geometry.dispose();
  }
});

// Look down at the back of the load from both diagonals. Count first hits
// at about 16 pixels per bundle, so hidden or hairline accents cannot pass.
it.each(cargo)('%s shows its cargo from either side at play scale', id => {
  const { geometry } = decodeArtwork(loads[id]);
  const model = new Mesh(geometry, new MeshBasicMaterial());
  const colors = geometry.getAttribute('color');
  const eye = new Raycaster();
  try {
    for (const side of [-1, 1]) {
      const forward = new Vector3(-side, -.86, -1).normalize();
      const right = new Vector3(1, 0, -side).normalize();
      const up = right.clone().cross(forward);
      const center = new Vector3(0, .26, 0).sub(forward);
      let lit = 0, accents = 0;
      for (let x = -10; x <= 10; x++) {
        for (let y = -10; y <= 10; y++) {
          eye.set(center.clone().addScaledVector(right, x * .035).addScaledVector(up, y * .035), forward);
          const hit = eye.intersectObject(model, false)[0]?.face;
          if (!hit) continue;
          lit++;
          const { r, g, b } = new Color().fromBufferAttribute(colors, hit.a).convertLinearToSRGB();
          if (id === 'woodLoad' && Math.abs(hit.normal.x) > .95 && r > .8 && g > .56) accents++;
          if (id === 'stoneLoad' && b > .55 && Math.abs(b - r) < .14) accents++;
          if (id === 'goldLoad' && r > .9 && g > .6 && b < .42) accents++;
          if (id === 'foodLoad' && r > .7 && g < .39 && b < .32) accents++;
        }
      }
      expect(lit).toBeGreaterThan(65);
      expect(accents).toBeGreaterThanOrEqual(6);
    }
  } finally {
    geometry.dispose();
    model.material.dispose();
  }
});
