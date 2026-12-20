import { describe, expect, it } from 'vitest';

import { marketActionGlyph } from '../../src/ui/hud/icons/glyphs';
import { renderMarketButtons } from '../../src/ui/hud/selectionPanel';

describe('renderMarketButtons — command-card market icons', () => {
  it('prepends the commodity glyph and preserves the hook + label text', () => {
    const html = renderMarketButtons(['buy-food', 'sell-wood']);

    // The click/handler + browser-test hooks are intact.
    expect(html).toContain('data-command="market-buy-food"');
    expect(html).toContain('data-command="market-sell-wood"');

    // The label text is preserved in a label span (textContent unchanged).
    expect(html).toContain('class="hud-command-label"');
    expect(html).toContain('Buy Food');
    expect(html).toContain('Sell Wood');

    // The commodity glyph is present, at the 17px command size (not the chip
    // or selection size), and differs by commodity (food body ≠ wood body).
    expect(html).toContain(marketActionGlyph('buy-food'));
    expect(html).toContain(marketActionGlyph('sell-wood'));
    expect(marketActionGlyph('buy-food')).not.toBe(marketActionGlyph('sell-wood'));
    expect(html).toContain('class="hud-command-glyph"');
    expect(html).not.toContain('hud-chip-glyph');

    expect(marketActionGlyph('buy-food')).not.toBe(marketActionGlyph('sell-food'));

    // The glyph precedes the label (augment-before pattern). Anchor on the
    // unique label-class marker, not the "Buy Food" text (which also appears
    // in the earlier data-tooltip attribute).
    const fb = html.slice(html.indexOf('data-command="market-buy-food"'));
    expect(fb.indexOf('<svg')).toBeLessThan(fb.indexOf('hud-command-label'));
  });

  it('renders nothing for an empty market-option list', () => {
    expect(renderMarketButtons([]).trim()).toBe('');
  });
});
