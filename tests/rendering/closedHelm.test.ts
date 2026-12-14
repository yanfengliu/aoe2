import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

for (const id of ['knight', 'veteran', 'templar'] as const) {
  it.each([undefined, 'field'] as const)(id + ' wears a fitted steel helm separate from the crest (%s)', (detail) => {
    const { geometry, rig } = decodeArtwork(artwork[id], detail, id);
    try {
      const { position, finish, heraldry, joints } = geometry.attributes;
      const visible = new Set(geometry.index!.array.subarray(artwork[id].detailStart));
      const head = [...visible].filter((i) => joints.getX(i) === rig?.sockets?.head[0]);
      const steel = head.filter((i) => finish.getX(i) === Finish.metal);
      expect(steel.length).toBeGreaterThan(detail ? 44 : 300);
      const xs = steel.map((i) => position.getX(i));
      const width = Math.max(...xs) - Math.min(...xs);
      expect(width).toBeGreaterThan(0.17);
      expect(width).toBeLessThan(0.285);
      expect(head.every((i) => joints.getZ(i) === 0)).toBe(true);
      expect(steel.every((i) => heraldry.getX(i) === 0)).toBe(true);
      expect(head.some((i) => finish.getX(i) === Finish.gold)).toBe(true);
      const feathers = head.filter((i) => heraldry.getX(i) > 0);
      if (id === 'veteran') {
        const top = Math.max(...steel.map((i) => position.getY(i)));
        expect(feathers.filter((i) => position.getY(i) > top + 0.03).length).toBeGreaterThan(15);
        expect(feathers.every((i) => finish.getX(i) === Finish.fur)).toBe(true);
      } else expect(feathers).toHaveLength(0);
    } finally {
      geometry.dispose();
    }
  });
}
