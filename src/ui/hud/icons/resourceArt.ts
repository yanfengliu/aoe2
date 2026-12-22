export type ResourceGlyphKind =
  | 'food'
  | 'wood'
  | 'gold'
  | 'stone'
  | 'pop'
  | 'age'
  | 'time';

// The green sprig, rolled bark and split faces all keep a light edge
// against the dark panel. One set of drawings also works at badge size.
const FOOD_GLYPH =
  '<g stroke="var(--hud-ink)" stroke-width=".7">' +
  '<path d="M12 10C9 9 5 8 3 2c6-1 10 2 9 8ZM12 9C13 3 18 1 22 2c-1 6-5 9-10 7Z" fill="currentColor"/>' +
  '<path d="M11 9C10 4 13 1 15 1c1 3 0 6-4 8ZM9 12C4 14 1 11 1 7c4-1 7 1 8 5Z" fill="var(--hud-leaf)"/>' +
  '<path d="m5 3 6 6 8-5" stroke="var(--hud-ink)" opacity=".48" fill="none"/>' +
  '<g fill="var(--hud-berry)"><circle cx="9" cy="12" r="4.6"/><circle cx="17" cy="12" r="4.8"/>' +
  '<circle cx="6.8" cy="17" r="4.2"/><circle cx="15" cy="17.8" r="5"/></g></g>' +
  '<path d="M3 17q4 4 7-1l1 3q6 3 9-2c-1 7-9 7-10 2-2 3-6 2-7-2" fill="var(--hud-wine)" stroke="none"/>' +
  '<path d="M6.6 11q.6-1.7 2.4-1.6m5.4 2q.6-2 2.5-2.1M4.4 16.7q.2-1.6 2-1.9m5.8 2.8q.4-2.2 2.8-2.5" ' +
    'stroke="var(--hud-shine)" stroke-width="1.4"/>';

function log(x: number, y: number): string {
  return `<g transform="translate(${x} ${y})" stroke="var(--hud-ink)" stroke-width=".8">
    <path d="M-1.8-3.2 6.8-8C11-10 15-3 11-.8L1.7 3.4Z" fill="var(--hud-timber)"/>
    <path d="m0-2 8.4-5M3 .3l7-3.6" stroke="currentColor" stroke-width="1.3"/>
    <ellipse rx="3.6" ry="4" fill="currentColor"/>
    <path d="M-2-1q2-3 3 0t-2 2" stroke="var(--hud-timber)"/>
    <path d="M-2.4-1.7q.8-1.8 3.3-1.4" stroke="var(--hud-shine)"/>
  </g>`;
}

const WOOD_GLYPH = log(4.6, 15.5) + log(10.5, 18.8) + log(8, 10);

const GOLD_GLYPH =
  '<g stroke="var(--hud-ink)" stroke-width=".7">' +
  '<path d="M1 9h13v9c0 4-13 4-13 0Z" fill="var(--hud-gilt)"/>' +
  '<path d="M1.7 11.6q4.8 2.7 11.7 0M1.7 15q5 2.8 11.7 0M1.7 18.1q5 2.7 11.7 0" stroke="currentColor" stroke-width="1.4"/>' +
  '<ellipse cx="7.5" cy="8.7" rx="6.5" ry="3.2" fill="currentColor"/>' +
  '<circle cx="15" cy="12.6" r="8" fill="currentColor"/>' +
  '<circle cx="15" cy="12.6" r="5.9" stroke="var(--hud-gilt)" stroke-width="1.2" fill="var(--hud-gilt)" fill-opacity=".56"/>' +
  '<path d="m15 8 1.3 3.3 3 1.3-3 1.3L15 17l-1.3-3.1-3-1.3 3-1.3Z" fill="var(--hud-shine)" stroke="none"/></g>' +
  '<path d="M3 8.1q1.5-1.5 5-1.4m8.5-.8q4 1 5 5" stroke="var(--hud-shine)" stroke-width="1.3"/>';

const STONE_GLYPH =
  '<g fill="currentColor" stroke="var(--hud-ink)" stroke-width=".65">' +
  '<path d="m2 12 3-6 7.6-2.7L19 7l.8 6-8 6-9-2Z"/>' +
  '<path d="m2 12 3-6 5.3 4-.8 6-7 1Z" fill="var(--hud-slate)"/>' +
  '<path d="m10.3 10 8.6-3-.2 7-8.7 4Z" fill="var(--hud-ink)" fill-opacity=".52"/>' +
  '<path d="m1 17 4-4 6 1 1.6 5.4-6 1-4.8-1Zm9.7.2 3-4.1 5.7-1.4 3.3 4.2-.8 4-8 2Z"/>' +
  '<path d="M2 19 6 17l5-3-2 6Zm8.7-1.8 3-4 4.3 3-4.1 5.5Z" fill="var(--hud-slate)"/>' +
  '<path d="m18 16.2 4.7-.3-.8 4-8 2Z" fill="var(--hud-ink)" fill-opacity=".45"/></g>' +
  '<path d="M6 6.4 12.5 4m1.8 9.7 4.7-1.2" stroke="var(--hud-shine)" stroke-width="1.4"/>';

const AGE_GLYPH =
  '<path d="M5 22V4" stroke="var(--hud-brass)" stroke-width="2.3"/>' +
  '<path d="M6 5c5-5 9 3 16-1l-3.4 5.5 3.4 4.2c-7 3.1-10.8-4.7-16-.5Z" fill="var(--hud-enamel)" stroke="var(--hud-accent)" stroke-width="1.3"/>' +
  '<path d="m10 6.2 1 1.9 2 .9-2 .7-1 1.8-1-2-1.5-1 1.5-.6Z" fill="var(--hud-text)" stroke="none"/>' +
  '<circle cx="5" cy="3" r="1.4" fill="var(--hud-accent)" stroke="var(--hud-shine)" stroke-width=".7"/>';

const POP_GLYPH =
  '<path d="M4 10.6 12 4l8 6.6V21H4Z" fill="var(--hud-stone)" stroke="var(--hud-ink)"/>' +
  '<path d="M4 10.6 12 4v16H4Z" fill="var(--hud-slate)" stroke="none"/>' +
  '<path d="M9 21v-5a3 3 0 0 1 6 0v5" fill="var(--hud-ink)" stroke="var(--hud-timber)"/>' +
  '<path d="M1 11 12 1.8 23 11l-1.8 2L12 6l-9.2 7Z" fill="var(--hud-timber)" stroke="var(--hud-wood)" stroke-width="1.3"/>';

const TIME_GLYPH =
  '<circle cx="12" cy="12" r="9.7" stroke="var(--hud-brass)" fill="var(--hud-ink)"/>' +
  '<path d="M12 6v6l4 2.5" stroke="var(--hud-shine)" stroke-width="2"/>' +
  '<path d="M3 12h1.4M19.6 12H21M12 19.6V21" stroke="var(--hud-accent)"/>';

export const RESOURCE_GLYPH_BODY: Record<ResourceGlyphKind, string> = {
  food: FOOD_GLYPH,
  wood: WOOD_GLYPH,
  gold: GOLD_GLYPH,
  stone: STONE_GLYPH,
  pop: POP_GLYPH,
  age: AGE_GLYPH,
  time: TIME_GLYPH,
};
