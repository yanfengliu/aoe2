import { BufferGeometry, Float32BufferAttribute, Vector3, Color } from 'three';

// The only imported body surfaces still used are these three civilian
// bases and two undergarments. Clothing, faces, hands and shoes follow
// the same skeleton, with their own materials in wardrobe.mjs.
const bases = {
  villager: ['body', 'attach-bottom-mesh'],
  farmer: ['body'],
  matron: ['body', 'garment-stockings'],
};
const sculpted = (name) =>
  name === 'Head' || name === 'Neck' || name.startsWith('Face_') || /(?:Hand|Foot|ToeBase)$/.test(name);

function tuck(v) {
  if (v.y < 1.331 || v.y > 1.469 || Math.abs(v.x) > 0.158) return;
  const pull = Math.min(1, (v.y - 1.331) / 0.094) * Math.min(1, (0.158 - Math.abs(v.x)) / 0.061);
  v.z *= 1 - 0.38 * pull;
  v.y -= pull * 0.015;
}

export function civilian(id, root, bones) {
  const keep = bases[id];
  if (!keep) throw Error('Unknown civilian ' + id);
  const indices = [],
    positions = [],
    colors = [],
    joints = [];
  const vec = new Vector3(),
    tint = new Color();
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !keep.includes(mesh.name)) return;
    const body = mesh.name === 'body';
    const {
      index,
      attributes: { position, color, skinIndex, skinWeight },
    } = mesh.geometry;
    const connections = mesh.skeleton.bones.map((b) => bones.indexOf(b));
    if (connections.includes(-1)) throw Error('No joint for ' + id + ':' + mesh.name);
    const remap = [];
    for (let i = 0; i < position.count; i++) {
      // Select the two dominant weights in a stable order, without
      // allocating and sorting an array at each vertex.
      let a = 0,
        b = 0,
        first = 0,
        second = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        const joint = connections[skinIndex.getComponent(i, k)];
        if (w > first) {
          b = a;
          second = first;
          a = joint;
          first = w;
        } else if (w > second) {
          b = joint;
          second = w;
        }
      }
      if (first === 0) throw Error('Unbound vertex on ' + id + ':' + mesh.name);
      if (body && sculpted(bones[a].name)) continue;
      vec.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      if (id !== 'matron') tuck(vec);
      if (color) tint.fromBufferAttribute(color, i).multiply(mesh.material.color);
      else tint.copy(mesh.material.color);
      const hex = tint.getHex();
      tint.setHex(body && id !== 'matron' && hex === 0xd6b394 ? (id === 'villager' ? 0xc69a75 : 0xb77e55) : hex);
      remap[i] = positions.length / 3;
      positions.push(vec.x, vec.y, vec.z);
      colors.push(tint.r, tint.g, tint.b);
      joints.push(a, second > 0 ? b : a, second / (first + second));
    }
    const at = (n) => remap[index?.getX(n) ?? n];
    for (let n = 0; n < (index?.count ?? position.count); n += 3) {
      const a = at(n),
        b = at(n + 1),
        c = at(n + 2);
      if (a !== undefined && b !== undefined && c !== undefined) indices.push(a, b, c);
    }
  });
  const geometry = new BufferGeometry();
  for (const [key, data] of Object.entries({ position: positions, color: colors, joints })) {
    geometry.setAttribute(key, new Float32BufferAttribute(data, 3));
  }
  geometry.setIndex(indices);
  return geometry;
}
