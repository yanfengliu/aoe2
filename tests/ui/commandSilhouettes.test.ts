import { describe, expect, it } from 'vitest';
import { portrait } from '../../src/ui/hud/icons/portrait';
import { actionGlyph } from '../../src/ui/hud/icons/glyphs';
import {
  buildPageGlyph, deliveryGlyph, dropRelicGlyph, gatherPointGlyph, shelterGlyph, stanceGlyph, unitOrderGlyph,
} from '../../src/ui/hud/icons/commandGlyphs';
import { technologyPicture } from '../../src/ui/hud/icons/technologyPicture';

// With the colours and tier dots stripped off, switches and upgrades should still
// have different outlines. A palette change alone cannot pass this check.
const shape = (svg: string) => Array.from(svg.matchAll(/<path d="([^"]+)"/g), m => m[1]).join(' ');

describe('hand-painted command and equipment silhouettes', () => {
  it.each([
    ['forging', 'iron-casting', 'blast-furnace'],
    ['scale-mail-armor', 'chain-mail-armor', 'plate-mail-armor'],
    ['scale-barding-armor', 'chain-barding-armor', 'plate-barding'],
    ['fletching', 'bodkin-arrow', 'bracer'],
    ['padded-archer-armor', 'leather-archer-armor', 'ring-archer-armor'],
    ['feudal-age', 'castle-age', 'imperial-age'],
    ['double-bit-axe', 'bow-saw', 'two-man-saw'],
    ['horse-collar', 'heavy-plow', 'crop-rotation'],
  ])('develops the equipment for %s across all three tiers', (...names) => {
    const drawings = names.map(name => shape(technologyPicture(name)));
    expect(new Set(drawings).size).toBe(3);
  });

  it.each([
    ['gold-mining', 'gold-shaft-mining', 'stone-mining', 'stone-shaft-mining'],
    ['masonry', 'fortified-wall', 'hoardings', 'architecture'],
    ['block-printing', 'illumination', 'atonement', 'redemption'],
    ['careening', 'dry-dock', 'shipwright', 'cannon-galleon-unlock'],
  ])('separates the %s family without depending on colour or tier dots', (...names) => {
    const pictures = names.map(name => technologyPicture(name));
    expect(new Set(pictures.map(shape)).size).toBe(names.length);
    for (const svg of pictures) {
      expect(svg).toContain('var(--hud-ink)');
      expect(new Set(svg.match(/var\(--hud-[a-z-]+\)/g)).size).toBeGreaterThanOrEqual(4);
      expect(svg).not.toMatch(/url\(|<image\b|\bhref=|#[0-9a-f]{3}/i);
    }
  });

  it('distinguishes the two carts even without a wheel count', () => {
    expect(shape(technologyPicture('wheelbarrow'))).not.toBe(shape(technologyPicture('hand-cart')));
  });

  it('uses a recognisable farm hat for training and the world model for an actual worker', () => {
    expect(portrait('villager')).toContain('data-appearance="farmer"');
    expect(portrait('villager', 1)).toContain('data-appearance="matron"');
    expect(portrait('villager', 2)).toContain('data-appearance="villager"');
  });

  it('gives the orders both rim contrast and coloured faces at small sizes', () => {
    const icons = [
      ...(['ungarrison', 'ring-town-bell', 'back-to-work', 'remove-gather-point'] as const)
        .map(name => actionGlyph(name)),
      ...(['aggressive', 'no-attack', 'defensive', 'stand-ground'] as const).map(name => stanceGlyph(name)),
      ...(['patrol', 'unload', 'attack-move', 'attack-ground', 'stop'] as const)
        .map(name => unitOrderGlyph(name, false)),
      buildPageGlyph('economic'), buildPageGlyph('military'), shelterGlyph(),
      deliveryGlyph(false), dropRelicGlyph(), gatherPointGlyph(),
    ];
    expect(new Set(icons.map(shape)).size).toBe(icons.length);
    for (const svg of icons) {
      expect(svg).toContain('var(--hud-ink)');
      expect(new Set(svg.match(/var\(--hud-[a-z-]+\)/g)).size).toBeGreaterThanOrEqual(4);
      expect(svg).not.toMatch(/url\(|<image\b|\bhref=|#[0-9a-f]{3}/i);
    }
  });
});
