import { describe, it, expect } from 'vitest';
import { Box3, DoubleSide, Line3, Mesh, MeshBasicMaterial, Plane, Raycaster, Vector3 } from 'three';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { shipSection } from '../../src/rendering/foundry/shipSection';

const coastal: ArtworkId[] = [
  'longship', 'fishingBoat', 'merchantCog', 'galleon', 'seaFort', 'fireRaft', 'swiftRaft', 'demolition', 'heavyDemolition', 'turtleBoat',
];

// Sample the actual lines of the boat, independent of the silhouette of
// the sails, rails, bowsprit and steering gear above or below the cut.
function stations(key: ArtworkId) {
  const { geometry } = decodeArtwork(artwork[key]);
  const xyz = geometry.getAttribute('position');
  const water = new Plane(new Vector3(0, 1, 0), -shipSection(key).draft);
  const outline = new Box3(), hit = new Vector3();
  const halfWidths = new Set<number>();
  const vertex = (i: number) => new Vector3().fromBufferAttribute(xyz, geometry.index!.getX(i));
  for (let i = 0; i < geometry.index!.count; i++) {
    const edge = new Line3(vertex(i), vertex(i % 3 === 2 ? i - 2 : i + 1));
    if (!water.intersectLine(edge, hit) || (hit.z < 0 && Math.abs(hit.x) < .055)) continue;
    outline.expandByPoint(hit);
    if (hit.x > .09) halfWidths.add(Math.round(hit.x * 50));
  }
  geometry.dispose();
  return { outline, halfWidths };
}

describe('coastal fleet', () => {
  it.each([
    ['ferry', [-1.51, -1.21, 1.16, 1.31, 1.45]],
    ['dragonBoat', [-1.44, -1.01, -.73, -.17, .54, .82, 1.22]],
  ] as const)('keeps a dry floor under the open decking of %s', (key, positions) => {
    const { geometry } = decodeArtwork(artwork[key]);
    const ferry = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
    try {
      const down = new Vector3(0, -1, 0);
      for (const z of positions) {
        const hit = new Raycaster(new Vector3(0, .675, z), down).intersectObject(ferry)[0];
        expect(hit?.point.y, 'floor at ' + z).toBeGreaterThan(shipSection(key).draft + .06);
      }
    } finally {
      geometry.dispose();
      ferry.material.dispose();
    }
  });

  it.each(coastal)('gives %s a curved waterline and matches its wake to it', key => {
    const { halfWidths, outline } = stations(key);
    const { bow, stern, halfBeam } = shipSection(key);
    expect(halfWidths.size).toBeGreaterThanOrEqual(8);
    expect(outline.max.x).toBeCloseTo(-outline.min.x, 3);
    expect(Math.abs(outline.max.x - halfBeam)).toBeLessThan(.051);
    expect(Math.abs(outline.min.z - stern)).toBeLessThan(.089);
    expect(Math.abs(outline.max.z - bow)).toBeLessThan(.087);
  });

  it.each(['merchantCog', 'galleon', 'seaFort', 'fireRaft', 'swiftRaft'] as const)(
    'curves the main fabric of %s from edge to edge', key => {
      const { geometry } = decodeArtwork(artwork[key]);
      const xyz = geometry.getAttribute('position');
      const vertex = (i: number) => new Vector3().fromBufferAttribute(xyz, geometry.index!.getX(i));
      const angles = new Set<number>();
      // The largest panels face forward and aft. Count changes of
      // inclination on broad cloth faces, excluding ropes, stays and spars.
      for (let i = 0; i < geometry.index!.count; i += 3) {
        const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
        if (Math.min(a.y, b.y, c.y) < 1.015) continue;
        const n = b.sub(a).cross(c.sub(a));
        if (n.z < .017) continue;
        angles.add(Math.round(14 * n.normalize().y));
      }
      geometry.dispose();
      expect(angles.size).toBeGreaterThanOrEqual(6);
    },
  );
});
