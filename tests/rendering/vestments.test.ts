import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { footStride } from '../../src/rendering/foundry/stride';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import { unit } from './helpers/voxelUnitAnimationFixtures';

function outfit(id: 'friar' | 'monk', detail: undefined | 'field') {
  const { geometry, rig } = decodeArtwork(artwork[id], detail, id);
  const { position: p, joints: j, heraldry: h, finish: f } = geometry.attributes;
  const vertices = [...new Set(geometry.index!.array.subarray(0, artwork[id].detailStart))];
  const atlas = new PoseAtlas();
  const attach = vertices.filter((i) => j.getX(i) === rig!.joints - 1);
  const points = Array.from({ length: p.count }, () => new Vector3());
  const cloth = vertices.filter((i) => f.getX(i) === Finish.cloth);
  const project = (t: number, act: 'idle' | 'walk' | 'blessing' | 'ride', check: number[]) => {
    atlas.write(0, rig!, t, t, act === 'walk' ? 1 : 0, t, act === 'blessing' ? 1 : 0, act === 'ride');
    for (const i of check) atlas.deform(0, points[i].fromBufferAttribute(p, i), j.getX(i), j.getY(i), j.getZ(i));
  };
  return {
    p,
    j,
    h,
    f,
    cloth,
    attach,
    rig: rig!,
    atlas,
    points,
    project,
    dispose() {
      geometry.dispose();
      atlas.dispose();
    },
  };
}

it.each([undefined, 'field'] as const)(
  'plants the staff tip beside the monk and clears the sleeve during a complete stride (%s)',
  (detail) => {
    const view = outfit('friar', detail);
    const { p, j, h, cloth, attach, points, project } = view;
    try {
      const tip = attach.filter((i) => p.getY(i) < 0.473);
      const sleeve = cloth.filter((i) => p.getX(i) < -0.24 && p.getY(i) > 1.1);
      const hem = cloth.filter((i) => p.getY(i) < 0.302 && j.getX(i) >= 22);
      const folds = new Set(hem.flatMap((i) => [j.getX(i), j.getY(i)]));
      expect(tip.length).toBeGreaterThan(8);
      expect(sleeve.length).toBeGreaterThan(56);
      expect(hem.length).toBeGreaterThan(70);
      expect(folds.size).toBeGreaterThanOrEqual(4);
      expect(cloth.filter((i) => p.getZ(i) > 0.115 && p.getY(i) > 1 && h.getX(i) > 0.4).length).toBeGreaterThan(41);
      const lowest = tip.reduce((a, b) => (p.getY(a) < p.getY(b) ? a : b));
      const travel = footStride(unit({ entityType: 'monk' }), 0);
      const { sz } = unitFit('friar', unitVisualProfile('monk')!);
      const contact: number[] = [];
      const check = [...attach, ...hem, ...sleeve];
      let furthest = 0,
        gap = Infinity,
        hemTop = 0;
      for (const act of ['idle', 'walk', 'blessing'] as const) {
        for (let k = 0; k < 48; k++) {
          const t = k / 48;
          project(t, act, check);
          const bottom = Math.min(...tip.map((i) => points[i].y));
          if (act === 'idle') expect(Math.abs(bottom)).toBeLessThan(0.005);
          if (act === 'walk') {
            if (k >= 12 && k <= 28) {
              expect(Math.abs(bottom)).toBeLessThan(0.005);
              contact.push(points[lowest].z * sz + t * travel);
            }
            furthest = Math.max(furthest, bottom);
            for (const i of hem) hemTop = Math.max(hemTop, points[i].y);
          }
          for (const i of sleeve) for (const a of attach) gap = Math.min(gap, points[i].distanceToSquared(points[a]));
        }
      }
      expect(Math.max(...contact) - Math.min(...contact)).toBeLessThan(0.008);
      expect(furthest).toBeGreaterThan(0.05);
      expect(hemTop).toBeLessThan(0.48);
      expect(Math.sqrt(gap)).toBeGreaterThan(0.021);
    } finally {
      view.dispose();
    }
  },
);

it.each([undefined, 'field'] as const)(
  'hangs the missionary censer from the raised hand and retains both bands on the stole (%s)',
  (detail) => {
    const view = outfit('monk', detail);
    const { attach, rig, p, h, f, points, project, atlas, cloth } = view;
    try {
      expect(rig.ride).toBeDefined();
      for (const side of [-1, 1]) {
        const band = cloth.filter(
          (i) =>
            p.getZ(i) > 0.105 &&
            p.getX(i) * side > 0.042 &&
            p.getX(i) * side < 0.153 &&
            p.getY(i) > 0.75 &&
            p.getY(i) < 1.33 &&
            h.getX(i) > 0.5,
        );
        expect(band.length).toBeGreaterThan(15);
      }
      const brass = attach.filter((i) => f.getX(i) === Finish.gold);
      expect(brass.length).toBeGreaterThan(29);
      const sample = (t: number) => {
        project(t, 'ride', brass);
        const palm = new Vector3().setFromMatrixPosition(atlas.socket(0, rig, 'left', new Matrix4()));
        const top = brass.reduce((a, b) => (points[a].y > points[b].y ? a : b));
        const foot = brass.reduce((a, b) => (points[a].y < points[b].y ? a : b));
        expect(points[top].distanceTo(palm)).toBeLessThan(0.158);
        expect(points[top].y - points[foot].y).toBeGreaterThan(0.281);
        return points[foot].clone();
      };
      const ride = Array.from({ length: 24 }, (_, i) => sample(i / 24));
      expect(sample(0.25)).toEqual(ride[6]);
    } finally {
      view.dispose();
    }
  },
);

function depthAt(v: Vector3, a: Vector3, b: Vector3, c: Vector3) {
  if (
    v.x < Math.min(a.x, b.x, c.x) ||
    v.x > Math.max(a.x, b.x, c.x) ||
    v.y < Math.min(a.y, b.y, c.y) ||
    v.y > Math.max(a.y, b.y, c.y)
  )
    return;
  const ax = b.x - a.x,
    ay = b.y - a.y,
    bx = c.x - a.x,
    by = c.y - a.y;
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-9) return;
  const u = ((v.x - a.x) * by - (v.y - a.y) * bx) / det;
  const w = (ax * (v.y - a.y) - ay * (v.x - a.x)) / det;
  if (u >= 0 && w >= 0 && u + w <= 1) return a.z + (b.z - a.z) * u + (c.z - a.z) * w;
}

// Cover projected points only where a fold actually crosses the shoe.
// A sandal can show below the open hem, never through the wool.
it.each([undefined, 'field'] as const)(
  'clears the rising heels and ankles on both sides of the robe hem (%s)',
  (detail) => {
    const { geometry, rig } = decodeArtwork(artwork.friar, detail, 'friar');
    const atlas = new PoseAtlas();
    try {
      const { position: p, joints: j } = geometry.attributes;
      const ix = geometry.index!.array;
      const first = rig!.joints - 9,
        staff = rig!.joints - 1;
      const ankles = [...new Set(ix)].filter((i) => p.getY(i) < 0.409 && j.getX(i) < first);
      expect(ankles.length).toBeGreaterThan(125);
      const points = Array.from({ length: p.count }, () => new Vector3());
      for (const side of [-1, 1]) {
        const triangles: number[][] = [];
        for (let i = 0; i < ix.length; i += 3) {
          const face = [ix[i], ix[i + 1], ix[i + 2]];
          if (face.every((v) => p.getY(v) < 0.72 && j.getX(v) >= first && j.getX(v) < staff && p.getZ(v) * side > 0))
            triangles.push(face);
        }
        const used = [...new Set([...ankles, ...triangles.flat()])];
        let minGap = Infinity,
          hits = 0;
        for (let k = 0; k < 48; k++) {
          atlas.write(0, rig!, 0, k / 48, 1, 0, 0, false);
          for (const i of used) atlas.deform(0, points[i].fromBufferAttribute(p, i), j.getX(i), j.getY(i), j.getZ(i));
          for (const i of ankles) {
            const v = points[i];
            let cover = -Infinity;
            for (const face of triangles) {
              const z = depthAt(v, points[face[0]], points[face[1]], points[face[2]]);
              if (z !== undefined) cover = Math.max(cover, side * z);
            }
            if (cover === -Infinity) continue;
            hits++;
            minGap = Math.min(minGap, cover - side * v.z);
          }
        }
        expect(hits).toBeGreaterThan(900);
        expect(minGap, 'camera side ' + side).toBeGreaterThan(0.004);
      }
    } finally {
      geometry.dispose();
      atlas.dispose();
    }
  },
);
