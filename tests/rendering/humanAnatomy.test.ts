import { Box3, Color, Ray, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

const visibleFaces = [
  'villager',
  'farmer',
  'guard',
  'champion',
  'monk',
  'archer',
  'longbow',
  'pike',
  'warrior',
  'janissary',
  'matron',
  'swordsman',
  'huskarl',
  'berserker',
  'woad',
  'marksman',
  'arbalest',
  'chuKoNu',
  'conquistador',
  'samurai',
  'lancer',
  'rider',
  'camelRider',
  'horseman',
  'friar',
] as const;

it.each(visibleFaces)('gives the %s two inset eyes that follow the head without adopting player colors', (id) => {
  const { geometry, rig } = decodeArtwork(artwork[id], undefined, id);
  try {
    const { position, joints, heraldry, finish, color } = geometry.attributes;
    const c = new Color();
    const eyes = [0, 0];
    let stray = 0;
    for (let k = 0; k < position.count; k++) {
      if (c.fromBufferAttribute(color, k).getHex() !== 0x150e0b) continue;
      const x = position.getX(k),
        y = position.getY(k);
      if (
        finish.getX(k) !== Finish.skin ||
        heraldry.getX(k) !== 0 ||
        joints.getX(k) !== rig?.sockets?.head[0] ||
        joints.getZ(k) !== 0 ||
        y < 1.3 ||
        Math.abs(x) < 0.018 ||
        Math.abs(x) > 0.055
      )
        stray++;
      eyes[x < 0 ? 0 : 1]++;
    }
    expect(eyes[0]).toBeGreaterThanOrEqual(10);
    expect(eyes[1]).toBe(eyes[0]);
    expect(stray).toBe(0);
  } finally {
    geometry.dispose();
  }
});

it.each(['villager', 'farmer', 'guard'] as const)('keeps the %s neck and hair free of woven cloth', (id) => {
  const { geometry, rig } = decodeArtwork(artwork[id], undefined, id);
  const { position, joints, finish } = geometry.attributes;
  try {
    let hair = 0,
      neck = 0,
      bad = 0;
    for (let i = 0; i < position.count; i++) {
      if (joints.getY(i) !== rig?.sockets?.head[0]) continue;
      if (finish.getX(i) === Finish.fur) hair++;
      // The guard's coat also blends between the neck and the head.
      // Only sample the skin inside its raised outer collar.
      const inside = Math.hypot(position.getX(i), position.getZ(i)) < 0.088;
      if (inside && joints.getX(i) !== joints.getY(i) && joints.getZ(i) > 0 && position.getY(i) < 1.51) {
        neck++;
        if (finish.getX(i) !== Finish.skin) bad++;
      }
    }
    expect(hair).toBeGreaterThan(120);
    expect(neck).toBeGreaterThan(30);
    expect(bad).toBe(0);
  } finally {
    geometry.dispose();
  }
});

// Test the triangles the renderer receives. A retained but buried pupil
// alone is not a visible eye. Clothing and facial hair can intentionally
// cover the skin, so check the surface underneath those layers.
for (const detail of [undefined, 'field'] as const)
  it.each(visibleFaces)(`retains open eyes and a mouth on the %s (${detail ?? 'close'})`, (id) => {
    const { geometry: g, rig } = decodeArtwork(artwork[id], detail, id);
    try {
      const { position: p, joints, finish, color } = g.attributes;
      const marks = new Color();
      const pupils = [new Vector3(), new Vector3()];
      const sizes = [0, 0];
      const lids = [new Box3(), new Box3()];
      const mouth = new Box3(),
        point = new Vector3();
      const skin = (i: number) => joints.getX(i) === rig!.sockets!.head[0] && finish.getX(i) === Finish.skin;
      for (let i = 0; i < p.count; i++) {
        if (!skin(i)) continue;
        const tint = marks.fromBufferAttribute(color, i).getHex();
        point.fromBufferAttribute(p, i);
        const k = point.x < 0 ? 0 : 1;
        if (tint === 0x150e0b) {
          pupils[k].add(point);
          sizes[k]++;
        }
        if (tint === 0xab947c || tint === 0xb29a81) lids[k].expandByPoint(point);
        if (tint === 0x5f3429) mouth.expandByPoint(point);
      }
      for (const k of [0, 1]) {
        expect(sizes[k]).toBeGreaterThan(2);
        const pupil = pupils[k].divideScalar(sizes[k]);
        const ray = new Ray(new Vector3(pupil.x, pupil.y, 2), new Vector3(0, 0, -1));
        const a = new Vector3(),
          b = new Vector3(),
          c = new Vector3();
        let front = -Infinity;
        const ix = g.index!.array;
        for (let i = 0; i < ix.length; i += 3) {
          if (!skin(ix[i])) continue;
          a.fromBufferAttribute(p, ix[i]);
          b.fromBufferAttribute(p, ix[i + 1]);
          c.fromBufferAttribute(p, ix[i + 2]);
          if (ray.intersectTriangle(a, b, c, false, point)) front = Math.max(front, point.z);
        }
        expect(Math.abs(front - pupil.z), 'exposed pupil').toBeLessThan(0.0012);
        expect(lids[k].min.x).toBeLessThan(pupil.x - 0.006);
        expect(lids[k].max.x).toBeGreaterThan(pupil.x + 0.006);
        expect(lids[k].min.y).toBeLessThan(pupil.y);
        expect(lids[k].max.y).toBeGreaterThan(pupil.y);
      }
      expect(mouth.min.x).toBeLessThan(-0.012);
      expect(mouth.max.x).toBeGreaterThan(0.012);
      if (detail) {
        const start = artwork[id].detailStart ?? 0;
        expect(start).toBeGreaterThan(0);
        expect(g.index!.count - start).toBeLessThan(0.285 * (12000 * 3 - start));
      }
    } finally {
      g.dispose();
    }
  });
