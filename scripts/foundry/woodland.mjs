import * as T from 'three';
import { grow } from './growth.mjs';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { group } from './joinery.mjs';
import { freeModel, recipe } from './studio.mjs';
import { loosePieces } from './pieces.mjs';

// Bring studio branches and foliage out of their display scenes. Keep the
// wood and needles in the same coordinate system while bending the crown.
function transplant(root, source, hex, warp) {
  const geo = source.geometry.clone().applyMatrix4(source.matrixWorld);
  bend(geo, warp);
  root.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color: hex })));
}

// Bend every vertex in each cluster together. A source corner can be shared
// by multiple flat-shaded faces, so displace only in mesh space.
function bend(geo, deform) {
  const p = geo.attributes.position,
    v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    deform(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
}
function copyCluster(root, mesh, x, y, z, w, h, d, hex, yaw = 0, slope = 0) {
  // The original combined canopies omit hidden faces where clusters touch.
  // After separating them, close each cluster over its own outer vertices.
  const attr = mesh.geometry.attributes.position;
  const points = Array.from({ length: attr.count }, (_, i) => new T.Vector3().fromBufferAttribute(attr, i));
  const geo = new ConvexGeometry(points).center();
  const b = new T.Mesh(geo, new T.MeshStandardMaterial({ color: hex }));
  const box = geo.boundingBox.getSize(new T.Vector3());
  b.scale.set(w / box.x, h / box.y, d / box.z);
  b.position.set(x, y, z);
  b.rotation.set(0.17 * Math.cos(yaw), yaw, slope, 'YXZ');
  b.userData.cluster = true;
  root.add(b);
}

async function parts(id) {
  const tree = await freeModel(id);
  return loosePieces(tree.getObjectByProperty('isMesh', true));
}

// Use the pinned pine's trunk and needle envelope as the guide for the
// six new whorls. Let each species lean away from the prevailing wind.
function pine(source, high = false) {
  const [needles, trunk] = source.map((m) => new T.Mesh(m.geometry.clone(), m.material));
  bend(needles.geometry, (p) => {
    p.x += (high ? 0.38 : -0.136) * (p.y / 9) ** 2;
    p.z += 0.095 * Math.sin(0.82 * p.y);
  });
  bend(trunk.geometry, (p) => {
    p.x *= 0.709;
    p.z *= 0.709;
  });
  const g = group();
  g.add(trunk, needles);
  return g;
}

// Work on the individual pieces of the original crowns. Keep the stems
// attached while the smaller stems bend and the leaves catch the light.
// Foliage rows give color, relative width/height/depth and local offsets.
// The order follows the disconnected clusters of each pinned source mesh.
function deciduous(source, start, foliage, sway, rise) {
  const root = group();
  for (const [index, mesh] of source.entries()) {
    const geo = mesh.geometry;
    const c = geo.boundingBox.getCenter(new T.Vector3());
    if (index >= start) {
      const [color, w, h, d = w, x = 0, y = 0, z = 0] = foliage[index - start];
      const size = geo.boundingBox.getSize(new T.Vector3());
      copyCluster(
        root,
        mesh,
        c.x + x,
        c.y + y,
        c.z + z,
        size.x * w,
        size.y * h,
        size.z * d,
        color,
        index * 2.4,
        0.17 * Math.sin(index * 3.36),
      );
    } else root.add(mesh);
  }
  bendTree(root, sway, rise);
  return root;
}
function bendTree(root, offset, rise) {
  root.updateMatrixWorld(true);
  for (const m of root.children) {
    const geo = m.geometry.applyMatrix4(m.matrixWorld);
    m.position.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    m.rotation.set(0, 0, 0);
    bend(geo, (p) => {
      const t = p.y / 6;
      p.y += p.x * t * rise;
      p.x += offset * t * t + 0.1 * Math.sin(5 * t);
    });
  }
}
function birch(source) {
  const root = deciduous(
    source,
    8,
    [
      [0xb4cb54, 1.24, 1.14, 1.25, 0.06, 0.1],
      [0x6eae49, 1.79, 1.73, 1.81, -0.05, 0.094],
      [0x77b534, 1.65, 1.67, 1.87, 0.093],
      [0x8ec64c, 1.56, 1.78, 1.72, 0.08],
      [0x96b947, 1.82, 1.97, 1.86, 0, 0.18, 0.08],
      [0x5a9943, 1.5, 1.75, 1.62, -0.12],
    ],
    -0.36,
    0.12,
  );
  copyCluster(root, source[11], 0.024, 4.44, 0.37, 1.452, 1.794, 1.477, 0x95bb42, 0.225, 0.013);
  copyCluster(root, source[9], -0.476, 5.361, 0.05, 1.645, 1.57, 1.061, 0x8eaf42, 2.04, 0.37);
  return root;
}
function maple(source, birch) {
  const root = deciduous(
    source,
    8,
    [
      [0xf6af2e, 1, 1.12, 0.951, 0.02, -0.03],
      [0xec7123, 1.11, 1, 1.18, 0.243],
      [0xdf8638, 1.1, 1.19, 1.2, -0.102, -0.093],
      [0xe3a62d, 1.012, 0.875, 0.95, 0.29],
      [0xd96624, 1.097, 1, 0.817, -0.184],
      [0xae7226, 1, 0.92, 0.976],
    ],
    0.41,
    0.15,
  );
  copyCluster(root, birch[11], -0.67, 5.18, 0.91, 1.7, 1.45, 1.74, 0xf68b23, 1.82, 0.5);
  copyCluster(root, birch[12], 0.655, 5.02, -0.91, 1.52, 1.44, 1.4, 0xea7526, 2.63);
  copyCluster(root, birch[9], -0.217, 3.42, 1.118, 1.36, 1.195, 1.156, 0xffb937, -0.55, 0.04);
  return root;
}
function oak(source, birch) {
  const root = deciduous(
    source,
    4,
    [
      [0x5f9c3b, 1.07, 1.052, 1.11, 0, -0.12],
      [0x43884a, 1.036, 1.14],
      [0x5c9b3d, 0.991, 1.12],
      [0x30734d, 1, 0.91],
      [0x458a4f, 1, 0.976, 1],
      [0x77a643, 1.24, 1.16, 1],
      [0x8ab855, 1.06, 0.926],
      [0x619b3e, 1.1, 1.1],
    ],
    0.199,
    -0.251,
  );
  copyCluster(root, birch[10], 0.17, 5.46, 0.82, 1.972, 1.41, 1.46, 0x8ebd44, 2.34, 0.16);
  copyCluster(root, birch[9], -0.22, 3.69, -1.5, 1.91, 1.46, 1.362, 0x568c35, 0.17, -0.22);
  copyCluster(root, birch[13], -1.44, 3.07, 0.76, 1.75, 1.21, 1.656, 0x448438, 2.7, 0.257);
  return root;
}
function elm(source, birch) {
  const root = deciduous(
    source,
    3,
    [
      [0x3b804f, 1.014, 1.108, 1.056, 0.09, 0.051],
      [0x3b844f, 1.065, 1.22, 0.995],
      [0x549544, 0.981, 1.677, 1.19],
      [0x306f49, 0.985, 1.36],
      [0x2c7e52, 1.18, 1.35],
    ],
    -0.39,
    0.26,
  );
  copyCluster(root, birch[9], -0.74, 5.22, 1.052, 2.166, 1.727, 1.69, 0x458e52, 3.43, -0.281);
  copyCluster(root, birch[13], -0.891, 5.36, -1.007, 2.29, 1.974, 1.773, 0x529645, 1.276, -0.097);
  copyCluster(root, birch[11], 0.968, 6.51, 0.136, 1.734, 2.172, 1.838, 0x5a9c44, 0.267, 0.5);
  copyCluster(root, birch[11], 0.071, 4.296, -0.51, 1.71, 1.556, 1.637, 0x38794a, 2.128, -0.12);
  return root;
}

// The bonsai's five shorter branches stay close to the trunk. Fit smaller
// faceted clusters over their pads and plant the trunk on level ground.
function cedar(birch) {
  const scene = recipe('cedar-bonsai-rock', { detail: false });
  scene.updateMatrixWorld(true);
  const tree = scene.getObjectByName('CedarBonsai'),
    pads = tree.getObjectByName('BonsaiPads');
  const root = group();
  const wind = (p) => {
    const base = Math.max(0, (1.56 - p.y) * 2.23);
    p.x = (p.x + 0.178 * base - 0.45 * Math.max(0, p.y - 1.56)) * 0.465;
    p.z = (p.z + base * 0.045) * 0.539;
    p.y += 0.097 * p.x;
    if (p.y < 1.21) p.y = 1.106;
  };
  const trunk = tree.children.find(
    (m) => m.isMesh && m.geometry.type === 'BufferGeometry' && m.geometry.index?.count === 168 * 3,
  );
  transplant(root, trunk, 0x795136, wind);
  for (const i of [0, 1, 2, 3, 5]) {
    const leaves = pads.children[i * 2 + 1];
    const center = new T.Box3().setFromObject(leaves).getCenter(new T.Vector3());
    wind(center);
    const { x, y, z } = center;
    const col = [0x5a9d63, 0x33795d, 0x377549, 0x2b6b5c, 0, 0x4d955a][i];
    copyCluster(
      root,
      birch[9 + (i % 5)],
      x,
      y,
      z,
      0.608 - 0.031 * i,
      0.378 - 0.022 * i,
      0.514 - 0.02 * i,
      col,
      i * 2.4,
      -0.14,
    );
    copyCluster(
      root,
      birch[11],
      x + 0.115,
      y + 0.097,
      z + 0.092,
      0.421,
      0.296,
      0.427,
      [0x76a943, 0x579846, 0x42885d][i % 3],
      i,
      0.179,
    );
  }
  return root;
}

// Reuse the flowering tree's curves with fewer sides on the fine wood.
// Its branch tips and cluster centers share the bend toward the light.
function linden(birch) {
  const scene = recipe('sakura-blossom-tree', { detail: false });
  scene.updateMatrixWorld(true);
  const grove = scene.getObjectByName('SakuraGrove'),
    canopy = grove.getObjectByName('BlossomCanopy');
  const root = group();
  const wind = (p) => {
    p.x = 0.824 * (p.x + 0.132 * Math.max(0, 1.38 - p.y) - 0.305 * Math.max(0, p.y - 1.39));
    p.y += 0.105 * p.z;
    if (p.y < 0.226) p.y = 0.139;
  };
  for (const limb of grove.children) {
    if (limb.geometry?.type !== 'TubeGeometry') continue;
    const { path, radius } = limb.geometry.parameters;
    const part = limb.clone();
    part.geometry = new T.TubeGeometry(path, 5, radius, 6);
    transplant(root, part, 0x70492b, wind);
  }
  for (const [i, color] of [0xa4b747, 0x82a841, 0x65913b, 0x5c853a, 0x87a732, 0xb8bd46, 0x87b443].entries()) {
    const leaves = canopy.children[i];
    const box = new T.Box3().setFromObject(leaves);
    const c = box.getCenter(new T.Vector3()),
      s = box.getSize(new T.Vector3());
    wind(c);
    copyCluster(
      root,
      birch[9 + (i % 5)],
      c.x,
      c.y,
      c.z,
      s.x * 0.838,
      s.y * 1.278,
      s.z,
      color,
      i * 2.73,
      0.346 * (i % 2 ? 1 : -1),
    );
  }
  return root;
}

export async function woodland() {
  const leaves = await parts('birch-tree-181b33');
  const conifer = await parts('tall-pine-tree-ab4108');
  return grow({
    oak: oak(await parts('oak-tree-50ee7c'), leaves),
    elm: elm(await parts('broadleaf-oak-997c22'), leaves),
    maple: maple(await parts('maple-tree-65fa12'), leaves),
    birch: birch(leaves),
    linden: linden(leaves),
    pine: pine(conifer),
    fir: pine(conifer, true),
    cedar: cedar(leaves),
  });
}
