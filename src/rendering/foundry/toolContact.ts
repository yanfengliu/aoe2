import { Vector3 } from 'three';
import { villagerModel } from '../../game/content/villagerAppearance';
import type { ProjectedEntityView } from '../../game/simulation/types';
import { artwork, type ArtworkId } from './artwork';
import { decodeArtwork } from './decodeArtwork';
import { modelFor } from './modelSelection';
import { resourceFit } from './modelShape';
import { pickContact, pickChecks } from './pickContact';
import { quarryDetail } from './quarry';

// Skip the high crown. The same local mesh serves
// every rotation of a species or quarry stage. The GPU owns no part of it.
const faces = new Map<string, Vector3[]>();
function surface(key: ArtworkId, cut: ProjectedEntityView['oreCut']) {
  const id = key + (cut ?? '');
  const cached = faces.get(id);
  if (cached) return cached;
  const { geometry } = decodeArtwork(artwork[key], cut && quarryDetail(cut, false));
  const indices = geometry.index!;
  const positions = geometry.getAttribute('position');
  const points = Array.from({ length: positions.count }, (_, i) =>
    new Vector3().fromBufferAttribute(positions, i),
  );
  const triangles: Vector3[] = [];
  for (let i = 0; i < indices.count; i += 3) {
    const a = points[indices.getX(i)]!,
      b = points[indices.getX(i + 1)]!,
      c = points[indices.getX(i + 2)]!;
    if (Math.min(a.y, b.y, c.y) < artwork[key].size[1] * 0.85) triangles.push(a, b, c);
  }
  geometry.dispose();
  faces.set(id, triangles);
  return triangles;
}

// The blade at impact, measured from each rig's feet. Aim the axe through
// the axis of the narrow trunk. A pick can work straight ahead of the hand.
export function axeTurn(id: number): number {
  return villagerModel(id) === 'matron' ? -Math.atan2(0.076, 0.358) : Math.atan2(0.092, 0.328);
}

// Measure a foothold once when a worker stops, from the actual face at
// tool height. Do this in model space so zoom and camera motion cannot move it.
export function toolReach(site: ProjectedEntityView, id: number, low = site.oreCut === 3) {
  const left = villagerModel(id) === 'matron';
  const at =
    site.entityType === 'tree'
      ? { hand: 0, height: left ? 0.15 : 0.219, length: left ? 0.366 : 0.341 }
      : pickContact(left, low);
  return slice(site, at);
}

// Reject positions where a ledge would block the stroke above the
// intended contact, both as the point comes down and at the socket.
export function overhead(site: ProjectedEntityView, id: number, low: boolean) {
  const tests = pickChecks(villagerModel(id) === 'matron', low).map((at) => slice(site, at));
  return (angle: number, offset: number, contact: number): number => {
    let depth = 0;
    for (const probe of tests) {
      const reach = probe(angle, offset);
      if (reach) depth = Math.max(depth, reach - contact);
    }
    return depth;
  };
}

function slice(site: ProjectedEntityView, { height, hand, length }: ReturnType<typeof pickContact>) {
  const key = modelFor(site)!;
  const { sx, sy, yaw } = resourceFit(key, site);
  // Every candidate has the same hand height. Cut each straddling
  // triangle there once. In the resulting horizontal slice a swing
  // needs only a line crossing and a distance along the handle.
  const plane = height / sy;
  const faces = surface(key, site.oreCut);
  const outline: number[] = [];
  function edge(a: Vector3, b: Vector3) {
    const t = (plane - a.y) / (b.y - a.y);
    outline.push(sx * (a.x + t * (b.x - a.x)), sx * (a.z + t * (b.z - a.z)));
  }
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i]!,
      b = faces[i + 1]!,
      c = faces[i + 2]!;
    const up = a.y > plane,
      high = b.y > plane,
      tall = c.y > plane;
    if (up !== high) edge(a, b);
    if (high !== tall) edge(b, c);
    if (tall !== up) edge(c, a);
  }
  return (angle: number, offset = 0) => {
    const x = Math.sin(angle - yaw),
      z = Math.cos(angle - yaw);
    const side = offset - hand;
    let radius = 0;
    for (let i = 0; i < outline.length; i += 4) {
      const ax = outline[i]!,
        az = outline[i + 1]!,
        bx = outline[i + 2]!,
        bz = outline[i + 3]!;
      const a = ax * z - az * x - side,
        b = bx * z - bz * x - side;
      if (a * b > 0 || a === b) continue;
      const t = a / (a - b);
      const reach = (ax + (bx - ax) * t) * x + (az + (bz - az) * t) * z;
      radius = Math.max(radius, reach);
    }
    if (radius > 0) return radius + length - 0.006;
  };
}
