import * as T from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { fit, group } from './joinery.mjs';
import { freeModel, recipe } from './studio.mjs';
import { closeModels, loosePieces } from './pieces.mjs';

import { weathered } from './strata.mjs';

// Stone source, x, z, width, depth, height, yaw and the lean of its beds.
const quarries = {
  limestone: [
    [0, 0.012, -0.1, 0.51, 0.44, 0.454, -0.34, 0.1],
    [1, -0.271, -0.063, 0.33, 0.35, 0.3, -0.34, 0.24],
    [2, 0.26, 0.012, 0.29, 0.38, 0.264, 0.21, 0.18],
    [5, -0.038, 0.176, 0.31, 0.27, 0.185, 0.03, 0.28],
    [4, -0.218, 0.197, 0.15, 0.209, 0.124, 0.14, 0.1],
  ],
  stoneLedge: [
    [1, -0.12, 0.002, 0.589, 0.48, 0.337, 0.17, -0.12],
    [3, -0.21, -0.128, 0.4, 0.34, 0.43, 0.26, -0.06],
    [2, 0.158, -0.076, 0.31, 0.43, 0.273, 0.05, -0.15],
    [5, 0.23, 0.129, 0.378, 0.24, 0.207, 0.14, -0.24],
    [6, -0.082, 0.247, 0.206, 0.174, 0.111, -0.1, -0.22],
  ],
  splitStone: [
    [0, -0.162, -0.046, 0.37, 0.405, 0.504, 0.19, -0.123],
    [1, 0.15, -0.106, 0.3, 0.365, 0.444, 0.1, 0.163],
    [5, 0.263, 0.085, 0.26, 0.264, 0.212, 0.27, 0.05],
    [4, -0.154, 0.165, 0.277, 0.186, 0.237, 0.2, -0.2],
    [6, -0.009, 0.041, 0.269, 0.283, 0.292, -0.36, 0.072],
  ],
};
const lodes = {
  gold: [
    [0, -0.053, -0.049, 0.562, 0.506, 0.541, 0.497, 0.126],
    [1, -0.26, 0.056, 0.357, 0.397, 0.316, 0.228, 0.195],
    [2, 0.236, -0.012, 0.395, 0.435, 0.376, -0.32, -0.11],
    [3, 0.024, 0.188, 0.38, 0.322, 0.235, 0.178, 0.137],
  ],
  goldVein: [
    [0, -0.106, -0.108, 0.52, 0.48, 0.49, 0.153, -0.098],
    [1, 0.213, -0.029, 0.404, 0.435, 0.354, 0.22, -0.09],
    [6, -0.016, 0.158, 0.355, 0.39, 0.248, 0.2, 0.26],
    [3, -0.292, 0.063, 0.261, 0.304, 0.219, 0.1, -0.112],
  ],
  goldLode: [
    [1, 0.078, -0.036, 0.466, 0.415, 0.497, 0.286, 0.135],
    [4, -0.211, -0.111, 0.379, 0.356, 0.331, -0.51, 0.32],
    [5, -0.16, 0.135, 0.448, 0.377, 0.32, -0.481, 0.11],
    [2, 0.269, 0.093, 0.351, 0.257, 0.205, 0.71, 0.1],
  ],
};

function fragments(parent, source, seed, metal, near) {
  for (let i = 0; i < (near ? 33 : 5); i++) {
    const a = 0.62 * seed + i * 2.399;
    const chip = source[i % source.length].clone();
    chip.material = new T.MeshStandardMaterial({
      color: metal ? [0x71604d, 0xab9264, 0x827765][i % 3] : [0x747975, 0xa1a395, 0x999d9e][i % 3],
    });
    const r = (0.075 + 0.053 * Math.sin(a * 4.3) ** 2) * (i < 5 ? 1 : 0.38 + 0.3 * Math.sin(i) ** 2);
    const radius = 0.33 + 0.04 * Math.sin(4.97 * i);
    fit(
      parent,
      chip,
      radius * Math.cos(a),
      radius * 0.957 * Math.sin(a),
      r,
      r * 0.81,
      r * (0.42 + 0.25 * Math.cos(i) ** 2),
      0,
      a,
    );
  }
}

function outcrop(sources, chips, quartz, layout, seed, ore) {
  const scales = [];
  for (const near of [false, true]) {
    const root = group(),
      vein = [];
    for (const [rank, [n, x, z, w, d, h, angle, lean = 0]] of layout.entries()) {
      const { rock, samples } = weathered(sources[n], seed + rank * 3.714, lean, ore, near, rank);
      fit(root, rock, x, z, w, d, h, 0, angle);
      if (near && ore && samples.length) {
        rock.updateWorldMatrix(true, false);
        for (let i = 0; i < 11; i++) {
          const index = Math.floor(samples.length * ((0.332 + i * 0.618) % 1));
          vein.push(rock.localToWorld(samples[index].clone()));
        }
      }
    }
    fragments(root, chips, seed, ore, near);
    if (near && ore) {
      for (const [i, p] of vein.entries()) {
        if (p.y < 0.11) continue;
        const flake = quartz[i % quartz.length].clone();
        flake.material = new T.MeshStandardMaterial({ color: [0xffcd26, 0xf7951b, 0xffdc5b][i % 3] });
        // Short crystal facets lie at varying angles to the fractured seam.
        flake.rotation.set(0.72 * Math.sin(i * 3.67), 0, 1.03 * Math.cos(i * 2.54));
        const w = 0.032 + 0.043 * Math.sin(seed + i * 3.75) ** 2;
        fit(root, flake, p.x, p.z, w, 0.54 * w, 0.34 * w, p.y - 0.184 * w, i * 2.42);
      }
    }
    scales.push(root);
  }
  closeModels.set(scales[0], { model: scales[1] });
  return scales[0];
}

function crystals(id, type) {
  const parts = [];
  recipe(id).traverse((m) => {
    if (m.geometry?.type === type) parts.push(new T.Mesh(m.geometry));
  });
  if (!parts.length) throw Error('Missing ' + type + ' in ' + id);
  return parts;
}

// Several rounded host stones only have their outer faces in the
// original group. Close each separately before turning them apart.
function shell(mesh) {
  const p = mesh.geometry.attributes.position;
  const vertices = new Map();
  for (let i = 0; i < p.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(p, i);
    vertices.set(v.toArray().join(','), v);
  }
  const hull = new ConvexGeometry([...vertices.values()]);
  hull.computeBoundingBox();
  return new T.Mesh(hull);
}

export async function outcrops() {
  const field = await freeModel('boulder-field-cluster-08e364');
  const blocks = loosePieces(field.getObjectByName('boulders')).filter((m) => m.geometry.boundingBox.max.y > 0.34);
  const gold = await freeModel('gold-ore-deposit-9965a4');
  const nuggets = loosePieces(gold.getObjectByName('mesh_0')).slice(0, 4).map(shell);
  if (blocks.length !== 7 || nuggets.length < 4) throw Error('Missing exposed boulders');
  const chips = crystals('slate-quarry-crane', 'IcosahedronGeometry');
  const quartz = crystals('quartz-crystal-outcrop', 'ConeGeometry');
  const catalog = {};
  for (const [i, [id, layout]] of Object.entries({ ...quarries, ...lodes }).entries()) {
    catalog[id] = outcrop(id === 'gold' ? nuggets : blocks, chips, quartz, layout, 1.54 + i * 1.76, id in lodes);
  }
  return catalog;
}
