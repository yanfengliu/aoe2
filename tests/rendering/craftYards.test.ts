import { Color } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

const shops = [
  ['forge', 2.977, 2.669],
  ['range', 2.94, 2.76],
  ['workshop', 3.373, 2.992],
] as const;

it.each(shops)('fits %s to its earth yard and reserves the strong team colour for cloth', (id, width, depth) => {
  const { geometry } = decodeArtwork(artwork[id], undefined, id);
  try {
    const { position, finish, heraldry } = geometry.attributes;
    const [w, , d] = artwork[id].size;
    expect(w).toBeCloseTo(width, 3);
    expect(d).toBeCloseTo(depth, 3);
    let yard = 0,
      cloth = 0,
      roof = 0,
      legacy = 0;
    for (let i = 0; i < position.count; i++) {
      const f = finish.getX(i),
        y = position.getY(i);
      if (y <= 0.074 && f === Finish.stone) yard++;
      if (y <= 0.06 && f === Finish.wood) legacy++;
      if (heraldry.getX(i) > 0.52 && f === Finish.cloth) cloth++;
      if (f === Finish.roof) roof++;
    }
    expect(yard).toBeGreaterThan(180);
    expect(legacy).toBe(0);
    expect(cloth).toBeGreaterThan(100);
    expect(roof).toBeGreaterThan(450);
    expect(geometry.index!.count / 3).toBeLessThan(12000);
  } finally {
    geometry.dispose();
  }
});

it('keeps the blacksmith flue above the tiles with a soot-darkened cap and an open throat', () => {
  const { geometry } = decodeArtwork(artwork.forge, undefined, 'forge');
  try {
    const { position, finish, color } = geometry.attributes;
    let roof = 0;
    for (let i = 0; i < position.count; i++) {
      if (finish.getX(i) === Finish.roof) roof = Math.max(roof, position.getY(i));
    }
    const layers = new Set<number>();
    let crown = 0,
      deep = 0;
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (finish.getX(i) !== Finish.stone || y < roof + 0.075) continue;
      layers.add(Math.round(1000 * y));
      if (color.getX(i) < 0.074) crown++;
      if (color.getX(i) < 0.03 && y > roof + 0.25) deep++;
    }
    expect(roof).toBeGreaterThan(1.72);
    expect(layers.size).toBeGreaterThan(6);
    expect(crown).toBeGreaterThan(40);
    expect(deep).toBeGreaterThan(6);
  } finally {
    geometry.dispose();
  }
});

it('carries the workshop owner color onto the display beside the bay', () => {
  const { geometry } = decodeArtwork(artwork.workshop, undefined, 'workshop');
  try {
    const { position, finish, heraldry } = geometry.attributes;
    let cloth = 0;
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) < 0.54 || position.getY(i) < 0.28 || position.getY(i) > 1.1) continue;
      if (finish.getX(i) === Finish.cloth && heraldry.getX(i) > 0.75) cloth++;
    }
    expect(cloth).toBeGreaterThan(12);
  } finally {
    geometry.dispose();
  }
});

it('keeps plank grain off all five pigments in the forge brick courses', () => {
  const { geometry } = decodeArtwork(artwork.forge, undefined, 'forge');
  try {
    const { finish, color } = geometry.attributes;
    const brick = new Set([0x795141, 0x894d3f, 0x8c5c4a, 0x995d48, 0x855744]);
    const seen = new Set<number>();
    let plank = 0;
    const tint = new Color();
    for (let i = 0; i < color.count; i++) {
      const pigment = tint.fromBufferAttribute(color, i).getHex();
      if (!brick.has(pigment)) continue;
      seen.add(pigment);
      if (finish.getX(i) !== Finish.stone) plank++;
    }
    expect(seen).toEqual(brick);
    expect(plank).toBe(0);
  } finally {
    geometry.dispose();
  }
});
