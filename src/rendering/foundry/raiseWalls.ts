import { ShapeUtils, Vector2 } from 'three';
import type { ArtworkId } from './artwork';
import { openRoom } from './openRoom';
import { Finish } from './surfaceTypes';
import type { SiteMesh } from './SiteMesh';

// A closed section gives a wall its real thickness. Walk the intersection
// edges across pigment seams. Do not bridge open ends across doors or
// windows, nor fill a loop with a fan across a concave corner.
function closeSections(mesh: SiteMesh, joins: number[][], ends: number[], unit: number) {
  const link = new Map<number, number[]>();
  const paired = (a: number, b: number) => {
    const list = link.get(a);
    if (list) list.push(b);
    else link.set(a, [b]);
  };
  for (const [a, b] of joins) {
    paired(a, b);
    paired(b, a);
  }
  const used = new Set<number>();
  const pos = mesh.xyz;
  for (const first of link.keys()) {
    if (used.has(first)) continue;
    const loop: number[] = [];
    let here = first,
      prior = -1;
    while (!used.has(here)) {
      used.add(here);
      const next = link.get(here)!;
      if (next.length !== 2) break;
      loop.push(ends[here]);
      const a = here;
      here = next[0] === prior ? next[1] : next[0];
      prior = a;
    }
    if (here !== first || loop.length < 3) continue;
    const points = loop.map((i) => new Vector2(pos[i * 3], pos[i * 3 + 2]));
    const faces = ShapeUtils.triangulateShape(points, []);
    if (!faces.length) continue;
    const stone = mesh.surface[loop[0]] === Finish.stone;
    if (openRoom(mesh, points, faces, pos[loop[0] * 3 + 1], unit, stone)) continue;
    const ids = loop.map((i) =>
      mesh.corner(
        pos[i * 3],
        pos[i * 3 + 1],
        pos[i * 3 + 2],
        stone ? 0xc2b69e : 0xaa7750,
        stone ? Finish.stone : Finish.wood,
      ),
    );
    for (const [a, b, c] of faces) mesh.faces.push(ids[c], ids[b], ids[a]);
  }
}

export function raiseWalls(mesh: SiteMesh, level: number, unit: number, key: ArtworkId) {
  const g = mesh.source,
    { position, finish } = g.attributes;
  const path = g.index!.array;
  const sections: number[][] = [],
    ends: number[] = [],
    lookup = new Map<number, number>(),
    edges = new Map<number, number>();
  function crossing(a: number, b: number) {
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
    }
    const k = a * 65536 + b;
    const old = edges.get(k);
    if (old !== undefined) return old;
    const t = (level - position.getY(a)) / (position.getY(b) - position.getY(a));
    const x = position.getX(a) * (1 - t) + position.getX(b) * t,
      z = position.getZ(a) * (1 - t) + position.getZ(b) * t;
    const id = mesh.edge(a, x, level, z);
    edges.set(k, id);
    return id;
  }
  // Vertices are split for light and surface assignments. Join the same
  // crossing point only within the precision of the original packed model.
  function endpoint(id: number) {
    const k = Math.round(mesh.xyz[3 * id] * 1e5) * 2 ** 24 + Math.round(mesh.xyz[3 * id + 2] * 1e5);
    const i = lookup.get(k);
    if (i !== undefined) return i;
    lookup.set(k, ends.length);
    ends.push(id);
    return ends.length - 1;
  }
  // The garden beds and practice stands are installed when the lot
  // clears. Match the yard spaces in dwellings.mjs and practice.mjs.
  const furnishing = (i: number) => {
    const x = position.getX(i),
      z = position.getZ(i),
      y = position.getY(i);
    if (key === 'gable' || key === 'croft') return x > 0.384 && z > 0.59 && y < 0.372;
    return key === 'range' && z > 0.174 && y > 0.065 && Math.abs(x) < 1.29;
  };
  // The underside of a shingle normally faces a closed attic. Line the
  // cut course where the open roof lets the player see its reverse.
  const lining = new Map<number, number>();
  const soffit = (index: number) => {
    let back = lining.get(index);
    if (back === undefined) {
      back = mesh.corner(
        mesh.xyz[3 * index],
        mesh.xyz[3 * index + 1],
        mesh.xyz[3 * index + 2],
        0x5b3720,
        Finish.wood,
        0,
        190,
      );
      lining.set(index, back);
    }
    return back;
  };
  for (let i = 0; i < path.length; i += 3) {
    const a = path[i],
      b = path[i + 1],
      c = path[i + 2];
    if (furnishing(a) && furnishing(b) && furnishing(c)) continue;
    const x = position.getY(a) < level,
      y = position.getY(b) < level,
      z = position.getY(c) < level;
    if (x && y && z) {
      mesh.faces.push(mesh.copy(a), mesh.copy(b), mesh.copy(c));
      if (
        (finish.getX(a) === Finish.roof || finish.getX(a) === Finish.bark) &&
        Math.max(position.getY(a), position.getY(b), position.getY(c)) > level - 0.253 * unit
      ) {
        mesh.faces.push(soffit(mesh.copy(c)), soffit(mesh.copy(b)), soffit(mesh.copy(a)));
      }
      continue;
    }
    if (!x && !y && !z) continue;
    const lone = x === y ? 2 : x === z ? 1 : 0;
    const u = path[i + lone],
      v = path[i + ((lone + 1) % 3)],
      w = path[i + ((lone + 2) % 3)];
    const j = crossing(u, v),
      k = crossing(u, w);
    const m = endpoint(j),
      n = endpoint(k);
    if (m !== n) sections.push([m, n]);
    const kind = finish.getX(a);
    const line = kind === Finish.roof || kind === Finish.wood || kind === Finish.bark;
    if (position.getY(u) < level) {
      mesh.faces.push(mesh.copy(u), j, k);
      if (line) mesh.faces.push(soffit(k), soffit(j), soffit(mesh.copy(u)));
    } else {
      mesh.quad(j, mesh.copy(v), mesh.copy(w), k);
      if (line) mesh.quad(soffit(k), soffit(mesh.copy(w)), soffit(mesh.copy(v)), soffit(j));
    }
  }
  closeSections(mesh, sections, ends, unit);
}
