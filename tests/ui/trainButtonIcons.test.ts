// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { renderMarketButtons, renderResearchButtons, renderTrainButtons } from '../../src/ui/hud/selectionPanel';
import { unitRoleGlyph, unitGlyphRole } from '../../src/ui/hud/icons/unitGlyphs';

// M7 UI-icons (v0.1.72): the command-card "Train X" buttons — previously
// text-only — get an original procedural UNIT glyph before the label, reusing
// the per-role glyph art from the v0.1.44 selection-panel slice. Icons AUGMENT,
// they do not replace: the `data-command="train-<unit>"` hook the click handler
// + browser tests rely on and the "Train <Name>" text are preserved.

describe('renderTrainButtons — command-card unit icons', () => {
  it('prepends the unit role glyph and preserves the data-command hook + label text', () => {
    const html = renderTrainButtons(['villager', 'knight']);

    // The click/handler + browser-test hook is intact.
    expect(html).toContain('data-command="train-villager"');
    expect(html).toContain('data-command="train-knight"');

    // The label text is preserved (in a label span so textContent is unchanged).
    expect(html).toContain('Train Villager');
    expect(html).toContain('Train Knight');
    expect(html).toContain('class="hud-command-label"');

    // The unit glyph for each role is present, carrying the COMMAND-button
    // glyph class so it renders at the same 17px size + currentColor as the
    // Build-button glyphs in the same command card. Regression guard for the
    // v0.1.72 defect, which emitted the 34px accent-coloured *selection* glyph
    // (`hud-selection-unit-glyph`) into the command button — a 2x-oversize icon.
    expect(html).toContain(unitRoleGlyph(unitGlyphRole('villager'), 'hud-command-glyph'));
    expect(html).toContain(unitRoleGlyph(unitGlyphRole('knight'), 'hud-command-glyph'));
    expect(html).toContain('class="hud-command-glyph"');
    expect(html).not.toContain('hud-selection-unit-glyph');

    // A raw text search would find the accessible name on the button
    // itself, before either child. Check both real captions and their order.
    const deck = document.createElement('div');
    deck.innerHTML = html;
    for (const name of ['Villager', 'Knight']) {
      const button = deck.querySelector(`[data-command="train-${name.toLowerCase()}"]`)!;
      const glyph = button.querySelector('svg.hud-command-glyph')!;
      const label = button.querySelector('.hud-command-label')!;
      expect(button.getAttribute('aria-label')).toBe(`Train ${name}`);
      expect(label.textContent).toBe(`Train ${name}`);
      expect(glyph.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('keeps the bridge reason in every affected name and drops it on recovery', () => {
    const deck = document.createElement('div');
    const reason = 'Missing "oak" & <gold>.';
    const blocked = new Map(['train-villager', 'research-feudal-age', 'market-buy-food']
      .map(hook => [hook, reason] as const));
    const render = (reasons: Map<string, string>) => {
      deck.innerHTML = renderTrainButtons(['villager'], reasons)
        + renderResearchButtons(['feudal-age'], reasons.size ? [] : ['feudal-age'], reasons)
        + renderMarketButtons(['buy-food'], reasons);
      return Array.from(deck.querySelectorAll('button'));
    };
    const names = ['Train Villager', 'Research Feudal Age', 'Buy Food'];
    const buttons = render(blocked);
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(names.map(name => `${name}. ${reason}`));
    expect(buttons.every(b => b.dataset.commandReason === reason && b.dataset.tooltip?.includes(reason))).toBe(true);
    expect(deck.querySelector('gold')).toBeNull();
    const ready = render(new Map());
    expect(ready.map(b => b.getAttribute('aria-label'))).toEqual(names);
    expect(ready.every(b => !b.dataset.commandReason && !b.dataset.tooltip?.includes(reason))).toBe(true);
  });

  it('renders nothing for an empty train-option list', () => {
    expect(renderTrainButtons([]).trim()).toBe('');
  });
});
