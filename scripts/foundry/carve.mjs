import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { packGeometry } from './packing.mjs';
import { silhouette } from './silhouette.mjs';

// Author low-poly props as coloured faces in metres. A shared frame holds
// the pivot still when a later version of the same object loses pieces.
export function carve(draw, { hull = false, frame, paint = tint => [tint, 0] } = {}) {
  const positions = [], colors = [], materials = [], ranges = {};
  function face(material, tint, ...corners) {
    const run = (ranges[material] ??= []);
    const start = materials.length;
    const pigment = new Color(tint);
    for (let i = 2; i < corners.length; i++) {
      for (const point of [corners[0], corners[i - 1], corners[i]]) {
        positions.push(...point);
        colors.push(pigment.r, pigment.g, pigment.b);
        materials.push(material);
      }
    }
    if (run.at(-1) === start) run[run.length - 1] = materials.length;
    else run.push(start, materials.length);
  }
  function band(material, palette, low, high) {
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length;
      face(material, palette[i % palette.length], low[i], high[i], high[j], low[j]);
    }
  }
  function cap(material, palette, edge, center) {
    for (let i = 0; i < edge.length; i++) {
      face(material, palette[i % palette.length], center, edge[(i + 1) % edge.length], edge[i]);
    }
  }
  draw({ face, band, cap });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(materials.map((_, i) => i));
  // The packer welds corners of the same pigment and surface and bakes
  // skylight into the gaps between sticks, fruit and pieces of ore.
  geometry.userData.surfaces = { materials, ranges };
  try {
    const model = packGeometry(geometry, paint, undefined, frame);
    if (hull) model.hull = silhouette(geometry, false, false, frame);
    return model;
  } finally {
    geometry.dispose();
  }
}
