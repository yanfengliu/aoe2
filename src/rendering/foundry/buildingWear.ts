import { BufferAttribute, Vector3, type BufferGeometry } from 'three';
import { hash01 } from '../../game/content/visualHash';
import { Finish } from './surfaceTypes';

// A byte each for the two coordinates within a tile, its shade and
// whether the surface is bare, exposed, or an individual cut face.
// Give the other scenery a zero-filled attribute in this same batch.
export function markWeather(geometry: BufferGeometry, building: boolean): void {
  const points = geometry.getAttribute('position');
  const attr = new BufferAttribute(new Uint8Array(points.count * 4), 4);
  geometry.setAttribute('weather', attr);
  if (!building) return;
  const dye = geometry.getAttribute('heraldry');
  const material = geometry.getAttribute('finish');
  const path = geometry.index!.array;
  const uses = new Uint16Array(points.count);
  for (const index of path) uses[index]++;
  for (let i = 0; i < points.count; i++) {
    const m = material.getX(i);
    if (!dye.getX(i) && (m === Finish.roof || m === Finish.stone || m === Finish.wood || m === Finish.bark))
      attr.setW(i, 1);
  }

  // The two triangles of an isolated quad share a diagonal. Reconstruct
  // its boundary from the two opposite corners, regardless of winding.
  // Work before view-specific trimming, and never overwrite a neighbour's
  // grain coordinates where a ridge, beam or rounded wall shares points.
  const v = new Vector3(),
    pa = new Vector3(),
    pb = new Vector3(),
    pc = new Vector3();
  for (let i = 0; i + 5 < path.length; i += 3) {
    const start = path[i];
    if (!attr.getW(start) || uses[start] > 2) continue;
    const j = path[i + 3],
      k = path[i + 4],
      l = path[i + 5];
    let single = -1;
    for (let offset = 0; offset < 3; offset++) {
      const x = path[i + offset];
      if (x !== j && x !== k && x !== l) {
        if (single !== -1) {
          single = -1;
          break;
        }
        single = offset;
      }
    }
    if (single === -1) continue;
    const a = path[i + ((single + 2) % 3)],
      b = path[i + single],
      c = path[i + ((single + 1) % 3)];
    const d = j !== a && j !== c ? j : k !== a && k !== c ? k : l;
    if (a === c || d === a || d === c || uses[a] !== 2 || uses[c] !== 2 || uses[b] !== 1 || uses[d] !== 1) continue;
    const kind = material.getX(a);
    if (material.getX(b) !== kind || material.getX(c) !== kind || material.getX(d) !== kind) continue;
    if (!attr.getW(a) || !attr.getW(b) || !attr.getW(c) || !attr.getW(d)) continue;
    pb.fromBufferAttribute(points, b);
    pa.fromBufferAttribute(points, a).sub(pb);
    pc.fromBufferAttribute(points, c).sub(pb);
    const short = Math.min(pa.lengthSq(), pc.lengthSq());
    if (short < 0.033 ** 2 || Math.max(pa.lengthSq(), pc.lengthSq()) > 1.2 ** 2) continue;
    // Reject folded trim and steeply tapered ends. Only a broad face
    // has room to show the chipped edge and worn lip between neighbours.
    v.fromBufferAttribute(points, d).sub(pb).sub(pa).sub(pc);
    if (v.lengthSq() > 0.36 * short) continue;
    const tone = Math.floor(256 * hash01(Math.round(pb.x * 1024), Math.round(pb.z * 1024), Math.round(pb.y * 1024)));
    attr.setXYZW(a, 1, 0, tone, 2);
    attr.setXYZW(b, 0, 0, tone, 2);
    attr.setXYZW(c, 0, 1, tone, 2);
    attr.setXYZW(d, 1, 1, tone, 2);
    i += 3;
  }
}

// Keep the low two bits for the surface treatment. The remaining six
// hold the light received from the closest burning seat. Bake the
// distance once on the broken model so it follows every rotation.
export function markFirelight(geometry: BufferGeometry, span: number, seats: number[][], count: number): void {
  const { position, weather } = geometry.attributes;
  const radius2 = (0.205 * span) ** 2;
  for (let i = 0; i < position.count; i++) {
    let nearest = radius2;
    for (let j = 0; j < count && j < seats.length; j++) {
      const [x, y, z] = seats[j];
      const dx = position.getX(i) - x,
        dy = (position.getY(i) - y - 0.025 * span) * 1.38,
        dz = position.getZ(i) - z;
      nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz);
    }
    const light = Math.round(63 * (1 - nearest / radius2) ** 2);
    if (light) weather.setW(i, weather.getW(i) + 4 * light);
  }
}
