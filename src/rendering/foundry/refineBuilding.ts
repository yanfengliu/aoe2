import { BufferAttribute, type BufferGeometry } from 'three';
import { pruneSlivers } from './SiteMesh';

// Large walls in the original model can be only two triangles. Sampling
// the damage field solely at their corners leaves an unbroken sheet
// spanning a missing room. Bisect long edges in plan view. Use the same
// midpoint at a shared edge and interpolate the original material data.
export function refineBuilding(g: BufferGeometry, span: number): void {
  const { position, color, ambient, heraldry, finish } = g.attributes;
  const count = position.count,
    path = g.index!.array;
  const maxLength = (span * 0.153) ** 2;
  // Keep the original attributes in place while finding the new edges.
  // A second full site mesh would copy, weld and repack every corner of
  // the standing building just to insert a few hundred midpoints.
  let p = new Float64Array((count + 1024) * 3);
  p.set(position.array);
  const faces: number[] = [],
    ends: number[] = [];
  const midpoint = new Map<number, number>();
  function length(a: number, b: number) {
    const x = p[3 * a] - p[3 * b],
      z = p[3 * a + 2] - p[3 * b + 2];
    return x * x + z * z;
  }
  function split(a: number, b: number) {
    const edge = Math.min(a, b) * 65536 + Math.max(a, b);
    const known = midpoint.get(edge);
    if (known !== undefined) return known;
    const v = count + ends.length / 2;
    if (v >= 65535) throw new Error('Too many fracture points');
    midpoint.set(edge, v);
    ends.push(a, b);
    if (3 * v === p.length) {
      const grown = new Float64Array(p.length * 2);
      grown.set(p);
      p = grown;
    }
    for (let j = 0; j < 3; j++) p[3 * v + j] = (p[3 * a + j] + p[3 * b + j]) * 0.5;
    return v;
  }
  function triangle(a: number, b: number, c: number): void {
    const ab = length(a, b),
      bc = length(b, c),
      ca = length(c, a);
    if (Math.max(ab, bc, ca) <= maxLength || Math.max(p[3 * a + 1], p[3 * b + 1], p[3 * c + 1]) < span * 0.035) {
      faces.push(a, b, c);
      return;
    }
    if (bc > ab && bc >= ca) {
      const x = a;
      a = b;
      b = c;
      c = x;
    } else if (ca > ab) {
      const x = c;
      c = b;
      b = a;
      a = x;
    }
    const v = split(a, b);
    triangle(a, v, c);
    triangle(v, b, c);
  }
  for (let i = 0; i < path.length; i += 3) triangle(path[i], path[i + 1], path[i + 2]);
  if (!ends.length) return;
  const n = count + ends.length / 2;
  const rgb = new Float64Array(3 * n),
    ao = new Uint8Array(n),
    dye = new Uint8Array(n),
    surface = new Uint8Array(n);
  rgb.set(color.array);
  ao.set(ambient.array);
  dye.set(heraldry.array);
  surface.set(finish.array);
  for (let v = count, i = 0; v < n; v++, i += 2) {
    const a = ends[i],
      b = ends[i + 1];
    surface[v] = surface[a];
    ao[v] = Math.round((ao[a] + ao[b]) * 0.5);
    dye[v] = Math.round((dye[a] + dye[b]) * 0.5);
    for (let j = 0; j < 3; j++) rgb[3 * v + j] = (rgb[3 * a + j] + rgb[3 * b + j]) * 0.5;
  }
  const vertices = new Float32Array(p.subarray(0, 3 * n));
  pruneSlivers(faces, vertices);
  g.setIndex(new BufferAttribute(new Uint16Array(faces), 1));
  g.setAttribute('position', new BufferAttribute(vertices, 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(rgb), 3));
  g.setAttribute('ambient', new BufferAttribute(ao, 1, true));
  g.setAttribute('heraldry', new BufferAttribute(dye, 1, true));
  g.setAttribute('finish', new BufferAttribute(surface, 1));
}
