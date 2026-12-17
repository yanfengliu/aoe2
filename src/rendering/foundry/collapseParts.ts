import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';

export interface StructuralPiece {
  geometry: BufferGeometry;
  center: Vector3;
  size: Vector3;
  /** Footing, walls or upper structure. */
  tier: 0 | 1 | 2;
  sector: number;
}

interface Region {
  vertices: number[];
  indices: number[];
}

// Keep the original local coordinates for the material shader. Only copy
// addressed points. Damage can leave whole roofs in the unused vertex pool.
function compact(source: BufferGeometry, { vertices, indices }: Region): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  for (const [key, attr] of Object.entries(source.attributes)) {
    const n = attr.itemSize;
    const data = attr.array.slice(0, vertices.length * n);
    for (let i = 0; i < vertices.length; i++) {
      const start = vertices[i] * n;
      for (let j = 0; j < n; j++) data[i * n + j] = attr.array[start + j];
    }
    geometry.setAttribute(key, new BufferAttribute(data, n, attr.normalized));
  }
  geometry.computeBoundingBox();
  return geometry;
}

// A carved board or pair of masonry faces can cross several cells of
// the split. Join triangles by their actual indices before choosing a
// section. Points that merely touch in space need not be welded together.
export function collapseParts(source: BufferGeometry): StructuralPiece[] {
  const path = source.index!.array;
  const points = source.getAttribute('position');
  const parent = new Int32Array(points.count).fill(-1);
  function root(v: number): number {
    if (parent[v] === -1) parent[v] = v;
    while (v !== parent[v]) {
      parent[v] = parent[parent[v]];
      v = parent[v];
    }
    return v;
  }
  for (let i = 0; i < path.length; i += 3) {
    const a = root(path[i]);
    parent[root(path[i + 1])] = a;
    parent[root(path[i + 2])] = a;
  }

  const bounds = new Box3();
  const islands = new Map<number, Box3>();
  const point = new Vector3();
  for (let v = 0; v < points.count; v++) {
    if (parent[v] < 0) continue;
    const id = root(v);
    let box = islands.get(id);
    if (!box) islands.set(id, (box = new Box3()));
    point.fromBufferAttribute(points, v);
    box.expandByPoint(point);
    bounds.expandByPoint(point);
  }

  const slot = new Uint8Array(points.count);
  const { x: width, y: height, z: depth } = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  for (const [id, box] of islands) {
    if (box.max.y <= bounds.min.y + Math.min(0.24, height * 0.16)) continue;
    box.getCenter(point).sub(center);
    const alongX = Math.abs(point.x * depth) >= Math.abs(point.z * width);
    const sector = alongX ? (point.x < 0 ? 0 : 1) : (point.z < 0 ? 2 : 3);
    slot[id] = (point.y < height * 0.04 ? 1 : 5) + sector;
  }

  // At most nine submitted meshes regardless of the number of boards.
  const regions: Region[] = [];
  const local = new Int32Array(points.count).fill(-1);
  for (const v of path) {
    const group = slot[root(v)];
    const region: Region = regions[group] ??= { vertices: [], indices: [] };
    if (local[v] === -1) local[v] = region.vertices.push(v) - 1;
    region.indices.push(local[v]);
  }
  const pieces: StructuralPiece[] = [];
  regions.forEach((region, group) => {
    const geometry = compact(source, region);
    const box = geometry.boundingBox!;
    pieces.push({
      geometry, center: box.getCenter(new Vector3()), size: box.getSize(new Vector3()),
      tier: group === 0 ? 0 : group < 5 ? 1 : 2,
      sector: group === 0 ? 0 : (group - 1) % 4,
    });
  });
  return pieces;
}
