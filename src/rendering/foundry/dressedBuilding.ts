import { Color, Vector3, type BufferGeometry } from 'three';
import { artwork, type ArtworkId } from './artwork';
import { buildingFamily, buildingModels } from './modelSelection';
import { Finish } from './surfaceTypes';

const buildings = new Set<ArtworkId>([
  ...Object.values(buildingModels),
  'stonePlain',
  'stoneBend',
  'stonePier',
  'gateDiagonal',
  'timberBend',
  'timberPier',
  'timberGateDiagonal',
]);
buildings.delete('farm');

export function builtSurface(key: ArtworkId): boolean {
  return buildings.has(buildingFamily(key));
}

// The little reveals, straps and window tracery have a few long, very
// thin triangles. Keep the whole joint in its original position if moving
// it would fold a face or turn a sliver into a thick wedge. Recheck the
// neighbours of any restored joint. Each pass locks at least one new joint.
function protectEdges(geometry: BufferGeometry, welded: Uint16Array, result: Float32Array) {
  const p = geometry.getAttribute('position').array,
    path = geometry.index!.array;
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    old = new Vector3(),
    moved = new Vector3();
  const normal = (points: ArrayLike<number>, x: number, y: number, z: number, n: Vector3) => {
    a.fromArray(points, 3 * x);
    b.fromArray(points, 3 * y);
    c.fromArray(points, 3 * z);
    return n.crossVectors(b.sub(a), c.sub(a));
  };
  const restore = (n: number) => {
    result[n * 3] = p[n * 3];
    result[n * 3 + 1] = p[n * 3 + 1];
    result[n * 3 + 2] = p[n * 3 + 2];
  };
  let changed;
  do {
    changed = false;
    for (let i = 0; i < path.length; i += 3) {
      const x = welded[path[i]],
        y = welded[path[i + 1]],
        z = welded[path[i + 2]];
      normal(p, x, y, z, old);
      const size = old.lengthSq();
      if (!size) continue;
      normal(result, x, y, z, moved);
      const along = old.dot(moved);
      const area = moved.lengthSq();
      if (along > 0.34 * size && along * along > 0.42 * size * area && area < 5 * size) continue;
      restore(x);
      restore(y);
      restore(z);
      changed = true;
    }
  } while (changed);
}

// The packer keeps all the original joints between slates, returns and
// rafters. Shape each joint once, including its copies on separate faces.
// Quantised coordinates fit in 48 bits even on the largest landmark.
function dress(key: ArtworkId, geometry: BufferGeometry): Float32Array {
  const [width, height, depth] = artwork[key].size;
  const source = geometry.getAttribute('position');
  const material = geometry.getAttribute('finish');
  const dye = geometry.getAttribute('heraldry');
  const result = new Float32Array(source.array);
  const corners = new Map<number, number>();
  const welded = new Uint16Array(source.count);
  const strength = new Float32Array(source.count);
  for (let i = 0; i < source.count; i++) {
    const code =
      Math.round((source.getX(i) / width + 0.5) * 65535) +
      65536 *
        (Math.round((source.getZ(i) / depth + 0.5) * 65535) + 65536 * Math.round((source.getY(i) / height) * 65535));
    const first = corners.get(code) ?? i;
    welded[i] = first;
    if (first === i) corners.set(code, i);
    const m = material.getX(i);
    // The loose ends of split slate and reed move most. Keep sockets,
    // gold finials, glazing and all of the player's cloth in place.
    const amount =
      m === Finish.roof || m === Finish.bark ? 1 : m === Finish.stone ? 0.59 : m === Finish.wood ? 0.46 : 0;
    if (dye.getX(i) || !amount) strength[first] = -1;
    else if (strength[first] >= 0) strength[first] = Math.max(strength[first], amount);
  }
  // A horizontal stone surface can be a stair, a coping or the backing
  // beneath a thin tiled floor. Do not let one pass through the next.
  const path = geometry.index!.array;
  const pigment = geometry.getAttribute('color');
  const fold = new Float32Array(new Color(0x2f2d2b).toArray());
  const hip = new Float32Array(new Color(0x656361).toArray());
  const matches = (v: number, rgb: Float32Array) =>
    pigment.getX(v) === rgb[0] && pigment.getY(v) === rgb[1] && pigment.getZ(v) === rgb[2];
  for (let t = 0; t < path.length; t += 3) {
    const a = path[t],
      b = path[t + 1],
      c = path[t + 2];
    // The hip strips and unlined spires in scripts/foundry/spire.mjs
    // rely on millimetres of overlap. Each slate quad immediately precedes
    // its dark return, including where two half-tiles meet below a whole one.
    const folded = matches(a, fold);
    if (folded || matches(a, hip)) {
      const start = folded ? Math.max(0, t - 6) : t;
      for (let j = start; j < t + 3; j++) strength[welded[path[j]]] = -1;
    }
    if (material.getX(a) === Finish.stone && source.getY(a) === source.getY(b) && source.getY(a) === source.getY(c)) {
      strength[welded[a]] = strength[welded[b]] = strength[welded[c]] = -1;
    }
  }
  for (const i of corners.values()) {
    const amp = strength[i];
    if (amp <= 0) continue;
    const x = source.getX(i),
      y = source.getY(i),
      z = source.getZ(i);
    // Anchor the lowest course and the exterior dimensions. Long beams
    // settle gradually. Successive tile lips turn up at different angles.
    const k = amp * Math.min(1, y * 8);
    if (k === 0) continue;
    // Lift the whole joint vertically. Keeping X/Z exact preserves the
    // overlap of adjacent courses on the narrowest conical roofs.
    const roll = 0.009 * Math.sin(3.72 * x + 4.16 * z - 0.62 * y);
    const rise =
      0.0068 * Math.sin(13.2 * x - 15.85 * z + 1.24 * y) + 0.0043 * Math.sin(25.56 * z + 22.37 * x + 0.54 * y);
    result[3 * i + 1] += (roll + rise) * k * Math.min(1, Math.max(0, (height - y) * 10));
  }
  protectEdges(geometry, welded, result);
  for (let i = 0; i < welded.length; i++) {
    const first = welded[i];
    if (first === i) continue;
    result[3 * i] = result[3 * first];
    result[3 * i + 1] = result[3 * first + 1];
    result[3 * i + 2] = result[3 * first + 2];
  }
  return result;
}

// One immutable set of positions across preview, daylight, memory, water
// and picking. Cache only the full, static meshes. Never vary by frame.
const dressed = new Map<ArtworkId, Float32Array>();
export function dressBuilding(key: ArtworkId, geometry: BufferGeometry): void {
  let points = dressed.get(key);
  if (!points) {
    points = dress(key, geometry);
    dressed.set(key, points);
  }
  geometry.getAttribute('position').array.set(points);
  if (key === 'stoneBend') {
    // End-on, both shields are behind the corner post. Colour the
    // binding under its cap so the diagonal still identifies its owner.
    const dye = geometry.getAttribute('heraldry');
    const faces = geometry.index!.array;
    // Pick the sides of the narrow binding as a piece. A test on
    // individual corners also stained the stone courses on either side.
    const edge = (v: number) => Math.min(Math.abs(points[3 * v]), Math.abs(points[3 * v + 2]));
    const height = (v: number) => points[3 * v + 1];
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i], b = faces[i + 1], c = faces[i + 2];
      if (Math.min(edge(a), edge(b), edge(c)) < 0.26) continue;
      const low = Math.min(height(a), height(b), height(c));
      const high = Math.max(height(a), height(b), height(c));
      if (low > 0.83 && low < 0.86 && high > 0.86 && high < 0.89) {
        dye.setX(a, 0.74);
        dye.setX(b, 0.74);
        dye.setX(c, 0.74);
      }
    }
  }
}
