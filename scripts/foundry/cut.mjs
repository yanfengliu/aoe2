import { reduceDetails } from './actorDetail.mjs';
import { Vector3 } from 'three';
import { Anatomy } from './anatomy.mjs';
function measurements(id, bones) {
  const tips = new Map(bones.map((b) => [b.name, b.getWorldPosition(new Vector3()).multiplyScalar(1000)]));
  const pose = (joint) => tips.get(joint);
  const lean = id === 'veteran',
    broad = id === 'templar',
    horse = id === 'knight';
  const scale = lean ? 0.857 : broad ? 1.134 : 1;
  const shoulder = pose('LeftArm').y;
  const waist = pose('Hips').y + 36;
  const depth = (y) => {
    const low = pose('Hips'),
      high = pose('Neck');
    return low.z + (high.z - low.z) * Math.max(0, (y - waist) / (high.y - waist)) ** 2;
  };
  const spine = (y) => {
    const keys = ['Hips', 'Spine', 'Spine1', 'Spine2'];
    for (let i = 1; i < keys.length; i++) {
      const a = pose(keys[i - 1]).y,
        b = pose(keys[i]).y;
      if (y <= a) return keys[i - 1];
      if (y < b) return [keys[i - 1], keys[i], (y - a) / (b - a)];
    }
    return 'Spine2';
  };
  return { pose, id, scale, lean, broad, horse, shoulder, waist, depth, spine };
}

// Reuse the source skeleton and clips, including riding, with a fitted body.
// Create all clothing in the same millimetre frame as the boots and hands.
export function tailored(id, bones, shape, limit = Infinity) {
  const g = new Anatomy(bones);
  const cut = measurements(id, bones);
  const ranges = [];
  let first = 0;
  const finish = (type) => {
    if (g.indexCount > first) ranges.push([type, first, g.indexCount]);
    first = g.indexCount;
  };
  shape(g, cut, finish);
  const body = g.geometry().scale(0.001, 0.001, 0.001);
  // Leave room for the face and hands. Reduce one material at a
  // time so neither the stitched edges nor the finish spans bleed.
  if (body.index.count > 3 * limit) {
    const ratio = (3 * limit) / body.index.count;
    const ix = [];
    for (const span of ranges) {
      const [, start, end] = span;
      const raw = body.index.array.subarray(start, end);
      const target = Math.floor((raw.length * ratio) / 3) * 3;
      const result = raw.length < 96 ? raw : reduceDetails(body, raw, target, 0.012);
      span[1] = ix.length;
      ix.push(...(result.length ? result : raw));
      span[2] = ix.length;
    }
    body.setIndex(ix);
  }
  body.userData.ranges = ranges;
  return body;
}
