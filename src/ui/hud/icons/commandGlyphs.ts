// Stance and formation glyphs for the command deck's icon buttons (v0.3.187).
//
// Same contract as `glyphs.ts`, which this file extends rather than grows past
// its 500-LOC cap: 100% ORIGINAL hand-authored artwork, drawn as inline
// `<path>`/`<rect>`/`<circle>` primitives on a 24x24 viewBox. NO copyrighted
// Age of Empires II icon or sprite, NO `url(...)`, NO `<image>`, NO icon font,
// NO external href — every glyph is self-contained markup coloured by
// `currentColor` and the shared HUD palette.
//
// The glyphs are decorative (`aria-hidden`): the button carries the meaning in
// its `aria-label` and its `data-tooltip`, because these buttons no longer show
// a text label.

import type { UnitCardOrder } from '../../../game/simulation/types';
import type { UnitFormation } from '../../../game/simulation/unitFormation';
import type { UnitStance } from '../../../game/simulation/unitStance';

// Same wrapper as glyphs.ts — chunky strokes that hold up at ~20-26px.
function svg(cls: string, body: string): string {
  return (
    `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ` +
    `fill="none" stroke="currentColor" stroke-width="1.6" ` +
    `stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
  );
}

// A ship at the beach, two turning arrows, a blade on the march, a sight and Stop.
const sword = '<path d="m6 15 2-4 9-8 5-1-1 5-9 9-3 2Z" fill="var(--hud-stone)" stroke="var(--hud-ink)" stroke-width="1"/>' +
  '<path d="M7.5 13.5 18 3l4-1-12 13.5Z" fill="currentColor" stroke="none"/>' +
  '<path d="m8 16-4 4" stroke="var(--hud-wood)" stroke-width="3.3"/>' +
  '<path d="M4.6 11.8 12.3 19.4M2.4 18.8l3 3" stroke="var(--hud-gold)" stroke-width="2.6"/>';

const shield = '<path d="m12 2.3 8.3 3.2v6.3q0 6-8.3 10.1Q3.7 17.8 3.7 11.8V5.5Z" ' +
  'stroke="var(--hud-accent)" fill="var(--hud-enamel)"/>' +
  '<path d="m12 4.3 6.6 2.4V12q-.5 4.7-6.6 7.9Z" fill="var(--hud-ink)" fill-opacity=".48" stroke="none"/>' +
  '<path d="M12 3.2v17.4M4 10h16" stroke-width="2"/>' +
  '<circle cx="12" cy="10" r="2" fill="var(--hud-brass)" stroke="var(--hud-shine)" stroke-width="1"/>';

const ORDER_GLYPHS = {
  unload: '<path d="M2 12h13l-3 5H5zM4 12 9 4v8M2 21q3-2 6 0t6 0"/>'
    + '<path d="M12 7h9m-4-4 4 4-4 4" stroke-width="2.2"/><path d="m16 19 3-5h3v5z" fill="currentColor"/>',
  patrol: '<path d="M3 11A9 9 0 0 1 19 6M21 13A9 9 0 0 1 5 18" stroke-width="2"/>'
    + '<path d="M13 8.5 21 10l-.5-8L17 6ZM11 15.5 3 14l.5 8L7 18Z" fill="var(--hud-accent)" stroke="none"/>'
    + '<path d="m12 8 3.4 4-3.4 4-3.4-4Z" fill="var(--hud-teal)" stroke="none"/>',
  'attack-move': sword +
    '<path d="M3 3h6v6M8 4 3 9M15 16h5v5m0-5-5 5" stroke="var(--hud-accent)" stroke-width="1.7"/>',
  'attack-ground': '<circle cx="12" cy="12" r="7.8" fill="var(--hud-wine)" stroke="var(--hud-brass)"/>'
    + '<circle cx="12" cy="12" r="4.7" stroke-width="1.4"/>'
    + '<path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="2" fill="var(--hud-gold)" stroke="none"/>',
  stop: '<path d="M8 2h8l6 6v8l-6 6H8l-6-6V8Z" stroke="var(--hud-health-low)" fill="var(--hud-wine)" stroke-width="1.5"/>'
    + '<rect x="7.5" y="7.5" width="9" height="9" rx="1" fill="currentColor" stroke="none"/>',
} satisfies Record<UnitCardOrder, string>;

export function unitOrderGlyph(order: UnitCardOrder, compact: boolean): string {
  return svg(compact ? 'hud-build-page-glyph' : 'hud-command-glyph', ORDER_GLYPHS[order]);
}

// ---- Stance glyphs ---------------------------------------------------

const STANCE_GLYPH_BODY: Record<UnitStance, string> = {
  aggressive: sword,
  defensive: shield,
  'stand-ground':
    '<path d="M7 3H3v18h4M17 3h4v18h-4" stroke-width="1.8" stroke="var(--hud-brass)"/>' +
    '<path d="m12 2-3 7 3 3 3-3Z" fill="var(--hud-stone)" stroke-width="1"/>' +
    '<path d="M12 11v9" stroke="var(--hud-wood)" stroke-width="2.6"/>' +
    '<path d="M7 19h10l1.6 2.4H5.4Z" fill="var(--hud-accent)" stroke="none"/>',
  'no-attack':
    '<g transform="translate(4 4) scale(.665)">' + sword + '</g>' +
    '<circle cx="12" cy="12" r="9" stroke="var(--hud-health-low)" stroke-width="2.2"/>' +
    '<path d="M6 6 18 18" stroke="var(--hud-health-low)" stroke-width="2.4"/>',
};

export function stanceGlyph(
  stance: UnitStance,
  cls: string = 'hud-command-glyph',
): string {
  return svg(cls, STANCE_GLYPH_BODY[stance]);
}

// ---- Formation glyphs ------------------------------------------------

// Formations read best as the shape the troops stand in, so each glyph IS the
// arrangement: dots for the units, drawn from the marching direction's point
// of view (up the viewBox).
// Each point is a little brass stud. Keep the rows legible at 20px.
function rank(y: number, ...files: number[]): string {
  return files.map(x => `<circle cx="${x}" cy="${y}" r="1.9" fill="currentColor" stroke="var(--hud-brass)" stroke-width=".6"/>`).join('');
}

const FORMATION_GLYPH_BODY: Record<UnitFormation, string> = {
  line: rank(8, 4.5, 9.5, 14.5, 19.5) + rank(15, 4.5, 9.5, 14.5, 19.5),
  staggered: rank(5.5, 4, 12, 20) + rank(12, 8, 16) + rank(18.5, 4, 12, 20),
  box: rank(5, 5, 12, 19) + rank(12, 5, 19) + rank(19, 5, 12, 19)
    + '<path d="m12 9 2.8 3-2.8 3-2.8-3Z" fill="var(--hud-teal)" stroke="none"/>',
  flank: rank(5, 3, 21) + rank(8.5, 8, 16) + rank(12, 3, 21) + rank(15.5, 8, 16) + rank(19, 3, 21),
};

export function formationGlyph(
  formation: UnitFormation,
  cls: string = 'hud-command-glyph',
): string {
  return svg(cls, FORMATION_GLYPH_BODY[formation]);
}

// ---- Build-page tabs -------------------------------------------------

// The two DE build pages, as the toggle's own icons: a house for Economic, two
// crossed blades for Military. Drawn smaller than a command glyph because they
// sit in the Build heading row beside the group's title.
const BUILD_PAGE_GLYPH_BODY = {
  economic:
    '<path d="M3.6 11 12 4.6l8.4 6.4"/>' +
    '<path d="M5.8 10.4V19h12.4v-8.6"/>' +
    '<path d="M10 19v-4.6h4V19"/>',
  military:
    '<path d="M4.4 19.6 15.6 8.4"/>' +
    '<path d="M12.6 4.4h7v7"/>' +
    '<path d="M19.6 19.6 8.4 8.4"/>' +
    '<path d="M11.4 4.4h-7v7"/>',
} as const;

export type BuildPageGlyphKind = keyof typeof BUILD_PAGE_GLYPH_BODY;

export function buildPageGlyph(
  page: BuildPageGlyphKind,
  cls: string = 'hud-build-page-glyph',
): string {
  return svg(cls, BUILD_PAGE_GLYPH_BODY[page]);
}

// A pennant on a stake, rooted on the tile where units should go.
export function gatherPointGlyph(): string {
  return svg('hud-command-glyph',
    '<path d="M7 18V3m0 1q3-2 7 0t7-1v8q-3 2-7 1t-7 0z" stroke="var(--hud-accent)" fill="var(--hud-enamel)" stroke-width="1.5"/>' +
    '<path d="M4 17c-4 2 0 4 4 4s7-2 3-4M10 6v4l5-2z" fill="currentColor"/>');
}

// A peaked roof sheltering a worker behind a shield.
export function shelterGlyph(): string {
  return svg('hud-build-page-glyph',
    '<path d="M2 10 12 2l10 8M5 8v10h3" stroke-width="2"/>' +
    '<circle cx="10" cy="10" r="2" fill="currentColor"/><path d="M7.6 17v-2a2.5 2.5 0 0 1 3-2"/>' +
    '<path d="M12 12q4 0 5-2 2 2 5 2c0 6-2 8-5 10-3-2-5-4-5-10Zm5 0v7"/>');
}

// A down arrow over an open delivery crate.
export function deliveryGlyph(compact: boolean): string {
  return svg(compact ? 'hud-build-page-glyph' : 'hud-command-glyph',
    '<path d="M12 2v10m-4-4 4 4 4-4" stroke-width="2.2"/>' +
    '<path d="m6 10-3 4h18l-3-4M3 14v7h18v-7M7 14v7m10-7v7"/>' +
    '<path d="M9 16h6v3H9z" fill="currentColor" stroke="none"/>');
}

// A radiant orb and its pedestal with a downward arrow to the ground.
export function dropRelicGlyph(): string {
  return svg('hud-command-glyph',
    '<circle cx="8" cy="9" r="3.3"/><path d="M8 2v1.4M2 9h.8M3.1 4.1l1 1m8.8-1-1 1"/>' +
    '<path d="M8 12.3v4M6 16h4l1 2H5z" fill="currentColor"/>' +
    '<path d="M18 5v12m-3.5-3.5L18 17l3.5-3.5" stroke-width="2.2"/>' +
    '<path d="M3 21h18"/>');
}
