import * as T from 'three';

// Pair a field model and its close-up at bake time. Both are packed
// in one coordinate frame so changing scale never moves the subject.
export const closeModels = new WeakMap();

// Split a painted source mesh at disconnected components. A hard edge can
// duplicate the vertex, so match positions before gathering whole faces.
export function loosePieces(mesh) {
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  geometry.applyMatrix4(mesh.matrixWorld);
  const { position, color } = geometry.attributes;
  const owners = new Map();
  const point = new T.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    const keys = [0, 1, 2].map((j) =>
      point
        .fromBufferAttribute(position, i + j)
        .toArray()
        .join(),
    );
    const connected = new Set(keys.map((key) => owners.get(key)).filter(Boolean));
    const part = connected.values().next().value ?? { keys: new Set(), faces: [] };
    for (const other of connected) {
      if (other === part) continue;
      part.faces.push(...other.faces);
      for (const key of other.keys) {
        part.keys.add(key);
        owners.set(key, part);
      }
    }
    for (const key of keys) {
      part.keys.add(key);
      owners.set(key, part);
    }
    part.faces.push(i, i + 1, i + 2);
  }

  return Array.from(new Set(owners.values()), ({ faces }) => {
    const part = new T.BufferGeometry();
    for (const [name, src] of [
      ['position', position],
      ['color', color],
    ]) {
      const values = new Float32Array(faces.length * 3);
      faces.forEach((v, i) => point.fromBufferAttribute(src, v).toArray(values, i * 3));
      part.setAttribute(name, new T.BufferAttribute(values, 3));
    }
    part.computeVertexNormals();
    part.computeBoundingBox();
    return new T.Mesh(part, mesh.material);
  });
}
