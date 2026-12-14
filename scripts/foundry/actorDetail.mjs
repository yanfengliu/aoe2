import { footSupport } from './footSupport.mjs';
import { Color } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { team, trim, slate } from './joinery.mjs';

await MeshoptSimplifier.ready;

// Keep the clothing and every carried item intact. Distant faces and
// extremities reuse the same bind vertices and animation as their close
// counterparts. Wildlife uses a reduced mesh of the complete animal.
export function fieldTriangles(geometry, rig) {
  const start = geometry.userData.detailStart ?? 0;
  const use = geometry.index.array.subarray(start);
  const budget = (length) => Math.floor((length * (start ? 0.206 : 0.32)) / 3) * 3;
  // Both meshes must use the same support under the heel and toes.
  // Otherwise the entire character moves a little when the camera zooms.
  const support = start ? footSupport(geometry, rig) : undefined;
  const seat = geometry.userData.saddle ?? geometry.userData.harness;
  if (seat) return { start, faces: reduceMount(geometry, seat, use, budget(use.length)) };
  const keep = support && ((_, i) => support.has(i));
  const head = geometry.userData.fieldHead;
  if (head) {
    // Apply the error tolerance in the space of a head. At body scale
    // entire eyes, brows and lips fit inside the allowed deviation.
    const { first, end, base, landmarks } = head;
    const skin = geometry.index.array.subarray(first, end);
    const face = reduceDetails(geometry, skin, 810 * 3, 0.014, (_, i) => landmarks.has(i - base), true);
    const body = new Uint32Array(use.length - skin.length);
    body.set(use.subarray(0, first - start));
    body.set(use.subarray(end - start), first - start);
    const reduced = reduceDetails(geometry, body, budget(body.length), 0.018, keep);
    const faces = new Uint32Array(reduced.length + face.length);
    faces.set(reduced);
    faces.set(face, reduced.length);
    return { start, support, faces };
  }
  return { start, support, faces: reduceDetails(geometry, use, budget(use.length), start ? 0.018 : 0.01, keep) };
}

// Each rein joins a moving head to a moving hand. Pruning can cut
// these long narrow tubes in half even with both ends locked. Keep
// their strips intact, charging the cost to the same triangle budget.
function reduceMount(geometry, seat, indices, budget) {
  const skin = geometry.attributes.joints;
  const joint = seat.reins[0];
  const leather = (i) => skin.getX(i) === joint || skin.getY(i) === joint;
  const straps = [];
  const body = [];
  // The draught horse has a flexible girth and traces instead of irons.
  const { start = 0, end = 0 } = seat;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const buffer = (i >= start && i < end) || leather(a) || leather(b) || leather(c) ? straps : body;
    buffer.push(a, b, c);
  }
  const irons = new Set(seat.left ? [seat.left[0], seat.right[0]] : []);
  const reduced = reduceDetails(geometry, body, budget - straps.length, 0.01, (_, i) => irons.has(skin.getX(i)));
  const faces = new Uint32Array(reduced.length + straps.length);
  faces.set(reduced);
  faces.set(straps, reduced.length);
  return faces;
}

export function reduceDetails(geometry, indices, target, error, preserve, portrait = false) {
  const { position, color, joints } = geometry.attributes;
  const features = new Float32Array(position.count * 7);
  const tint = new Color();
  const locked = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const hex = tint.fromBufferAttribute(color, i).getHex();
    const dye = hex === team ? 1 : hex === trim ? 0.65 : hex === slate ? 0.3 : 0;
    if (hex === 0x150e0b || preserve?.(position, i)) locked[i] = 1;
    features.set(
      [tint.r, tint.g, tint.b, dye, joints?.getX(i) ?? 0, joints?.getY(i) ?? 0, joints?.getZ(i) ?? 0],
      i * 7,
    );
  }
  // Preserve both sides of the seam. Locking the dyed points alone
  // lets the color interpolate across the plain crown of a straw hat.
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    if (features[a * 7 + 3] !== features[b * 7 + 3] || features[a * 7 + 3] !== features[c * 7 + 3]) {
      locked[a] = locked[b] = locked[c] = 1;
    }
  }
  // Tiny independent surfaces are significant in a portrait. Protect
  // color boundaries more strongly and never prune whole components.
  const [faces] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(indices),
    position.array,
    3,
    features,
    7,
    portrait ? [0.042, 0.037, 0.034, 0.14, 0.005, 0.005, 0.053] : [0.019, 0.018, 0.016, 0.14, 0.005, 0.005, 0.053],
    locked,
    target,
    error,
    portrait ? ['Sparse', 'Permissive'] : ['Sparse', 'Permissive', 'Prune'],
  );
  return faces;
}

// The trug's interwoven rods are sculpted at full size. Keep the rim
// and fruit visible in the few pixels available to a carried object.
export function basketDetail(geometry) {
  const high = reduceDetails(geometry, geometry.index.array, 5450 * 3, 0.009, (p, i) => p.getY(i) > 0.443);
  geometry.setIndex(Array.from(high));
  return { start: 0, faces: reduceDetails(geometry, high, 1180 * 3, 0.019) };
}
