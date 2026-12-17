import { BufferAttribute, Color, Vector3, type BufferGeometry } from 'three';
import { Finish } from './surfaceTypes';

export type Point = [number, number, number];

// Build one indexed mesh for both rendering and picking. Copy a surviving
// corner once, including baked shadow and player colour. Omitted sections
// must also disappear from the vertex range used by the health meter.
export class SiteMesh {
  readonly xyz: number[] = [];
  readonly pigment: number[] = [];
  readonly surface: number[] = [];
  readonly stain: number[] = [];
  readonly shade: number[] = [];
  readonly faces: number[] = [];
  private readonly lookup: Int32Array;
  private readonly tint = new Color();

  constructor(readonly source: BufferGeometry) {
    this.lookup = new Int32Array(source.attributes.position.count).fill(-1);
  }

  copy(v: number): number {
    const index = this.lookup[v];
    if (index >= 0) return index;
    const { position } = this.source.attributes;
    const id = this.edge(v, position.getX(v), position.getY(v), position.getZ(v));
    this.lookup[v] = id;
    return id;
  }

  edge(v: number, x: number, y: number, z: number): number {
    const { color, heraldry, ambient, finish } = this.source.attributes;
    const id = this.surface.length;
    this.xyz.push(x, y, z);
    this.pigment.push(color.getX(v), color.getY(v), color.getZ(v));
    this.surface.push(finish.getX(v));
    this.stain.push(heraldry.array[v]);
    this.shade.push(ambient.array[v]);
    return id;
  }

  corner(x: number, y: number, z: number, colour: number, finish: number, dye = 0, ambient = 255): number {
    this.tint.setHex(colour);
    const index = this.surface.length;
    this.xyz.push(x, y, z);
    this.pigment.push(this.tint.r, this.tint.g, this.tint.b);
    this.stain.push(dye);
    this.shade.push(ambient);
    this.surface.push(finish);
    return index;
  }

  quad(a: number, b: number, c: number, d: number) {
    this.faces.push(a, b, c, a, c, d);
  }

  // Rectangular stock in the model frame. Keep the sawn end grain and
  // lashings solid when a post, plank or brace is viewed from above.
  beam(start: Point, end: Point, w: number, h: number, colour: number, finish: number = Finish.wood, dye = 0) {
    const line = new Vector3(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
    if (line.lengthSq() < 1e-10) return;
    line.normalize();
    const right = new Vector3(line.z, 0, -line.x);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    const up = new Vector3().crossVectors(line, right).multiplyScalar(h / 2);
    right.multiplyScalar(w / 2);
    const first = this.surface.length;
    for (const [x, y, z] of [start, end]) {
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        this.corner(
          x + a * right.x + b * up.x,
          Math.max(0, y + b * up.y),
          z + a * right.z + b * up.z,
          colour,
          finish,
          dye,
          b < 0 ? 208 : 250,
        );
      }
    }
    for (let j = 0; j < 4; j++) {
      const i = first + j,
        k = first + ((j + 1) % 4);
      this.quad(i, k, k + 4, i + 4);
    }
    this.quad(first + 3, first + 2, first + 1, first);
    this.quad(first + 4, first + 5, first + 6, first + 7);
  }

  write(): void {
    if (!this.faces.length || this.surface.length > 65535) throw new Error('Building exceeds the site mesh budget');
    const vertices = Float32Array.from(this.xyz);
    pruneSlivers(this.faces, vertices);
    const g = this.source;
    g.setIndex(new BufferAttribute(Uint16Array.from(this.faces), 1));
    g.setAttribute('position', new BufferAttribute(vertices, 3));
    g.setAttribute('color', new BufferAttribute(Float32Array.from(this.pigment), 3));
    g.setAttribute('ambient', new BufferAttribute(Uint8Array.from(this.shade), 1, true));
    g.setAttribute('heraldry', new BufferAttribute(Uint8Array.from(this.stain), 1, true));
    g.setAttribute('finish', new BufferAttribute(Uint8Array.from(this.surface), 1));
  }
}

export function pruneSlivers(faces: number[], vertices: Float32Array) {
  // Two intersections that differ in double precision can become
  // identical once packed for the GPU. Reject those slivers using
  // the same coordinates the light and hit tests will see.
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let stop = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const u = faces[i],
      v = faces[i + 1],
      w = faces[i + 2];
    a.fromArray(vertices, 3 * u);
    b.fromArray(vertices, 3 * v);
    c.fromArray(vertices, 3 * w);
    if (b.sub(a).cross(c.sub(a)).lengthSq() === 0) continue;
    faces[stop++] = u;
    faces[stop++] = v;
    faces[stop++] = w;
  }
  faces.length = stop;
}
