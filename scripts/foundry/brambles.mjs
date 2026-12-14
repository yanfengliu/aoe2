import * as T from 'three';
import { group } from './joinery.mjs';
import { freeModel, recipe } from './studio.mjs';
import { canes, raceme } from './canes.mjs';
import { closeModels, loosePieces } from './pieces.mjs';

// Place each cane tip with the spread and colour of its new growth.
// The next list chooses the clusters to fruit, with one bearing per bunch.
const varieties = {
  berries: {
    colors: [0x335b32, 0x47702f, 0x749638],
    clumps: [
      [-0.224, 0.302, -0.072, 0.521, 0.445, 0.603, 1],
      [0.201, 0.302, 0.043, 0.532, 0.473, 0.62, 2],
      [0.256, 0.165, -0.186, 0.423, 0.275, 0.433, 0],
      [0.033, 0.196, 0.236, 0.579, 0.311, 0.372, 1],
      [-0.264, 0.156, 0.148, 0.344, 0.266, 0.465, 0],
      [-0.012, 0.189, -0.245, 0.46, 0.323, 0.401, 1],
    ],
    fruit: [
      [0, -2.24],
      [0, 2.69],
      [1, 0.4],
      [1, 1.68],
      [2, -0.72],
    ],
  },
  berryTrail: {
    colors: [0x245739, 0x3b692b, 0x699231],
    clumps: [
      [-0.283, 0.210, -0.024, 0.49, 0.346, 0.49, 2],
      [0.274, 0.251, -0.099, 0.515, 0.379, 0.543, 1],
      [0.107, 0.206, 0.239, 0.468, 0.339, 0.491, 0],
      [-0.099, 0.180, -0.272, 0.485, 0.31, 0.399, 1],
      [-0.215, 0.158, 0.208, 0.388, 0.264, 0.309, 0],
      [0.009, 0.252, 0.017, 0.424, 0.335, 0.432, 1],
    ],
    fruit: [
      [0, 2.99],
      [1, -0.31],
      [2, 1.14],
      [3, -1.84],
      [5, 1.874],
    ],
  },
  berryDome: {
    colors: [0x376528, 0x4a772c, 0x729339],
    clumps: [
      [0.043, 0.39, -0.012, 0.536, 0.47, 0.487, 2],
      [-0.189, 0.233, -0.134, 0.461, 0.37, 0.505, 1],
      [0.242, 0.224, 0.108, 0.435, 0.394, 0.52, 0],
      [-0.144, 0.209, 0.211, 0.473, 0.363, 0.426, 1],
      [0.119, 0.204, -0.229, 0.461, 0.331, 0.395, 0],
      [-0.3, 0.302, 0.1, 0.39, 0.312, 0.36, 1],
    ],
    fruit: [
      [0, 0.47],
      [1, -2.34],
      [2, -0.043],
      [3, 1.943],
      [4, -1.12],
    ],
  },
};
function sprig(parent, source, center, hex, w, h, d) {
  const g = source.geometry.clone().center();
  g.deleteAttribute('color');
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ color: hex }));
  mesh.position.copy(center);
  const size = g.boundingBox.getSize(new T.Vector3());
  mesh.scale.set(w / size.x, h / size.y, d / size.z);
  parent.add(mesh);
  return mesh;
}
// Round the fruit for the gallery and the closest camera. Tuck both
// poles into the flesh and turn the stem scar towards the cane.
function ripe(berry, stem, radius, hue) {
  const shape = [
    [0, -0.91],
    [0.53, -0.95],
    [0.972, -0.354],
    [0.944, 0.416],
    [0.599, 0.877],
    [0, 0.728],
  ].map(([x, y]) => new T.Vector2(x, y));
  const g = new T.LatheGeometry(shape, 8);
  const points = g.attributes.position;
  // Each end of the profile lies on the rotation axis. Keep one
  // triangle per sector there, and two between adjacent rings.
  const indices = [];
  const face = new T.Triangle();
  for (let i = 0; i < g.index.count; i += 3) {
    const a = g.index.getX(i),
      b = g.index.getX(i + 1),
      c = g.index.getX(i + 2);
    face.a.fromBufferAttribute(points, a);
    face.b.fromBufferAttribute(points, b);
    face.c.fromBufferAttribute(points, c);
    if (face.getArea() > 1e-8) indices.push(a, b, c);
  }
  g.setIndex(indices);
  const c = new T.Color(hue);
  const blossom = new T.Color(0xeb7551);
  const colors = [];
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i),
      t = points.getY(i),
      v = points.getZ(i);
    const light = 0.073 + 0.12 * (u + 1) * (1 - t * t);
    const shade = 0.69 + 0.331 * (u * u + v * v);
    colors.push(...c.clone().lerp(blossom, light).multiplyScalar(shade).toArray());
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true }));
  mesh.position.copy(berry.position);
  mesh.scale.set(radius, 1.06 * radius, radius);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), stem.clone().sub(berry.position).normalize());
  mesh.userData.layer = berry.userData.layer;
  return mesh;
}

function bush(pieces, berries, leaves, { colors, clumps, fruit }) {
  const near = group(),
    far = group();
  const { plant, centers, low } = canes(clumps, colors);
  // A short woody stool from the Polyfork shrub holds the new canes.
  const foot = sprig(far, pieces[0], new T.Vector3(0, 0.041, 0), 0x644733, 0.144, 0.082, 0.139);
  foot.rotation.y = fruit[0][1];
  near.add(foot.clone());
  for (const [i, [n, angle]] of fruit.entries()) {
    const bunch = raceme(plant, centers[n], angle, 0.019 + 0.0019 * Math.sin(i * 4.3), i);
    for (const [j, { fruit: point, stem, r }] of bunch.entries()) {
      const source = berries[(i * 3 + j) % berries.length];
      const hue = i === 3 && j === 0 ? 0xf26b2f : [0xba2642, 0xcb1633, 0xec4131][j];
      const berry = sprig(far, source, point, hue, 2 * r, 2.19 * r, 2 * r);
      berry.userData.layer = j === 1 ? 1 : j === (i % 2) * 2 ? 2 : 3;
      berry.rotation.set(0.18 * i, i * 2.38 + j, 0.284 * Math.sin(i + j));
      near.add(ripe(berry, stem, r, hue));
      // Attach a pointed leaf at the fruit stalk, picked or unpicked.
      const leaf = sprig(near, leaves[(3 * i + j) % leaves.length], stem, colors[(i + j) % 3], 0.077, 0.015, 0.036);
      leaf.rotation.set(-0.243, j * 1.757 - angle, 0.249, 'YXZ');
    }
  }
  near.add(plant.mesh(), low.mesh());
  far.add(plant.outline.mesh(), plant.sprays.mesh());
  // The plant turns around its central cane. Keep the origin stable
  // for both scales even when one side grows longer branches.
  closeModels.set(far, { model: finish(near), pivot: new T.Vector3() });
  return finish(far);
}

function finish(g) {
  // The studio joins ordinary meshes in traversal order. Prefixes end
  // on whole meshes. All densities share the same leaves, pivot and light.
  const layer = (mesh) => mesh.userData.layer ?? 0;
  g.children.sort((a, b) => layer(a) - layer(b));
  g.userData.berryCutoffs = [1, 2].map((n) =>
    g.children
      .filter((mesh) => layer(mesh) <= n)
      .reduce((count, { geometry }) => count + (geometry.index ?? geometry.attributes.position).count, 0),
  );
  return g;
}

export async function brambles() {
  const shrub = await freeModel('berry-bush-ee4812');
  const pieces = loosePieces(shrub.getObjectByName('berry-bush-mesh'));
  const studio = recipe('strawberry-clay-tower');
  const berries = loosePieces(studio.getObjectByName('StaticAccent'));
  // Separate the jar's pointed leaves from its flowers, soil and rim.
  const leaves = studio
    .getObjectsByProperty('name', 'StaticMatte')
    .flatMap(loosePieces)
    .filter((m) => {
      const box = m.geometry.boundingBox.getSize(new T.Vector3());
      const hue = new T.Color().fromBufferAttribute(m.geometry.attributes.color, 0);
      return hue.g > hue.r && box.x > 0.08 && box.y < 0.038;
    });
  if (berries.length < 3 || leaves.length < 5) throw new Error('Missing strawberry foliage or fruit');
  return Object.fromEntries(
    Object.entries(varieties).map(([key, layout]) => [key, bush(pieces, berries, leaves, layout)]),
  );
}
