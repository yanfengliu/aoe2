import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

for (const id of ['farmer', 'villager', 'matron'] as const) {
  it.each([undefined, 'field'] as const)(
    id + ' wears layered work clothing with continuous owner colours (%s)',
    (detail) => {
      const { geometry, rig } = decodeArtwork(artwork[id], detail, id);
      const { position: p, heraldry, finish } = geometry.attributes;
      const base = new Set(geometry.index!.array.subarray(0, artwork[id].detailStart));
      const count = (predicate: (index: number) => boolean) => [...base].filter(predicate).length;
      // Test only worn pieces, excluding the separately simplified head, hands and footwear.
      const cloth = (i: number) => finish.getX(i) === Finish.cloth;
      const dye = (i: number) => heraldry.getX(i) > 0;
      expect(rig!.joints).toBeLessThanOrEqual(32);
      const lower = id === 'matron' ? 0.46 : 0.75;
      expect(count((i) => cloth(i) && dye(i) && p.getZ(i) > 0.06 && p.getY(i) > lower)).toBeGreaterThan(25);
      expect(count((i) => dye(i) && p.getZ(i) < -0.04 && p.getY(i) > lower)).toBeGreaterThan(8);
      expect(count((i) => cloth(i) && !dye(i) && Math.abs(p.getX(i)) > 0.27)).toBeGreaterThan(35);
      if (id !== 'matron') {
        const belt = (i: number) => p.getY(i) > 0.929 && p.getY(i) < 1.015;
        expect(count((i) => belt(i) && finish.getX(i) === Finish.leather)).toBeGreaterThan(65);
        expect(count((i) => belt(i) && finish.getX(i) === Finish.metal)).toBeGreaterThan(9);
      }
      geometry.dispose();
    },
  );
}

// Sample actual points on the moving front panel against the posed surface
// below them. A perfect bind pose can still clip at the top of a step.
it.each(['villager', 'matron', 'warrior'] as const)(
  '%s front panel clears the knees and underlayer during travel and actions',
  (id) => {
    const { geometry, rig } = decodeArtwork(artwork[id], undefined, id);
    const { position: p, joints: j, heraldry: h } = geometry.attributes;
    const ix = geometry.index!.array;
    const panel = new Set<number>(),
      body: number[][] = [];
    const hem = id === 'matron' ? 0.37 : 0.48;
    const waist = id === 'matron' ? 0.84 : id === 'warrior' ? 0.934 : 0.927;
    for (let i = 0; i < artwork[id].detailStart!; i += 3) {
      const f = [ix[i], ix[i + 1], ix[i + 2]];
      const onFront =
        id === 'warrior'
          ? f.every((v) => j.getY(v) === rig!.joints - 1)
          : f.every((v) => p.getZ(v) > 0.07 && p.getY(v) < 0.995 && Boolean(h.getX(v)) === (id === 'villager'));
      if (onFront) {
        for (const v of f) if (p.getY(v) < waist && p.getY(v) > hem) panel.add(v);
      } else if (f.some((v) => p.getY(v) < waist + 0.02 && p.getY(v) > hem - 0.1 && p.getZ(v) > 0.015)) body.push(f);
    }
    expect(panel.size).toBeGreaterThan(100);
    // The sewn binding shares the apron’s edge. Compare only with
    // surfaces underneath the panel, never a triangle on the same seam.
    const underlayer = body.filter((f) => f.every((v) => !panel.has(v)));
    expect(underlayer.length).toBeGreaterThan(100);
    const points = Array.from({ length: p.count }, () => new Vector3());
    const all = new Set([...panel, ...underlayer.flat()]);
    const atlas = new PoseAtlas();
    const clips =
      id === 'warrior' ? [rig!.walk, rig!.action, rig!.idle] : [rig!.walk, rig!.action, rig!.mine, rig!.harvest];
    const steps = id === 'warrior' ? 96 : 24;
    for (const clip of clips) {
      expect(clip).toBeDefined();
      let gap = Infinity;
      let compared = 0;
      for (let k = 0; k < steps; k++) {
        atlas.write(0, rig!, 0, k / steps, 1, k / steps, 1, false, clip);
        for (const v of all) atlas.deform(0, points[v].fromBufferAttribute(p, v), j.getX(v), j.getY(v), j.getZ(v));
        for (const i of panel) {
          const { x, y, z } = points[i];
          for (const f of underlayer) {
            const o = points[f[0]],
              m = points[f[1]],
              l = points[f[2]];
            if (
              x < Math.min(o.x, m.x, l.x) ||
              x > Math.max(o.x, m.x, l.x) ||
              y < Math.min(o.y, m.y, l.y) ||
              y > Math.max(o.y, m.y, l.y)
            )
              continue;
            const ax = m.x - o.x,
              ay = m.y - o.y,
              bx = l.x - o.x,
              by = l.y - o.y;
            const det = ax * by - ay * bx;
            if (Math.abs(det) < 1e-10) continue;
            const u = ((x - o.x) * by - (y - o.y) * bx) / det,
              v = (ax * (y - o.y) - ay * (x - o.x)) / det;
            if (u >= 0 && v >= 0 && u + v <= 1) {
              gap = Math.min(gap, z - (o.z + (m.z - o.z) * u + (l.z - o.z) * v));
              compared++;
            }
          }
        }
      }
      expect(compared).toBeGreaterThan((panel.size * steps) / 2);
      expect(gap).toBeGreaterThan(0.003);
    }
    geometry.dispose();
    atlas.dispose();
  },
);
