import { describe, expect, it } from 'vitest';
import { portraitCrop, portraitYaw } from '../../scripts/foundry/portraitFraming.mjs';

describe('command portraits at their actual camera distance', () => {
  it('leaves breathing room above the crest and ahead of a muzzle', () => {
    const [left, top, side] = portraitCrop([170, 89, 367, 349], { x: 266, y: 181, mounted: true }, 528);
    expect((89 - top) / side).toBeGreaterThanOrEqual(0.039);
    expect((left + side - 367) / side).toBeGreaterThanOrEqual(0.045);
    expect((266 - left) / side).toBeCloseTo(0.31);
  });

  it('keeps a face centred even if the soldier carries a flag or staff on one side', () => {
    const head = { x: 263, y: 223 };
    const [left, top, side] = portraitCrop([180, 128, 370, 350], head, 528);
    expect(left + side / 2).toBeCloseTo(head.x);
    expect(top).toBeLessThan(128);
    expect((head.y - top) / side).toBeLessThan(0.6);
    expect(portraitCrop([64, 128, 307, 350], head, 528)).toEqual([left, top, side, side]);
    expect(() => portraitCrop([24, 45, 100, 232], head, 528)).toThrow('Clipped head');
  });

  it('fits an elephant in full from tusk to tail and banner to ground', () => {
    const [left, top, w, h] = portraitCrop([126, 40, 396, 455], null, 528);
    expect(w).toBe(h);
    expect(left).toBeLessThan(126);
    expect(top).toBeLessThan(40);
    expect(left + w).toBeGreaterThan(396);
    expect(top + h).toBeGreaterThan(455);
  });

  it('presents a different profile for all three stone throwers sharing one model', () => {
    const angles = ['mangonel', 'onager', 'siege-onager'].map(type => portraitYaw(type, -1.053));
    expect(new Set(angles).size).toBe(3);
    expect(portraitYaw('elite-mangudai', 0)).toBe(portraitYaw('mangudai', 0));
  });
});
