// Stance and formation glyphs for the command deck's icon buttons (v0.3.187).
//
// Same contract as `glyphs.ts`, which this file extends rather than grows past
// its 500-LOC cap: 100% ORIGINAL hand-authored artwork, drawn as inline
// `<path>`/`<rect>`/`<circle>` primitives on a 24x24 viewBox. NO copyrighted
// Age of Empires II icon or sprite, NO `url(...)`, NO `<image>`, NO icon font,
// NO external href — every glyph is self-contained markup whose only colour is
// `currentColor`, so `hudIcons.css` alone controls the tone.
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
const ORDER_GLYPHS = {
  unload: '<path d="M2 12h13l-3 5H5zM4 12 9 4v8M2 21q3-2 6 0t6 0"/>'
    + '<path d="M12 7h9m-4-4 4 4-4 4" stroke-width="2.2"/><path d="m16 19 3-5h3v5z" fill="currentColor"/>',
  patrol: '<path d="M3 12a9 9 0 0 1 15.9-5.8L21 9m-6 0h6V3M21 12a9 9 0 0 1-15.9 5.8L3 15m6 0H3v6" stroke-width="2"/>'
    + '<circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/>',
  'attack-move': '<path d="M5 19 19 5m-5 0 7-2-2 7-8 7-4-4zM4 12l8 8M3 18l3 3"/>'
    + '<path d="M3 4h5v5M8 4 3 9M15 16h5v5m0-5-5 5" stroke-width="1.8"/>',
  'attack-ground': '<circle cx="12" cy="12" r="7.2"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>'
    + '<circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/>',
  stop: '<path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" stroke-width="1.7"/>'
    + '<rect x="7.5" y="7.5" width="9" height="9" rx="1" fill="currentColor" stroke="none"/>',
} satisfies Record<UnitCardOrder, string>;

export function unitOrderGlyph(order: UnitCardOrder, compact: boolean): string {
  return svg(compact ? 'hud-build-page-glyph' : 'hud-command-glyph', ORDER_GLYPHS[order]);
}

// ---- Stance glyphs ---------------------------------------------------

const STANCE_GLYPH_BODY: Record<UnitStance, string> = {
  // A drawn sword, point up and forward: go and find the fight.
  aggressive:
    '<path d="M20 4 10.4 13.6"/>' +
    '<path d="M15.4 4H20v4.6"/>' +
    '<path d="M7.8 11.4 12.6 16.2"/>' +
    '<path d="M10.4 13.6 6.6 17.4"/>' +
    '<circle cx="5.4" cy="18.6" r="1.4"/>',
  // A heraldic shield: hold what you have, hit back at what reaches you.
  defensive:
    '<path d="M12 3.4 19.2 6v6.2c0 3.9-3 6.6-7.2 8.4-4.2-1.8-7.2-4.5-7.2-8.4V6z"/>' +
    '<path d="M12 4.4v15.4"/>' +
    '<path d="M5 10.4h14"/>',
  // One figure between two brackets: this cell, and no other.
  'stand-ground':
    '<path d="M8 4.6H4.6v14.8H8"/>' +
    '<path d="M16 4.6h3.4v14.8H16"/>' +
    '<circle cx="12" cy="8" r="1.8"/>' +
    '<path d="M12 10.4v6.4"/>',
  // A blade struck through: never start anything.
  'no-attack':
    '<circle cx="12" cy="12" r="8.6"/>' +
    '<path d="M5.9 5.9 18.1 18.1"/>' +
    '<path d="M16.6 7.4 8.4 15.6"/>' +
    '<path d="M13.2 7.4h3.4v3.4"/>',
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
const FORMATION_GLYPH_BODY: Record<UnitFormation, string> = {
  // Two tight ranks across the march.
  line:
    '<circle cx="5" cy="8.6" r="1.5"/><circle cx="9.7" cy="8.6" r="1.5"/>' +
    '<circle cx="14.3" cy="8.6" r="1.5"/><circle cx="19" cy="8.6" r="1.5"/>' +
    '<circle cx="5" cy="15.4" r="1.5"/><circle cx="9.7" cy="15.4" r="1.5"/>' +
    '<circle cx="14.3" cy="15.4" r="1.5"/><circle cx="19" cy="15.4" r="1.5"/>',
  // The same order, offset and spread: no blast covers the group.
  staggered:
    '<circle cx="4.6" cy="6.6" r="1.5"/><circle cx="12" cy="6.6" r="1.5"/>' +
    '<circle cx="19.4" cy="6.6" r="1.5"/>' +
    '<circle cx="8.3" cy="12" r="1.5"/><circle cx="15.7" cy="12" r="1.5"/>' +
    '<circle cx="4.6" cy="17.4" r="1.5"/><circle cx="12" cy="17.4" r="1.5"/>' +
    '<circle cx="19.4" cy="17.4" r="1.5"/>',
  // A closed square with the fragile units inside it.
  box:
    '<rect x="4.2" y="4.2" width="15.6" height="15.6" rx="2.6"/>' +
    '<circle cx="12" cy="12" r="1.8"/>' +
    '<path d="M8.6 4.2v2.2M15.4 4.2v2.2M8.6 19.8v-2.2M15.4 19.8v-2.2"/>' +
    '<path d="M4.2 8.6h2.2M4.2 15.4h2.2M19.8 8.6h-2.2M19.8 15.4h-2.2"/>',
  // Two wings with a gap down the middle to part around what is ahead.
  flank:
    '<circle cx="4.6" cy="7.4" r="1.5"/><circle cx="4.6" cy="12" r="1.5"/>' +
    '<circle cx="4.6" cy="16.6" r="1.5"/>' +
    '<circle cx="9.2" cy="9.7" r="1.5"/><circle cx="9.2" cy="14.3" r="1.5"/>' +
    '<circle cx="19.4" cy="7.4" r="1.5"/><circle cx="19.4" cy="12" r="1.5"/>' +
    '<circle cx="19.4" cy="16.6" r="1.5"/>' +
    '<circle cx="14.8" cy="9.7" r="1.5"/><circle cx="14.8" cy="14.3" r="1.5"/>',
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
    '<path d="M7 18V3m0 1q3-2 7 0t7-1v8q-3 2-7 1t-7 0z" stroke-width="1.8"/>' +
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
