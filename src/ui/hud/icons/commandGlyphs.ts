// Small, self-contained illustrations for the command deck.
import type { UnitCardOrder } from '../../../game/simulation/types';
import type { UnitFormation } from '../../../game/simulation/unitFormation';
import type { UnitStance } from '../../../game/simulation/unitStance';
import { buildPages, cargo, flag, relic, shelter } from './civicArt';
import { orders, stances } from './tacticalArt';
import { bead, face } from './enamel';

function svg(cls: string, body: string): string {
  return (
    `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ` +
    `fill="none" stroke="currentColor" stroke-width="1.6" ` +
    `stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
  );
}

export function unitOrderGlyph(order: UnitCardOrder, compact: boolean): string {
  return svg(compact ? 'hud-build-page-glyph' : 'hud-command-glyph', orders[order]);
}

export function stanceGlyph(stance: UnitStance, cls = 'hud-command-glyph'): string {
  return svg(cls, stances[stance]);
}

// An overhead view of the ranks, marching towards the top of the button.
// Preserve open space between files even in the dense line formation.
function rank(y: number, ...files: number[]): string {
  return files.map(x => bead(x, y, 2.2, 'gilt', 'ink', .85) +
    bead(x - .18, y - .42, 1.65, 'gold') + bead(x - .62, y - .9, .86, 'shine')).join('');
}

const FORMATION_GLYPH_BODY: Record<UnitFormation, string> = {
  line: rank(8, 4.5, 9.5, 14.5, 19.5) + rank(15, 4.5, 9.5, 14.5, 19.5),
  staggered: rank(5.5, 4, 12, 20) + rank(12, 8, 16) + rank(18.5, 4, 12, 20),
  box: rank(5, 5, 12, 19) + rank(12, 5, 19) + rank(19, 5, 12, 19)
    + face('M12 8.7 15 12 12 15.3 9 12Z', 'teal', 'ink', .85),
  flank: rank(5, 3, 21) + rank(8.5, 8, 16) + rank(12, 3, 21) + rank(15.5, 8, 16) + rank(19, 3, 21),
};

export function formationGlyph(formation: UnitFormation, cls = 'hud-command-glyph'): string {
  return svg(cls, FORMATION_GLYPH_BODY[formation]);
}

export type BuildPageGlyphKind = keyof typeof buildPages;

export function buildPageGlyph(page: BuildPageGlyphKind, cls = 'hud-build-page-glyph'): string {
  return svg(cls, buildPages[page]);
}

export function gatherPointGlyph(): string {
  return svg('hud-command-glyph', flag);
}

export function shelterGlyph(): string {
  return svg('hud-build-page-glyph', shelter);
}

export function deliveryGlyph(compact: boolean): string {
  return svg(compact ? 'hud-build-page-glyph' : 'hud-command-glyph', cargo);
}

export function dropRelicGlyph(): string {
  return svg('hud-command-glyph', relic);
}
