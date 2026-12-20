// One instanced mesh per arrow. Model in the same unit box as the
// terrain facets, with +Z along the flight tangent. The fittings
// share the shaft's pose, even on a steep shot from a tower.
import type { GeometryResourceV1 } from 'voxel/core';

import { facetedGeometry } from './aoeVoxelTerrainFacets';

export const ARROW_KEY = 'aoe2:geometry:arrow';
export const SPARK_KEY = 'aoe2:geometry:spark';

type Triple = readonly [number, number, number];

export function arrowGeometry(): GeometryResourceV1 {
  const vertices: Triple[] = [];
  const faces: Triple[] = [];
  const colors: number[] = [];
  const point = (x: number, y: number, z: number) => vertices.push([.5 + x, .5 + y, .5 + z]) - 1;
  function face(a: number, b: number, c: number, tint: number) {
    faces.push([a, b, c]);
    for (let i = 0; i < 3; i++) colors.push(tint >> 16, (tint >> 8) & 255, tint & 255);
  }

  // The brighter upper facets read against shaded roofs, the dark
  // underside against grass. Keep the bindings on the same rings.
  const wood = [0x916343, 0xd7ae76, 0x98633a, 0x4d3324, 0x361f17, 0x704227];
  const thread = [0x812f20, 0xd88d53, 0xa1462b, 0x59221a, 0x3d1b16, 0x7c3721];
  const steel = [0x78878d, 0xe3e9e4, 0x9baab3, 0x4d565b, 0x303a42, 0x4a5b64];
  const ring = (z: number, r: number) => wood.map((_, i) => {
    const angle = i * Math.PI / 3;
    return point(r * Math.cos(angle), r * Math.sin(angle), z);
  });
  let from = ring(-.5, .092);
  const nock = point(0, 0, -.5);
  from.forEach((a, i) => face(nock, from[(i + 1) % 6], a, 0x563423));
  function band(end: number, radius: number, tints: number[]) {
    const to = ring(end, radius);
    from.forEach((a, i) => {
      const j = (i + 1) % from.length;
      face(a, from[j], to[i], tints[i]);
      face(to[i], from[j], to[j], tints[i]);
    });
    from = to;
  }
  band(-.451, .119, wood);
  band(-.421, .108, thread);
  band(-.246, .108, wood);
  band(-.208, .129, thread);
  band(.235, .105, wood);
  band(.277, .137, thread);
  band(.343, .126, steel);

  // A raised central rib runs all the way to one point. The two
  // blade edges sweep back past the socket.
  const tip = point(0, 0, .5);
  const base = point(0, 0, .295);
  const blade = [point(.475, 0, .303), point(0, .163, .35), point(-.475, 0, .303), point(0, -.163, .35)];
  blade.forEach((a, i) => {
    const b = blade[(i + 1) % 4];
    face(a, b, tip, [0xe0e5df, 0x768999, 0x344554, 0x52636d][i]);
    face(b, a, base, 0x435361);
  });

  // Three swept vanes, turned a third of a revolution apart. Each
  // has its own leading edge, with a dark root against the wood.
  for (let i = 0; i < 3; i++) {
    const angle = Math.PI / 2 + i * Math.PI * 2 / 3;
    const vane = (z: number, r: number) => point(r * Math.cos(angle), r * Math.sin(angle), z);
    const rear = vane(-.427, .08);
    const trailing = vane(-.473, .481);
    const spine = vane(-.37, .431);
    const leading = vane(-.246, .092);
    const root = vane(-.345, .088);
    face(rear, trailing, root, i === 2 ? 0xa34832 : 0x9b8061);
    face(root, trailing, spine, i === 2 ? 0xcf6b46 : 0xfff2d1);
    face(root, spine, leading, i === 2 ? 0xa34832 : 0xd3c29c);
  }
  return { ...facetedGeometry(ARROW_KEY, vertices, faces), colors: new Uint8Array(colors) };
}

// A glint narrows to a point at both ends. Its longest axis is Y.
export function sparkGeometry(): GeometryResourceV1 {
  return facetedGeometry(SPARK_KEY, [
    [.5, 0, .5], [.5, 1, .5], [1, .35, .5], [.5, .35, 1], [0, .35, .5], [.5, .35, 0],
  ], [
    [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 2],
    [1, 3, 2], [1, 4, 3], [1, 5, 4], [1, 2, 5],
  ]);
}
