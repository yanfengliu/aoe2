import { closedHelm, helmet } from './helms.mjs';
import { clothing } from './clothing.mjs';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bespoke, complexion, portrait } from './portrait.mjs';
import { footwear } from './footwear.mjs';
import { hands } from './hands.mjs';
import { reduceDetails } from './actorDetail.mjs';

// Keep the original body and equipment at the front of both index buffers.
// Materials for close modeling are tagged by section. Hair and gloves can
// share colors with a tunic without inheriting its weave.
export function dress(id, body, bones) {
  const pigment = complexion(id);
  const pair = hands(id, bones, pigment);
  const boots = footwear(id, bones, pigment);
  const coat = clothing(id, bones);
  const cast = coat ? [body, coat.mesh, pair.mesh, boots.mesh] : [body, pair.mesh, boots.mesh];
  const start = body.index.count + (coat?.mesh.index.count ?? 0);
  const finishes = {};
  function mark(type, from, to) {
    if (type && to > from) (finishes[type] ??= []).push(from, to);
  }
  for (const [type, from, to] of body.userData.ranges ?? []) mark(type, from, to);
  if (coat) {
    mark('cloth', body.index.count, body.index.count + coat.cloth);
    mark('leather', body.index.count + coat.cloth, body.index.count + coat.leather);
    mark('metal', body.index.count + coat.leather, start);
  }
  for (const [type, from, to] of pair.ranges) mark(type, start + from, start + to);
  const heel = start + pair.mesh.index.count;
  for (const [type, from, to] of boots.ranges) mark(type, heel + from, heel + to);
  let fieldHead;
  if (bespoke(id)) {
    const { face, skin, hair, landmarks } = portrait(id, bones);
    const offset = heel + boots.mesh.index.count;
    const keep = Math.min(1, (11850 * 3 - offset) / face.index.count);
    const spans = [
      [0, skin, 'skin'],
      [skin, hair, 'fur'],
      [hair, face.index.count],
    ];
    const ix = [];
    for (const [a, b, finish] of spans) {
      if (a === b) continue;
      const raw = face.index.array.subarray(a, b);
      const first = ix.length;
      if (keep === 1) ix.push(...raw);
      else {
        const protect = finish === 'skin' ? (_, i) => landmarks.has(i) : undefined;
        ix.push(...reduceDetails(face, raw, Math.floor((raw.length * keep) / 3) * 3, 0.009, protect));
      }
      if (finish === 'skin') {
        const base = cast.reduce((n, mesh) => n + mesh.attributes.position.count, 0);
        fieldHead = { first: offset, end: offset + ix.length, base, landmarks };
      }
      mark(finish, offset + first, offset + ix.length);
    }
    face.setIndex(ix);
    cast.push(face);
  } else if (closedHelm(id)) {
    const { mesh, ranges } = helmet(id, bones);
    const offset = heel + boots.mesh.index.count;
    for (const [type, from, to] of ranges) mark(type, offset + from, offset + to);
    cast.push(mesh);
  }
  const geometry = mergeGeometries(cast);
  geometry.userData.detailStart = start;
  if (fieldHead) geometry.userData.fieldHead = fieldHead;
  geometry.userData.finishes = finishes;
  geometry.computeBoundingBox();
  return geometry;
}
