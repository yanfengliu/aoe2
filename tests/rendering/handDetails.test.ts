import { it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';

const cast = [
  'villager',
  'farmer',
  'guard',
  'knight',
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
  'veteran',
  'templar',
  'friar',
] as const;

it.each(cast)('gives the %s four separate fingers and a thumb on each animated hand', (id) => {
  const { geometry: g, rig } = decodeArtwork(artwork[id], undefined, id);
  try {
    const { position: p, joints: j, heraldry } = g.attributes;
    const ix = g.index!.array;
    for (const side of ['left', 'hand'] as const) {
      const socket = rig!.sockets![side];
      const wrist = new Vector3().fromArray(socket, 13);
      const parents = Int32Array.from({ length: p.count }, (_, n) => n);
      function root(i: number): number {
        while (parents[i] !== i) i = parents[i];
        return i;
      }
      for (let n = 0; n < ix.length; n += 3) {
        const a = root(ix[n]);
        parents[root(ix[n + 1])] = a;
        parents[root(ix[n + 2])] = a;
      }
      const components = new Map<number, { box: Box3; vertices: number; dyed: boolean }>();
      const v = new Vector3();
      for (let i = 0; i < p.count; i++) {
        if (j.getX(i) !== socket[0] || j.getZ(i) !== 0) continue;
        v.fromBufferAttribute(p, i).sub(wrist);
        v.x *= side === 'left' ? 1 : -1;
        const key = root(i);
        const part = components.get(key) ?? { box: new Box3(), vertices: 0, dyed: false };
        part.vertices++;
        part.box.expandByPoint(v);
        part.dyed ||= heraldry.getX(i) > 0;
        components.set(key, part);
      }
      const digits = Array.from(components.values()).filter(({ box, vertices, dyed }) => {
        const size = box.getSize(new Vector3());
        return (
          !dyed &&
          vertices > 21 &&
          box.min.x > 0.011 &&
          box.max.x < 0.207 &&
          box.max.x > 0.061 &&
          size.x > 0.029 &&
          size.z < 0.053 &&
          size.z > 0.011
        );
      });
      if (artwork[id].rider) {
        // Both hands should wrap the reins. A straight finger continues
        // well beyond the thumb and never returns under the grip.
        for (const { box } of digits) {
          expect(box.max.x, side + ' reach').toBeLessThan(0.134);
          expect(box.min.y, side + ' curl').toBeLessThan(-0.027);
        }
      }
      const knuckles = digits.map((d) => d.box.getCenter(new Vector3()).z).sort((a, b) => a - b);
      expect(knuckles, side).toHaveLength(5);
      // A smaller hand should retain its proportions. The first four digits
      // have separate knuckles across the palm. The thumb opposes the index.
      const width = Math.min(...digits.map(({ box }) => box.max.z - box.min.z));
      for (let n = 1; n < 4; n++) expect(knuckles[n] - knuckles[n - 1]).toBeGreaterThan(width * 0.61);
      expect(knuckles.at(-1)! - knuckles[0]).toBeGreaterThan(2.7 * width);
    }
  } finally {
    g.dispose();
  }
});

it.each([undefined, 'field'] as const)('keeps skin, leather and plate distinct at %s detail', (detail) => {
  for (const [kind, hue] of [
    ['farmer', Finish.leather],
    ['guard', Finish.skin],
    ['veteran', Finish.metal],
  ] as const) {
    const { geometry, rig } = decodeArtwork(artwork[kind], detail, kind);
    const { finish, joints } = geometry.attributes;
    try {
      for (const socket of ['hand', 'left'] as const) {
        let hits = 0;
        for (let i = 0; i < finish.count; i++) {
          if (joints.getX(i) === rig?.sockets?.[socket][0] && finish.getX(i) === hue) hits++;
        }
        expect(hits, kind).toBeGreaterThan(10);
      }
    } finally {
      geometry.dispose();
    }
  }
});
