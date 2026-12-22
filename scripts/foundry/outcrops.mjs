import * as T from 'three';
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

function fragments(parent, source, seed, near) {
  for (let i = 0; i < (near ? 33 : 5); i++) {
    const a = 0.62 * seed + i * 2.399;
    const chip = source[i % source.length].clone();
    chip.material = new T.MeshStandardMaterial({
      color: [0x747975, 0xa1a395, 0x999d9e][i % 3],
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

function outcrop(sources, chips, layout, seed) {
  const scales = [];
  for (const near of [false, true]) {
    const root = group();
    for (const [rank, [n, x, z, w, d, h, angle, lean = 0]] of layout.entries()) {
      const rock = weathered(sources[n], seed + rank * 3.714, lean, near, rank);
      fit(root, rock, x, z, w, d, h, 0, angle);
    }
    fragments(root, chips, seed, near);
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

export async function outcrops() {
  const field = await freeModel('boulder-field-cluster-08e364');
  const blocks = loosePieces(field.getObjectByName('boulders')).filter((m) => m.geometry.boundingBox.max.y > 0.34);
  if (blocks.length !== 7) throw Error('Missing exposed boulders');
  const chips = crystals('slate-quarry-crane', 'IcosahedronGeometry');
  const catalog = {};
  for (const [i, [id, layout]] of Object.entries(quarries).entries()) {
    catalog[id] = outcrop(blocks, chips, layout, 1.54 + i * 1.76);
  }
  return catalog;
}
