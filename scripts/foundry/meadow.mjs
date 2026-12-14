import * as T from 'three';
import { recipe } from './studio.mjs';
import { loosePieces } from './pieces.mjs';

// Gather several plants into each instance, with a gradient along every
// blade. Keep the two bends of the wider basal leaf and taper at the tip.
function patch(seed) {
  let state = seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const positions = [],
    colors = [],
    indices = [];
  const color = new T.Color();
  const root = new T.Group();
  function section(x, y, z, c, s, w, tint, light) {
    const index = positions.length / 3;
    positions.push(x + w * s, y, z - w * c);
    color
      .setHex(tint)
      .multiplyScalar(light)
      .toArray(colors, 3 * index);
    return index;
  }
  function blade(x, z, h, w, angle, lean, tint, base = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const pair = (y, shift, r, light) => {
      const u = x + c * shift,
        v = z + s * shift;
      const first = section(u, base + y, v, c, s, r, tint, light);
      section(u, base + y, v, c, s, -r, tint, light * 1.12);
      return first;
    };
    const i = pair(0, 0, w, 0.29);
    const m = pair(h * 0.46, lean * 0.098, w * 0.93, 0.68);
    const n = pair(h * 0.82, lean * 0.42, w * 0.52, 1.01);
    const tip = section(x + c * lean, base + h * (1 + random() * 0.13), z + s * lean, c, s, 0, tint, 1.36);
    indices.push(i, m, m + 1, i, m + 1, i + 1, m, n, n + 1, m, n + 1, m + 1, n, tip, n + 1);
  }
  function fan(x, z, h, count, dry) {
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2;
      const r = 0.017 * random();
      const height = h * (0.42 + random() * 0.69);
      const tint = dry ? (i % 3 ? 0xab9b49 : 0xc6ad62) : [0x819643, 0x75913a, 0x87a04e, 0xa2ae53, 0xa6ab4f][i % 5];
      blade(
        x + Math.cos(a) * r,
        z + Math.sin(a) * r,
        height,
        0.00225 + random() * 0.00235,
        a,
        h * (0.18 + random() * 0.54),
        tint,
      );
    }
  }
  function finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    root.add(new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })));
    return root;
  }
  return { fan, blade, finish, root };
}

export function meadow() {
  const grass = patch(77001);
  grass.fan(-0.043, -0.037, 0.083, 8, false);
  grass.fan(0.044, 0.011, 0.056, 7, false);
  grass.fan(-0.023, 0.062, 0.046, 5, false);

  const ears = patch(77009);
  const plant = recipe('ornamental-grass-planter');
  const grains = loosePieces(plant.getObjectByName('StaticAccent'));
  // Each ear consists of a plump base and a pointed cap.
  if (grains.length !== 12) throw Error('Seed head geometry changed');
  for (let i = 0; i < 2; i++) {
    const x = i ? -0.044 : 0.021,
      z = i ? -0.022 : 0.025,
      h = i ? 0.124 : 0.156;
    ears.fan(x, z, 0.064, 7, i === 0);
    const a = i ? 2.5 : 0.5;
    const dx = 0.023 * Math.cos(a),
      dz = 0.023 * Math.sin(a);
    const stalk = new T.Mesh(
      new T.CylinderGeometry(0.00125, 0.002, Math.hypot(dx, h, dz), 4, 1, true),
      new T.MeshStandardMaterial({ color: 0xa29946 }),
    );
    stalk.position.set(x + dx / 2, h * 0.5, z + dz / 2);
    stalk.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx, h, dz).normalize());
    ears.root.add(stalk);
    const head = new T.Group();
    head.add(...grains.slice(2 * i, 2 * i + 2));
    const box = new T.Box3().setFromObject(head);
    // Align the lowest ring of the ear with the stalk, including tilted heads.
    const base = new T.Vector3();
    let count = 0;
    for (const piece of head.children) {
      const attr = piece.geometry.attributes.position;
      for (let v = 0; v < attr.count; v++)
        if (attr.getY(v) < box.min.y + 0.013) {
          base.add(new T.Vector3().fromBufferAttribute(attr, v));
          count++;
        }
    }
    base.divideScalar(count);
    for (const part of head.children) {
      part.position.set(-base.x, -base.y, -base.z);
      part.material = new T.MeshStandardMaterial({ color: i ? 0xd6b561 : 0xe4c37a, vertexColors: true });
    }
    head.scale.set(0.113, 0.193, 0.113);
    head.position.set(x + dx, h - 0.001, z + dz);
    head.rotation.y = a;
    ears.root.add(head);
    ears.blade(x + 0.39 * dx, z + 0.39 * dz, 0.044, 0.003, a + 0.9, 0.027, 0xc5b460, 0.39 * h);
  }
  return { sward: grass.finish(), timothy: ears.finish() };
}
