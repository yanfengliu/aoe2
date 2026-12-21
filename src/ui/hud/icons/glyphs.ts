// M7 "UI icons" slice 1 (v0.1.39): original, hand-authored procedural
// SVG glyphs for the top-bar resource chips and the build-command
// buttons.
//
// These are 100% ORIGINAL artwork — simple recognizable silhouettes
// hand-drawn as inline `<path>`/`<rect>`/`<circle>` primitives on a 24×24
// viewBox. There is NO copyrighted Age of Empires II icon/sprite, NO
// `url(...)` to an image, NO `<image>` element, NO icon-font: every glyph
// is self-contained markup. Use currentColor for the paint and --hud-solid
// for the recesses between overlapping objects.
//
// Glyphs are decorative: the text label beside/under each glyph carries
// the meaning, so every <svg> is `aria-hidden="true"` and `focusable="false"`.

import type {
  ActionType,
  BuildableBuildingType,
  MarketActionType,
  ResourceKind,
} from '../../../game/simulation/types';

// Resource-chip glyph keys. The four economy resources are the priority;
// pop / age / time get a natural glyph too since they share the top bar.
export type ResourceGlyphKind =
  | 'food'
  | 'wood'
  | 'gold'
  | 'stone'
  | 'pop'
  | 'age'
  | 'time';

// Shared wrapper. `cls` is the hook class the CSS targets for sizing +
// colour; `body` is the hand-authored inner markup. `stroke-width`,
// `stroke-linejoin`, `stroke-linecap` give the chunky readable line that
// holds up at ~16–20px. No `width`/`height` attribute — the CSS sizes the
// element so the glyph scales with the chip/button font.
function svg(cls: string, body: string): string {
  return (
    `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ` +
    `fill="none" stroke="currentColor" stroke-width="1.6" ` +
    `stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
  );
}

// ---- Resource glyphs -------------------------------------------------

// A tied green sheaf.
const FOOD_GLYPH =
  '<g stroke-width="1.3">' +
  '<path d="M4 21 15 10M7 18c-1-4-5-4-5-8 5 0 6 3 5 8Zm0 0c4 1 4 4 9 3-1-4-4-5-9-3Z" fill="currentColor" fill-opacity=".36"/>' +
  '<path d="M10 15C6 14 5 9 6 6c4 1 5 5 4 9Zm3.5-3.5C10 9 10 5.5 11 3c3.5 1.5 3.5 4.5 2.5 8.5ZM10 15c3.5-1 7-1 9 2-3 2-7 1-9-2Zm3.5-3.5c4-1.5 6.5-1 8 1.5-3 2-6 1-8-1.5ZM16 8c0-3 2-5.5 5.5-6C21 6 19 8 16 8Z" fill="currentColor" fill-opacity=".74"/>' +
  '</g>';

// Three logs with their cut ends facing the player.
const WOOD_GLYPH =
  '<g stroke-width="1.4"><path d="M4 12 14 6c4-1 6 4 4 6l-9 6Z" fill="currentColor" fill-opacity=".45"/>' +
  '<path d="m10 14 8-5c4-1 6 5 3 7l-8 5Z" fill="currentColor" fill-opacity=".39"/>' +
  '<path d="m5 11 9-5c4-1 6 4 3 6l-8 5m3-9 7-4m-5 13 6-4"/><g fill="var(--hud-solid)">' +
  '<ellipse cx="5" cy="15.2" rx="3.35" ry="3.8"/><ellipse cx="11.7" cy="17.7" rx="3.45" ry="3.8"/>' +
  '<path d="m6.5 7 8-4.8c4-1.6 7 4 4.5 6.4l-8.5 5.1Z"/></g>' +
  '<path d="m6.5 7 8-4.8c4-1.6 7 4 4.5 6.4l-8.5 5.1Z" fill="currentColor" fill-opacity=".38"/>' +
  '<ellipse cx="8.3" cy="10.3" rx="3.45" ry="3.8" fill="var(--hud-solid)"/>' +
  '<path d="m11 8 5.5-3M8 9.4l.45 1.6m3.2 6 .35 1.5m-7.1-4 .35 1.5"/></g>';

// A stamped coin against a stack of coins.
const GOLD_GLYPH =
  '<g stroke-width="1.5">' +
  '<path d="M3 9v6.7c0 4.8 14 6 14 0V9M3 12c0 5 14 5 14 0" fill="currentColor" fill-opacity=".32"/>' +
  '<ellipse cx="10" cy="9" rx="7" ry="3.5" fill="currentColor" fill-opacity=".45"/>' +
  '<circle cx="15" cy="11.5" r="7.1" fill="var(--hud-solid)"/>' +
  '<circle cx="15" cy="11.5" r="5.8" stroke="none" fill="currentColor" fill-opacity=".32"/>' +
  '<path d="m15 7.5 1.1 3 2.5 1-2.5 1.1-1.1 3-1.1-3-2.5-1.1 2.5-1Z" fill="currentColor" stroke-width=".6"/>' +
  '</g>';

// A split rock with a sunlit top face.
const STONE_GLYPH =
  '<g stroke-width="1.35">' +
  '<path d="M1.5 15 5 7l7-3 5 3 1.6 5.1 3.7 3.6-.9 3.8L13 21l-4-2-5-.5Z" fill="currentColor" fill-opacity=".28"/>' +
  '<path d="m5 7 4 5-5 6.5-2.5-3.5Z" fill="currentColor" fill-opacity=".38"/>' +
  '<path d="M5 7l7-3 5 3-8 5ZM13 14l5.6-1.9 3.7 3.6L16 17Z" fill="currentColor" fill-opacity=".65"/>' +
  '<path d="m13 14-4 5m7-2-3 4m1.5-12-1.5 5"/></g>';

// A windblown pennant.
const AGE_GLYPH =
  '<path d="M5 21V3m0 2c6-5 8 3 16-1l-3 5 3 4c-7 4-12-4-16 1ZM2 21h8" fill="currentColor" fill-opacity=".27"/>' +
  '<path d="M9 6c2.5 0 4 3 8 2" stroke-width="1"/>';

// A house with an arched door.
const POP_GLYPH =
  '<path d="M2 11 12 3l10 8M5 9v11h14V9M9 20v-5a3 3 0 0 1 6 0v5M17 7V4h2v5" fill="currentColor" fill-opacity=".21"/>';

// A clock with quarter marks.
const TIME_GLYPH =
  '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4.5 2M3 12h1.5m15 0H21m-9 7.5V21"/>';

const RESOURCE_GLYPH_BODY: Record<ResourceGlyphKind, string> = {
  food: FOOD_GLYPH,
  wood: WOOD_GLYPH,
  gold: GOLD_GLYPH,
  stone: STONE_GLYPH,
  pop: POP_GLYPH,
  age: AGE_GLYPH,
  time: TIME_GLYPH,
};

// Returns the inline-SVG markup for a top-bar resource chip glyph. The
// `hud-chip-glyph` class is the CSS hook; the glyph is a sibling of the
// `.hud-value` element so the value text stays "200" (the browser tests
// assert exact value text).
export function resourceGlyph(
  kind: ResourceGlyphKind,
  cls: string = 'hud-chip-glyph',
): string {
  return svg(cls, RESOURCE_GLYPH_BODY[kind]);
}

// A gatherable resource NODE → the commodity glyph it yields, for the
// selection-panel badge. Only the four gatherable node kinds map; a Farm is a
// building (it gets its own building glyph), and wildlife (boar/sheep/wolf/
// fish) + relic have no commodity glyph → '' (a later slice gives them art).
const RESOURCE_NODE_GLYPH_KIND: Partial<Record<ResourceKind, ResourceGlyphKind>> = {
  tree: 'wood',
  'gold-mine': 'gold',
  'stone-mine': 'stone',
  'berry-bush': 'food',
};

// Accepts any entity-type string (mirroring `isBuildableBuildingType`) so the
// selection dispatcher can pass a value that TS still widens to include
// non-resource kinds like 'town-center'; a non-gatherable kind returns ''.
export function resourceNodeGlyph(
  kind: string,
  cls: string = 'hud-chip-glyph',
): string {
  const glyphKind = RESOURCE_NODE_GLYPH_KIND[kind as ResourceKind];
  return glyphKind ? resourceGlyph(glyphKind, cls) : '';
}

// Wildlife + relic selection badges (v0.1.78): the remaining non-gatherable
// ResourceKinds. Land animals (sheep/boar/wolf) share a generic PAW glyph (main
// pad + four toe beans) — the badge label carries the species, mirroring the
// single generic research scroll; per-species animal art is a later slice. Fish
// and relic get their own silhouette (a fish body+tail+eye; a radiant
// monstrance disc on a stand).
const PAW_GLYPH_BODY =
  '<path d="M12 13.4c-2.1 0-3.8 1.4-3.8 3 0 1.2 1 1.9 2.1 1.6.55-.14 1.1-.28 1.7-.28s1.15.14 1.7.28c1.1.3 2.1-.4 2.1-1.6 0-1.6-1.7-3-3.8-3z"/>' +
  '<circle cx="7.7" cy="11.6" r="1.3"/>' +
  '<circle cx="10.4" cy="9.5" r="1.3"/>' +
  '<circle cx="13.6" cy="9.5" r="1.3"/>' +
  '<circle cx="16.3" cy="11.6" r="1.3"/>';
const FISH_GLYPH_BODY =
  '<path d="M4 12c0-2.6 2.7-4.4 6-4.4s6 1.8 6 4.4-2.7 4.4-6 4.4S4 14.6 4 12z"/>' +
  '<path d="M16 12l4-3v6z"/>' +
  '<circle cx="7" cy="10.8" r=".9"/>';
const RELIC_GLYPH_BODY =
  '<circle cx="12" cy="8.5" r="3"/>' +
  '<path d="M12 3.2v1.6M5.7 8.5h1.6M16.7 8.5h1.6M7.3 3.8l1.1 1.1M16.7 3.8l-1.1 1.1"/>' +
  '<path d="M12 11.5v3.5M10.3 15h3.4l-.5 3.3h-2.4z"/>' +
  '<path d="M8.5 20h7"/>';

const SELECTION_FAUNA_GLYPH_BODY: Partial<Record<ResourceKind, string>> = {
  sheep: PAW_GLYPH_BODY,
  boar: PAW_GLYPH_BODY,
  deer: PAW_GLYPH_BODY,
  wolf: PAW_GLYPH_BODY,
  fish: FISH_GLYPH_BODY,
  relic: RELIC_GLYPH_BODY,
};

export function selectionExtraGlyph(
  kind: string,
  cls: string = 'hud-chip-glyph',
): string {
  const body = SELECTION_FAUNA_GLYPH_BODY[kind as ResourceKind];
  return body ? svg(cls, body) : '';
}

// ---- Building glyphs -------------------------------------------------

// A pitched-roof house outline.
const HOUSE_GLYPH =
  '<path d="M4 11 12 5l8 6"/>' +
  '<path d="M6 10.5V19h12v-8.5"/>' +
  '<rect x="10.5" y="14" width="3" height="5"/>';

// Town Center: a large keep with a banner on top.
const TOWN_CENTER_GLYPH =
  '<path d="M5 10 12 5l7 5"/>' +
  '<path d="M6.5 9.5V19h11V9.5"/>' +
  '<rect x="10.3" y="13.5" width="3.4" height="5.5"/>' +
  '<path d="M12 5V2.5h3l-1 1.2 1 1.2h-3"/>';

// Mill: a windmill — round body + four sail blades.
const MILL_GLYPH =
  '<path d="M8.5 19h7l-1-8h-5z"/>' +
  '<circle cx="12" cy="10" r="1.2"/>' +
  '<path d="M12 10 6.5 6M12 10l5.5-4M12 10l-4 5.5M12 10l4 5.5"/>';

// Lumber Camp: a felling axe (head + handle) over a small log.
const LUMBER_CAMP_GLYPH =
  '<path d="M6 18 15 6"/>' +
  '<path d="M13 4.5c2-1 4 0 4.5 2.2.4 2-1 3.6-3 3.6-1.2 0-2.3-.7-2.8-1.8z"/>' +
  '<rect x="4" y="16.5" width="9" height="3" rx="1.4"/>';

// Mining Camp: a pickaxe crossed feel — curved head + handle + ore bits.
const MINING_CAMP_GLYPH =
  '<path d="M4.5 8.5c4-2.5 11-2.5 15 0"/>' +
  '<path d="M12 8 11 19"/>' +
  '<circle cx="6" cy="17" r="1"/>' +
  '<circle cx="17.5" cy="16.5" r="1.2"/>';

// Barracks: crossed swords behind a small shield.
const BARRACKS_GLYPH =
  '<path d="M5 5l9 9M5 7V5h2"/>' +
  '<path d="M19 5l-9 9M19 7V5h-2"/>' +
  '<path d="M12 11.5 8.5 13v3.2c0 2 1.6 3.3 3.5 4 1.9-.7 3.5-2 3.5-4V13z"/>';

// Watch Tower: a tall tower with crenellations.
const WATCH_TOWER_GLYPH =
  '<path d="M8 19V8h8v11"/>' +
  '<path d="M7.5 8V5.5h1.6V7h1.6V5.5h1.6V7h1.6V5.5h1.6V8"/>' +
  '<path d="M10.5 19v-4h3v4"/>';

// Bombard Tower: the same crenellated tower with a cannon barrel out of the
// embrasure and a puff of shot leaving it — the Imperial tower that FIRES.
// It shared the Watch Tower's picture until v0.3.187, which was survivable
// while a card carried its name and is not now the card is an icon tile.
const BOMBARD_TOWER_GLYPH =
  '<path d="M8 19V9h8v10"/>' +
  '<path d="M7.5 9V6.5h1.6V8h1.6V6.5h1.6V8h1.6V6.5h1.6V9"/>' +
  '<path d="M15.6 13.4h4.4"/>' +
  '<circle cx="21.2" cy="13.4" r="0.9"/>' +
  '<path d="M10.5 19v-3.4h3V19"/>';

// Stable: a horse head/arch silhouette under a roof.
const STABLE_GLYPH =
  '<path d="M4 10 12 5l8 5"/>' +
  '<path d="M6 9.5V19h12V9.5"/>' +
  '<path d="M9.5 19v-4.5c0-1.6 1.1-2.7 2.5-2.7s2.5 1.1 2.5 2.7V19"/>';

// Archery Range: a bow with a nocked arrow.
const ARCHERY_RANGE_GLYPH =
  '<path d="M7 4c5 2.2 5 13.8 0 16"/>' +
  '<path d="M7 4v16"/>' +
  '<path d="M5 12h13"/>' +
  '<path d="M16 9.5 18.5 12 16 14.5"/>';

// Blacksmith: an anvil.
const BLACKSMITH_GLYPH =
  '<path d="M4 9h11c0 2-1.5 3.2-3.5 3.4"/>' +
  '<path d="M15 9c1.5-1 3-.6 3.5.8"/>' +
  '<path d="M9 12.4 8 16"/>' +
  '<rect x="5.5" y="16" width="8" height="2.6" rx="0.6"/>';

// Market: a stall with a striped awning.
const MARKET_GLYPH =
  '<path d="M4 9l1.5-3.5h13L20 9"/>' +
  '<path d="M4 9c1.3 1.5 3.4 1.5 4.7 0 1.3 1.5 3.3 1.5 4.6 0 1.3 1.5 3.4 1.5 4.7 0"/>' +
  '<path d="M6 10.5V19h12v-8.5"/>';

// Siege Workshop: a catapult / trebuchet arm.
const SIEGE_WORKSHOP_GLYPH =
  '<path d="M4 18l11-9"/>' +
  '<circle cx="16" cy="8" r="1.6"/>' +
  '<path d="M4 18h8"/>' +
  '<path d="M6.5 18l3.5-5"/>' +
  '<circle cx="6.5" cy="18.5" r="1.2"/>' +
  '<circle cx="11.5" cy="18.5" r="1.2"/>';

// Monastery: a chapel with a cross on the roof peak.
const MONASTERY_GLYPH =
  '<path d="M12 3v3"/>' +
  '<path d="M10.5 4.5h3"/>' +
  '<path d="M6 11 12 6.5 18 11"/>' +
  '<path d="M7.5 10.5V19h9v-8.5"/>' +
  '<path d="M10.5 19v-3.5a1.5 1.5 0 0 1 3 0V19"/>';

// University: an open book on a lectern.
const UNIVERSITY_GLYPH =
  '<path d="M4 7.5h6a2 2 0 0 1 2 2v8a2 2 0 0 0-2-2H4z"/>' +
  '<path d="M20 7.5h-6a2 2 0 0 0-2 2v8a2 2 0 0 1 2-2h6z"/>' +
  '<path d="M12 9.5v8"/>' +
  '<path d="M9 19.5h6"/>';

// Dock: a pier over water with a mooring post.
const DOCK_GLYPH =
  '<path d="M3 15h18"/>' +
  '<path d="M7 15v5"/>' +
  '<path d="M17 15v5"/>' +
  '<path d="M12 15V6"/>' +
  '<path d="M12 7h5l-2 2.5L17 12h-5"/>';

// Outpost: a ladder up to a small railed lookout platform on four legs — no
// walls and no arrow slits, so it cannot be mistaken for the Watch Tower.
const OUTPOST_GLYPH =
  '<path d="M8 20l1.6-9M16 20l-1.6-9"/>' +
  '<path d="M9 15h6"/>' +
  '<path d="M7.5 11h9"/>' +
  '<path d="M9 11V8h6v3"/>' +
  '<path d="M12 8V5"/>';

// Fish Trap: stakes in the water with netting slung between them, and a fish.
const FISH_TRAP_GLYPH =
  '<path d="M5 17h14"/>' +
  '<path d="M7 17V9M12 17V8M17 17V9"/>' +
  '<path d="M7 11h10M7 14h10"/>' +
  '<path d="M9.5 20.5c1.5-1.5 4-1.5 5.5 0"/>';

// Castle: a battlemented keep with two towers.
const CASTLE_GLYPH =
  '<path d="M5 19V9l1.6 1V8h1.6v2H10V7h1.5l.5-1 .5 1H14v3h1.2V8h1.6v2L18 9v10z"/>' +
  '<path d="M10.5 19v-3.5h3V19"/>';

// Wonder: a grand domed monument.
const WONDER_GLYPH =
  '<path d="M12 3c2.5 1.5 4 4 4 6H8c0-2 1.5-4.5 4-6z"/>' +
  '<path d="M7 9h10"/>' +
  '<path d="M8 9v10M16 9v10M12 9v10"/>' +
  '<path d="M5.5 19h13"/>';

// Stone Wall: a stacked-block wall segment with battlements.
const STONE_WALL_GLYPH =
  '<path d="M5 9h2.6V7H10v2h4V7h2.4v2H19v9H5z"/>' +
  '<path d="M5 13.5h14"/>' +
  '<path d="M9.5 9v4.5M14.5 9v4.5M7 13.5V18M12 13.5V18M17 13.5V18"/>';

// Palisade Wall: vertical sharpened wooden stakes lashed together.
const PALISADE_WALL_GLYPH =
  '<path d="M7 19V8l1.5-2L10 8v11"/>' +
  '<path d="M11 19V8l1.5-2L14 8v11"/>' +
  '<path d="M15 19V8l1.5-2L18 8v11"/>' +
  '<path d="M6 12.5h13"/>';

// Gate: two posts with a lintel across them and the road running through.
const STONE_GATE_GLYPH =
  '<rect x="4" y="7" width="4" height="12"/>' +
  '<rect x="16" y="7" width="4" height="12"/>' +
  '<path d="M4 7h16"/>' +
  '<path d="M9 19v-5h6v5"/>';

// Palisade Gate: the same opening cut into a timber line.
const PALISADE_GATE_GLYPH =
  '<path d="M5 19V8l1.5-2L8 8v11"/>' +
  '<path d="M16 19V8l1.5-2L19 8v11"/>' +
  '<path d="M5 9h14"/>' +
  '<path d="M10 19v-6h4v6"/>';

// Farm: a tilled field — a bordered plot with furrow rows.
const FARM_GLYPH =
  '<rect x="4" y="6" width="16" height="12" rx="1.5"/>' +
  '<path d="M4 10h16M4 14h16"/>' +
  '<path d="M9 6v12M14 6v12"/>';

const BUILDING_GLYPH_BODY: Record<BuildableBuildingType, string> = {
  'town-center': TOWN_CENTER_GLYPH,
  house: HOUSE_GLYPH,
  mill: MILL_GLYPH,
  'lumber-camp': LUMBER_CAMP_GLYPH,
  'mining-camp': MINING_CAMP_GLYPH,
  barracks: BARRACKS_GLYPH,
  'watch-tower': WATCH_TOWER_GLYPH,
  'bombard-tower': BOMBARD_TOWER_GLYPH,
  stable: STABLE_GLYPH,
  'archery-range': ARCHERY_RANGE_GLYPH,
  blacksmith: BLACKSMITH_GLYPH,
  market: MARKET_GLYPH,
  'siege-workshop': SIEGE_WORKSHOP_GLYPH,
  monastery: MONASTERY_GLYPH,
  university: UNIVERSITY_GLYPH,
  dock: DOCK_GLYPH,
  outpost: OUTPOST_GLYPH,
  'fish-trap': FISH_TRAP_GLYPH,
  castle: CASTLE_GLYPH,
  wonder: WONDER_GLYPH,
  'stone-wall': STONE_WALL_GLYPH,
  'palisade-wall': PALISADE_WALL_GLYPH,
  'stone-gate': STONE_GATE_GLYPH,
  'palisade-gate': PALISADE_GATE_GLYPH,
  farm: FARM_GLYPH,
};

// Returns the inline-SVG markup for a build-command button glyph. The
// `hud-command-glyph` class is the CSS hook; the glyph sits before the
// "Build <Name>" text inside the button (the text label is preserved).
export function buildingGlyph(buildingType: BuildableBuildingType): string {
  return svg('hud-command-glyph', BUILDING_GLYPH_BODY[buildingType]);
}

// Returns the building-glyph markup with a caller-supplied hook class, so
// the selection panel (slice 2) can reuse the SAME 18-type building art
// under its own `hud-selection-unit-glyph` CSS hook without duplicating
// the path data. The build-button path above keeps its own class.
export function buildingGlyphWithClass(
  buildingType: BuildableBuildingType,
  cls: string,
): string {
  return svg(cls, BUILDING_GLYPH_BODY[buildingType]);
}

// Membership test for the buildable building types, keyed off the glyph
// map itself so it can never drift from the set of types that have a
// glyph. Used by the selection-glyph dispatcher to route a building
// entityType to the building glyph. The `unknown`-narrowing keeps it usable
// against the wider `SelectionState['selectedEntityType']` union. Uses
// `Object.hasOwn` (not `in`) so prototype keys like 'constructor'/'toString'
// can never spuriously match and route to non-string garbage markup.
export function isBuildableBuildingType(
  value: unknown,
): value is BuildableBuildingType {
  return typeof value === 'string' && Object.hasOwn(BUILDING_GLYPH_BODY, value);
}

// ---- Command glyphs (non-build/train command buttons) ----------------

// A single generic RESEARCH glyph for the "Research <Name>" command buttons:
// an open book (center spine + two feathered pages) with a small upgrade
// chevron above it — the universal "study / advance" read. One glyph for
// every tech (the button label carries the specific tech name); per-tech or
// per-category research art is a later slice. Defaults to the 17px command
// class so it matches the neighbouring Build/Train glyphs.
const RESEARCH_GLYPH_BODY =
  '<path d="M12 8.4v9.4"/>' +
  '<path d="M12 8.4C9.7 7 6.3 6.8 4 7.6v9.4c2.3-0.8 5.7-0.6 8 0.8"/>' +
  '<path d="M12 8.4c2.3-1.4 5.7-1.6 8-0.8v9.4c-2.3-0.8-5.7-0.6-8 0.8"/>' +
  '<path d="M9.6 5.4 12 3.4l2.4 2"/>';

export function researchGlyph(cls: string = 'hud-command-glyph'): string {
  return svg(cls, RESEARCH_GLYPH_BODY);
}

// The arrow points into the stockpile on a purchase and out on a sale.
const MARKET_ACTION_RESOURCE: Record<MarketActionType, ResourceGlyphKind> = {
  'buy-food': 'food',
  'sell-food': 'food',
  'buy-wood': 'wood',
  'sell-wood': 'wood',
  'buy-stone': 'stone',
  'sell-stone': 'stone',
};

export function marketActionGlyph(
  actionType: MarketActionType,
  cls: string = 'hud-command-glyph',
): string {
  const direction = actionType.startsWith('buy-') ? 'M16 14h3V4h3v10h2l-4 6z' : 'M16 10h3v10h3V10h2l-4-6z';
  return svg(cls,
    '<g transform="translate(-1 3) scale(.74)">' + RESOURCE_GLYPH_BODY[MARKET_ACTION_RESOURCE[actionType]] + '</g>'
    + '<path stroke="none" fill="var(--hud-gold)" d="' + direction + '"/>',
  );
}

// Per-action glyphs for the "action" command buttons. Ungarrison = units
// leaving a building, drawn as an arrow rising out of an open-topped
// container. Exhaustive over `ActionType` so a newly-added action forces a
// glyph here. Defaults to the 17px command class.
const ACTION_GLYPH_BODY: Record<ActionType, string> = {
  ungarrison:
    '<path d="M5 13v6h14v-6"/>' +
    '<path d="M12 16.5V5"/>' +
    '<path d="M8.5 8.5 12 5l3.5 3.5"/>',
  'remove-gather-point':
    '<path d="M5 21V3c5-2 8 3 14 0v8c-6 3-9-2-14 0M14 15l6 6m0-6-6 6"/>',
  // A bell with a clapper: the town alarm.
  'ring-town-bell':
    '<path d="M12 4a5 5 0 0 1 5 5v4l1.5 2.5H5.5L7 13V9a5 5 0 0 1 5-5z"/>' +
    '<circle cx="12" cy="18.5" r="1.4"/>',
  // A curved pick on a long handle, with the return arrow below it.
  'back-to-work':
    '<path d="M4 20 15.7 7.3" stroke-width="2.6"/>' +
    '<path d="M5.3 3.5Q18.8 3 20.5 17 16 7.8 5.3 3.5Z" fill="currentColor"/>' +
    '<path d="M14.5 13.6c4.7 0 5.3 6.1.4 6.1h-4.1m2.3-2.5-2.6 2.5 2.6 2.1"/>',
};

export function actionGlyph(
  actionType: ActionType,
  cls: string = 'hud-command-glyph',
): string {
  return svg(cls, ACTION_GLYPH_BODY[actionType]);
}
