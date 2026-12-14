import { expect, it } from 'vitest';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { createTreeFields } from '../../src/rendering/foundry/treeShade';
import { AoeDeGround } from '../../src/rendering/voxel/aoeDeGround';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';

const trees: ArtworkId[] = ['oak', 'elm', 'maple', 'birch', 'linden', 'pine', 'fir', 'cedar'];

it.each(trees)('plants the %s on a spreading, branched root collar in all three views', (id) => {
  const form = artwork[id];
  const h = form.size[1];
  const ground = new Set<string>();
  for (const detail of [undefined, form.canopy![1], 'close'] as const) {
    const { geometry } = decodeArtwork(form, detail, id);
    try {
      const { position, finish } = geometry.attributes;
      const contacts = new Set<string>();
      const levels = new Set<number>();
      let trunk = 0,
        bark = 0;
      for (let i = 0; i < position.count; ++i) {
        const y = position.getY(i) / h;
        if (y < 0 || !Number.isFinite(y)) throw Error('Invalid height');
        if (y > 0.12) continue;
        trunk++;
        if (finish.getX(i) === Finish.bark) bark++;
        if (y < 0.0001) contacts.add(position.getX(i) + '/' + position.getZ(i));
        else levels.add(Math.round(1000 * y));
      }
      // Include each fork where it dives back into the soil. The most
      // detailed model can subdivide the shoulders above that contour.
      expect(contacts.size).toBeGreaterThanOrEqual(32);
      if (!detail) for (const point of contacts) ground.add(point);
      else expect(contacts).toEqual(ground);
      expect(bark / trunk).toBeGreaterThan(0.94);
      if (detail === 'close') expect(levels.size).toBeGreaterThanOrEqual(20);
    } finally {
      geometry.dispose();
    }
  }
});

it('varies the silver birch from weathered grey to ivory without solid black panels', () => {
  const form = artwork.birch;
  const { geometry } = decodeArtwork(form, 'close', 'birch');
  try {
    const { position, color } = geometry.attributes;
    const tones = new Set<number>();
    for (let i = 0; i < position.count; i++) {
      const height = position.getY(i) / form.size[1];
      if (height < 0.14 || height > 0.3) continue;
      if (color.getX(i) < 0.18) throw Error('Dark panel on the birch stem');
      tones.add(Math.round(color.getX(i) * 255));
    }
    expect(tones.size).toBeGreaterThan(4);
  } finally {
    geometry.dispose();
  }
});

it.each(['fir', 'pine'] as const)('continues the %s trunk through the first whorl without a step', (id) => {
  const { geometry } = decodeArtwork(artwork[id], undefined, id);
  try {
    const p = geometry.attributes.position;
    // The fir's lowest needles cross both planes. Compare the width
    // of the bark immediately above and below the join.
    const width = (t: number) => {
      const xs: number[] = [];
      const y = artwork[id].size[1] * t;
      const ix = geometry.index!;
      for (let i = 0; i < ix.count; i += 3)
        for (let k = 0; k < 3; ++k) {
          const a = ix.getX(i + k),
            b = ix.getX(i + ((k + 1) % 3));
          if (geometry.attributes.finish.getX(a) === Finish.bark && p.getY(a) <= y && p.getY(b) > y) {
            const x = p.getX(a) + ((p.getX(b) - p.getX(a)) * (y - p.getY(a))) / (p.getY(b) - p.getY(a));
            if (Math.abs(x) < 0.055 * artwork[id].size[1]) xs.push(x);
          }
        }
      return (Math.max(...xs) - Math.min(...xs)) / artwork[id].size[1];
    };
    const diameter = width(0.26);
    expect(diameter).toBeGreaterThan(0.04);
    expect(Math.abs(diameter - width(0.274))).toBeLessThan(0.008);
  } finally {
    geometry.dispose();
  }
});

it('keeps the root sampler on the presented ground through a map swap and rollback', () => {
  const fields = createTreeFields();
  const ground = new AoeDeGround(undefined, fields);
  try {
    const load = (size: number) => {
      const cells = new Uint8Array(size * size * 4);
      ground.update({ width: size, height: size, cells, fields: cells.slice() }, 0);
    };
    load(7);
    const presented = fields.mask.value;
    expect(presented?.image.width).toBe(7);
    const swap = ground.beginUpdate();
    load(16);
    expect(fields.mask.value?.image.width).toBe(16);
    swap.rollback();
    expect(fields.mask.value).toBe(presented);
    ground.setTier('single-sample');
    expect(fields.singleSample.value).toBe(true);
    ground.setTier('blend');
    expect(fields.singleSample.value).toBe(false);
  } finally {
    ground.dispose();
  }
  expect(fields.mask.value).toBeNull();
});
