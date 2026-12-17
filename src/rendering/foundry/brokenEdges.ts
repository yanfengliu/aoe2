import { ShapeUtils, Vector2 } from 'three';
import { damagedInterior } from './damagedInterior';
import { Finish } from './surfaceTypes';
import type { SiteMesh } from './SiteMesh';

// Points on either side of a pigment seam carry different vertex IDs.
// Weld only the section loop, never their colour, light or material.
export class BrokenEdges {
  private readonly lookup = new Map<string, number>();
  private readonly links = new Map<number, number[]>();
  constructor(
    private readonly mesh: SiteMesh,
    private readonly scale: number,
  ) {}

  private endpoint(id: number): number {
    const p = this.mesh.xyz,
      j = id * 3;
    const k = Math.round(p[j] * 1e5) + '/' + Math.round(p[j + 1] * 1e5) + '/' + Math.round(p[j + 2] * 1e5);
    const existing = this.lookup.get(k);
    if (existing !== undefined) return existing;
    this.lookup.set(k, id);
    this.links.set(id, []);
    return id;
  }

  join(a: number, b: number): void {
    const u = this.endpoint(a),
      v = this.endpoint(b);
    if (u === v) return;
    this.links.get(u)!.push(v);
    this.links.get(v)!.push(u);
  }

  // A removed shingle has an underside. Close its torn edge even when
  // the surrounding surface is an open sheet.
  private lip(a: number, b: number): void {
    const m = this.mesh,
      p = m.xyz,
      s = this.scale;
    const stone = m.surface[a] === Finish.stone;
    const edge = (i: number, inset: boolean) => {
      const j = i * 3;
      const x = p[j],
        y = p[j + 1],
        z = p[j + 2];
      const rag = 0.5 + 0.5 * Math.sin((x * 131 + z * 164) / s);
      return m.corner(
        x,
        inset ? Math.max(0, y - s * (0.007 + 0.011 * rag)) : y,
        z,
        stone ? 0x776450 : 0x57351f,
        stone ? Finish.stone : Finish.wood,
        0,
        inset ? 102 : 195,
      );
    };
    const u = edge(a, false),
      v = edge(b, false),
      x = edge(b, true),
      y = edge(a, true);
    m.quad(u, v, x, y);
    m.quad(y, x, v, u);
  }

  close(): void {
    const seen = new Set<number>(),
      m = this.mesh,
      p = m.xyz,
      s = this.scale;
    for (const [first, next] of this.links) {
      if (seen.has(first)) continue;
      const loop: number[] = [];
      let prior = -1,
        here = first;
      while (!seen.has(here)) {
        seen.add(here);
        loop.push(here);
        const to = this.links.get(here)!;
        if (to.length !== 2) break;
        const a = here;
        here = to[0] === prior ? to[1] : to[0];
        prior = a;
      }
      if (here !== first || next.length !== 2 || loop.length < 3) {
        for (const a of loop) for (const b of this.links.get(a)!) if (a < b) this.lip(a, b);
        continue;
      }
      const points = loop.map((i) => new Vector2(p[i * 3], p[i * 3 + 2]));
      const faces = ShapeUtils.triangulateShape(points, []);
      if (!faces.length) continue;
      const stone = m.surface[first] === Finish.stone;
      const signed = ShapeUtils.area(points);
      if (Math.abs(signed) > s * s * 0.016) {
        damagedInterior(m, loop, faces, s, stone, signed);
        continue;
      }
      const skin = stone ? Finish.stone : Finish.wood;
      const ids = loop.map((i) => {
        const j = 3 * i,
          x = p[j],
          y = p[j + 1],
          z = p[j + 2];
        const t = Math.sin((93 * x + 16 * z + 11 * y) / s);
        const color = stone ? (t > 0.15 ? 0x86735d : 0x5c5147) : t > 0.1 ? 0x90552b : 0x4c2e1d;
        return m.corner(x, y, z, color, skin, 0, 195);
      });
      for (const [a, b, c] of faces) m.faces.push(ids[c], ids[b], ids[a]);
    }
  }
}
