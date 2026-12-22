import { Ray, Vector3 } from 'three';
import { villagerModel } from '../../game/content/villagerAppearance';
import type { ProjectedEntityView } from '../../game/simulation/types';
import { artwork, type ArtworkId } from './artwork';
import { decodeArtwork } from './decodeArtwork';
import { modelFor } from './modelSelection';
import { resourceFit } from './modelShape';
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
  const points = Array.from({ length: positions.count }, (_, i) => new Vector3().fromBufferAttribute(positions, i));
  const triangles: Vector3[] = [];
  for (let i = 0; i < indices.count; i += 3) {
    const a = points[indices.getX(i)]!, b = points[indices.getX(i + 1)]!, c = points[indices.getX(i + 2)]!;
    if (Math.min(a.y, b.y, c.y) < artwork[key].size[1] * .85) triangles.push(a, b, c);
  }
  geometry.dispose();
  faces.set(id, triangles);
  return triangles;
}

// The blade at impact, measured from each rig's feet. Aim the axe through
// the axis of the narrow trunk. A pick can work straight ahead of the hand.
export function axeTurn(id: number): number {
  return villagerModel(id) === 'matron' ? -Math.atan2(.076, .358) : Math.atan2(.092, .328);
}

// Measure a foothold once when a worker stops, from the actual face at
// tool height. Do this in model space so zoom and camera motion cannot move it.
export function toolReach(site: ProjectedEntityView, id: number): (angle: number, offset?: number) => number | undefined {
  const tree = site.entityType === 'tree';
  const left = villagerModel(id) === 'matron';
  const low = site.oreCut === 3;
  const hand = tree ? 0 : left ? .066 : low ? -.091 : -.082;
  const length = tree ? (left ? .366 : .341) : left ? .420 : low ? .373 : .404;
  const height = tree ? (left ? .150 : .219) : left ? .122 : low ? .133 : .193;
  const key = modelFor(site)!;
  const { sx, sy, yaw } = resourceFit(key, site);
  // All approaches for this worker have the same hand height. Reject
  // faces above and below its plane once before testing any directions.
  const plane = height / sy;
  const faces = surface(key, site.oreCut);
  const triangles: Vector3[] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i]!, b = faces[i + 1]!, c = faces[i + 2]!;
    if (plane >= Math.min(a.y, b.y, c.y) && plane <= Math.max(a.y, b.y, c.y)) triangles.push(a, b, c);
  }
  const ray = new Ray();
  const hit = new Vector3();
  return (angle, offset = 0) => {
    const x = Math.sin(angle - yaw), z = Math.cos(angle - yaw);
    const side = offset - hand;
    ray.origin.set((1.5 * x + side * z) / sx, plane, (1.5 * z - side * x) / sx);
    ray.direction.set(-x, 0, -z);
    let radius = 0;
    for (let i = 0; i < triangles.length; i += 3) {
      if (!ray.intersectTriangle(triangles[i]!, triangles[i + 1]!, triangles[i + 2]!, false, hit)) continue;
      radius = Math.max(radius, sx * (hit.x * x + hit.z * z));
    }
    if (radius > 0) return radius + length - .006;
  };
}
