import * as T from 'three';
import { noise } from './previewLight.mjs';

// A neighboring plot can cut into the elevated corner of a terrace.
// Use the actual slab on the baked model to find the four outer edges.
function slab(mesh) {
  const pos = mesh.geometry.attributes.position;
  const foot = new T.Box3();
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.031) foot.expandByPoint(v.fromBufferAttribute(pos, i));
  }
  if (foot.isEmpty()) return;
  return {
    cx: (foot.min.x + foot.max.x) * 0.5,
    cz: (foot.min.z + foot.max.z) * 0.5,
    width: foot.max.x - foot.min.x,
    depth: foot.max.z - foot.min.z,
  };
}

export function terrace(building, level, stone, paint) {
  const base = slab(building);
  if (!base) return;
  const group = new T.Group();
  building.add(group);
  group.position.set(base.cx, 0, base.cz);
  const w = base.width * 0.971,
    d = base.depth * 0.949;
  const point = new T.Vector3();
  let depth = 0;
  // The front step may extend a little beyond the face of the foundation.
  group.position.z -= base.depth * 0.021;
  group.updateWorldMatrix(true, false);
  for (const side of [-1, 1]) {
    for (let i = -8; i <= 8; i++) {
      for (const [x, z] of [
        [(side * w) / 2, (d * i) / 16],
        [(w * i) / 16, (side * d) / 2],
      ]) {
        point.set(x, 0, z).applyMatrix4(group.matrixWorld);
        depth = Math.max(depth, (point.y - level(point.x, point.z)) / building.scale.y);
      }
    }
  }
  if (depth < 0.016) return;
  const height = 0.159;
  const rows = Math.ceil((depth + 0.111) / height);
  function block(x, y, z, sx, sy, sz, color) {
    const stonework = new T.Mesh(stone, paint(color));
    stonework.position.set(x, y, z);
    stonework.scale.set(sx, sy, sz);
    stonework.castShadow = stonework.receiveShadow = true;
    group.add(stonework);
  }
  block(0, -height * rows * 0.5, 0, w - 0.029, height * rows + 0.008, d - 0.029, 0x4e4840);
  const tint = [0x897d70, 0x736655, 0x817261, 0x8c8174, 0x8b7866, 0x7a7265];
  for (let axis = 0; axis < 2; axis++) {
    const along = axis ? d : w,
      length = axis ? w : d;
    const count = Math.ceil(along / 0.395);
    const width = along / count;
    for (let j = 0; j < rows; j++) {
      const offset = 0.5 * ((axis + j) % 2);
      for (let i = 0; i < count + offset; i++) {
        const start = Math.max(0, i - offset) * width;
        const end = Math.min(count, i + 1 - offset) * width;
        const u = (start + end - along) * 0.5;
        const y = -height * (j + 0.5);
        for (const side of [-1, 1]) {
          const r = noise(i, j, 333 + side * 37 + axis);
          const c = tint[Math.floor((0.5 + 0.49 * r) * tint.length)];
          const v = side * (length * 0.5 - 0.018 + 0.005 * r);
          const span = end - start - 0.008;
          block(axis ? v : u, y, axis ? u : v, axis ? 0.039 : span, height - 0.007, axis ? span : 0.039, c);
        }
      }
    }
  }
}
