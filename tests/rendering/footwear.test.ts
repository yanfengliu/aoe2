import { describe, expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

const shoes = {
  leather: [
    'villager',
    'farmer',
    'guard',
    'archer',
    'longbow',
    'pike',
    'matron',
    'swordsman',
    'huskarl',
    'berserker',
    'woad',
    'marksman',
    'arbalest',
    'chuKoNu',
    'conquistador',
    'lancer',
    'rider',
    'camelRider',
    'horseman',
    'janissary',
  ],
  plate: ['knight', 'champion', 'samurai', 'veteran', 'templar'],
  sandals: ['friar', 'monk', 'warrior'],
} as const;

for (const kind of Object.keys(shoes) as (keyof typeof shoes)[]) {
  describe.each(shoes[kind])('%s footwear', (id) => {
    it.each([undefined, 'field'] as const)(
      'keeps both soles grounded and bending at the ball of the foot (%s)',
      (detail) => {
        const { geometry } = decodeArtwork(artwork[id], detail, id);
        const { position, joints, finish, heraldry } = geometry.attributes;
        try {
          for (const sign of [-1, 1]) {
            const sole = new Set<number>(),
              upper = new Set<number>();
            const flex = new Set<number>();
            let ground = Infinity;
            for (let i = 0; i < position.count; i++) {
              const x = sign * position.getX(i),
                y = position.getY(i),
                z = position.getZ(i);
              if (x < 0.015 || x > 0.245 || y > 0.105 || z < -0.17 || z > 0.275) continue;
              const surface = finish.getX(i);
              if (y < 0.029 && surface === Finish.leather) {
                ground = Math.min(y, ground);
                sole.add(i);
                flex.add(joints.getZ(i) > 0.5 ? joints.getY(i) : joints.getX(i));
                expect(heraldry.getX(i)).toBe(0);
              }
              const material = kind === 'plate' ? Finish.metal : kind === 'sandals' ? Finish.skin : Finish.leather;
              if (surface === material && y > 0.036) upper.add(i);
            }
            expect(ground).toBeLessThan(0.009);
            expect(upper.size).toBeGreaterThan(5);
            expect(flex.size).toBeGreaterThanOrEqual(2);
            const depth = [...sole].map((i) => position.getZ(i));
            const length = Math.max(...depth) - Math.min(...depth);
            expect(length).toBeGreaterThan(0.208);
            expect(length).toBeLessThan(0.35);
            if (!detail) {
              // Measure the narrowing in the last 12 mm of the toe.
              const front = Math.max(...depth);
              const width = (ids: number[]) => {
                const xs = ids.map((i) => position.getX(i));
                return Math.max(...xs) - Math.min(...xs);
              };
              const points = [...sole];
              expect(width(points.filter((i) => position.getZ(i) > front - 0.012))).toBeLessThan(0.84 * width(points));
            }
          }
        } finally {
          geometry.dispose();
        }
      },
    );
  });
}
