import { Buffer } from 'node:buffer';
import { inflateSync } from 'node:zlib';
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';

// Derive pick volumes from the same roof and walls that will be drawn.
// Clip edges to horizontal slabs, including long edges crossing a whole slab.
// Radii rounded outwards keep the border clickable after vertex quantization.
export function silhouette(geometry, withFire = true, anchored = false, frame = geometry.boundingBox) {
  const { position } = geometry.attributes;
  const indices = geometry.index.array;
  const { min, max } = geometry.boundingBox;
  // The foliage levels share an origin. Keep slicing the actual
  // surface but locate those slices in the same frame as the mesh.
  const center = frame.getCenter(new Vector3());
  const size = geometry.boundingBox.getSize(new Vector3());
  const a = new Vector3(),
    b = new Vector3(),
    point = new Vector3();
  const slabs = [];
  const layers = withFire ? 8 : 6;
  for (let row = 0; row < layers; row++) {
    const lo = min.y + (size.y * row) / layers;
    const hi = min.y + (size.y * (row + 1)) / layers;
    const extent = new Box3();
    for (let i = 0; i < indices.length; i++) {
      a.fromBufferAttribute(position, indices[i]);
      b.fromBufferAttribute(position, indices[i % 3 === 2 ? i - 2 : i + 1]);
      if (a.y >= lo && a.y <= hi) extent.expandByPoint(a);
      if (Math.abs(a.y - b.y) < 1e-9) continue;
      for (const cut of [lo, hi]) {
        const t = (cut - a.y) / (b.y - a.y);
        if (t > 0 && t < 1) extent.expandByPoint(point.lerpVectors(a, b, t));
      }
    }
    if (extent.isEmpty()) continue;
    const rect = extent.getSize(a);
    const origin = extent.getCenter(b);
    if (!anchored) origin.sub(center);
    slabs.push([origin.x, (lo + hi) * 0.5 - (anchored ? 0 : min.y), origin.z, rect.x + 0.0001, hi - lo, rect.z + 0.0001]);
  }

  const compact = (rows) => rows.map((row) => row.map((v) => Number(v.toFixed(5))));
  if (!withFire) return { slabs: compact(slabs), fire: [] };
  // Project each possible fire down to the uppermost solid triangle. A tower
  // may have empty space near its corners. Move inwards until it has a roof.
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
  const ray = new Raycaster();
  const downward = new Vector3(0, -1, 0);
  const fire = [];
  for (const [dx, dz] of [
    [-0.21, 0.206],
    [0.247, -0.065],
    [-0.09, -0.21],
  ]) {
    for (const ratio of [1, 0.75, 0.5, 0.25, 0]) {
      const x = dx * size.x * ratio,
        z = dz * size.z * ratio;
      ray.set(a.set(center.x + x, max.y + 1, center.z + z), downward);
      const surface = ray.intersectObject(mesh, false)[0];
      if (!surface || (surface.point.y < min.y + 0.185 * size.y && ratio > 0)) continue;
      fire.push([x, surface.point.y - min.y, z]);
      break;
    }
  }
  mesh.material.dispose();
  return { slabs: compact(slabs), fire: compact(fire) };
}

// A rest-pose shadow is stable while legs move. Sample the same affine
// rows and two bone weights as the GPU, keeping the actor's bind origin.
export function characterSilhouette(geometry, clip) {
  const frames = inflateSync(Buffer.from(clip, 'base64'));
  const posed = geometry.clone();
  const { position, joints } = posed.attributes;
  const p = new Vector3();
  const a = new Vector3(),
    b = new Vector3();
  const row = (offset) =>
    (p.x * frames.readInt16LE(offset) +
      p.y * frames.readInt16LE(offset + 2) +
      p.z * frames.readInt16LE(offset + 4) +
      frames.readInt16LE(offset + 6)) /
    4096;
  function skin(result, bone) {
    const offset = bone * 24;
    result.set(row(offset), row(offset + 8), row(offset + 16));
  }
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    p.y -= geometry.boundingBox.min.y;
    skin(a, joints.getX(i));
    skin(b, joints.getY(i));
    a.lerp(b, Math.round(255 * joints.getZ(i)) / 255);
    position.setXYZ(i, a.x, a.y, a.z);
  }
  posed.computeBoundingBox();
  const result = silhouette(posed, false, true);
  posed.dispose();
  return result;
}
