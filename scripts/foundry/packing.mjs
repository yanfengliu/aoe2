// Only the offline build needs Form Foundry. The game consumes indexed, quantized
// triangles with vertex paint and, for actors, two weights per vertex. Indices
// are shared across creases because the fragment shader derives facet normals.
import { Color, Vector3 } from 'three';
import { Buffer } from 'node:buffer';
import { deflateSync } from 'node:zlib';
import { skylight } from './skylight.mjs';

export function compress(bytes) {
  return deflateSync(bytes, { level: 9 }).toString('base64');
}

export function packGeometry(geometry, paint, rig, frame, field) {
  const { position, color, joints } = geometry.attributes;
  const { surfaces } = geometry.userData;
  const keyToSlot = new Map();
  const path = geometry.index.array;
  const stride = rig ? 14 : 11;
  const raw = Buffer.alloc(position.count * stride);
  const indices = Buffer.alloc(path.length * 2);
  geometry.computeBoundingBox();
  const bounds = frame ?? geometry.boundingBox;
  const scale = bounds.getSize(new Vector3());
  const ambient = skylight(geometry, scale);
  const linear = new Color();
  let n = 0;
  function slot(v) {
    const x = position.getX(v),
      y = position.getY(v),
      z = position.getZ(v);
    const byte = (value) => Math.max(0, Math.min(255, Math.round(value * 255)));
    const rel = (p, low, width) => Math.round(((p - low) * 65535) / (width || 1));
    const px = rel(x, bounds.min.x, scale.x);
    const py = rel(y, bounds.min.y, scale.y);
    const pz = rel(z, bounds.min.z, scale.z);
    const hex = linear.fromBufferAttribute(color, v).getHex();
    const [tint, mask] = paint(hex, py / 65535, px / 65535, pz / 65535);
    const a = joints?.getX(v) ?? 0;
    const b = joints?.getY(v) ?? 0;
    const blend = byte(joints?.getZ(v) ?? 0);
    const team = byte(mask);
    const key = [px, py, pz, tint, team, ambient[v], a, b, blend, surfaces?.materials[v]].join('/');
    let j = keyToSlot.get(key);
    if (j === undefined) {
      j = n++;
      keyToSlot.set(key, j);
      const offset = stride * j;
      raw.writeUInt16LE(px, offset);
      raw.writeUInt16LE(py, offset + 2);
      raw.writeUInt16LE(pz, offset + 4);
      raw.writeUIntBE(tint, offset + 6, 3);
      raw[offset + 9] = team;
      raw[offset + stride - 1] = ambient[v];
      if (rig) {
        raw[offset + 10] = a;
        raw[offset + 11] = b;
        raw[offset + 12] = blend;
      }
    }
    return j;
  }
  // Place every vertex used at a distance first. The renderer can stop
  // decoding there. The full-size mesh keeps its original triangle order.
  const start = field?.start ?? 0;
  for (let i = 0; i < start; i++) indices.writeUInt16LE(slot(path[i]), i * 2);
  let distant;
  if (field) {
    distant = Buffer.alloc(field.faces.length * 2);
    for (let i = 0; i < field.faces.length; i++) distant.writeUInt16LE(slot(field.faces[i]), i * 2);
  }
  for (let i = start; i < path.length; i++) indices.writeUInt16LE(slot(path[i]), i * 2);
  const rounded = (values) => values.map((x) => Number(x.toFixed(6)));
  return {
    size: rounded(scale.toArray()),
    origin: rounded([bounds.min.x, bounds.min.y, bounds.min.z]),
    points: compress(raw.subarray(0, n * stride)),
    faces: compress(indices),
    ...(surfaces ? { finishes: surfaces.ranges } : {}),
    ...(rig ? { rig } : {}),
    ...(field?.support ? { sole: Array.from(field.support, slot) } : {}),
    ...(distant ? { field: compress(distant) } : {}),
  };
}
