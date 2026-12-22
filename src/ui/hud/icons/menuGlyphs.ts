// Original 24-unit row illustrations. Keep standard play, save, replay
// and power shapes familiar. The gilt edge ties these to the command deck.
import { bead, face, kite, line, pose } from './enamel';

export const GAME_MENU_ICON_KINDS = [
  'resume',
  'save',
  'load',
  'replay',
  'restart',
  'quit',
  'debug',
  'techTree',
  'civilizations',
] as const;

export type GameMenuIconKind = (typeof GAME_MENU_ICON_KINDS)[number];

const play =
  face('M9 6 19 12 9 18Z', 'gold', 'ink', 1.15) +
  face('M9 6 19 12 9 11.5Z', 'shine');
const roundel =
  bead(12, 12, 10.7, 'gilt', 'ink', 1.2) +
  bead(11.75, 11.3, 9.95, 'gold') +
  bead(12, 12, 8.36, 'portrait-dark', 'timber') +
  line('M3.5 9Q6 1 14 2', 'shine', 1.28);
const save =
  face('M3 1.8H17L21.5 6.5V22H3Z', 'enamel', 'ink', 1.3) +
  face('M3 2H7V20L3 22Z', 'teal') +
  face('M7 2H17V9H7Z', 'slate', 'ink') +
  face('M7 2H16V5H7Z', 'stone') +
  line('M14.5 3V7', 'ink', 2.2) +
  face('M6 22V12H18.5V22Z', 'brass', 'ink', 1.1) +
  face('M6 12H18.5L12 22H6Z', 'shine') +
  line('M8 15H16M8 18H13', 'timber', 1.2);
const load =
  face('M2 20V4H9L12 7H21V20Z', 'gilt', 'ink', 1.4) +
  face('M4 18V7L18 3 21 14Z', 'stone', 'ink', 1.1) +
  face('M5 8 18 4 7 14Z', 'text') +
  face('M1.8 20 5 10H23L20 20Z', 'brass', 'ink', 1.4) +
  face('M2 19.7 5 10H23L21.7 13 4.8 14Z', 'gold') +
  line('M5.3 11H15', 'shine', 1.3);
const replay =
  face('M1.4 3.2H22.6V20.8H1.4Z', 'slate', 'ink', 1.3) +
  face('M5.2 4H18.8V20H5.2Z', 'portrait-dark', 'ink', 1.1) +
  line('M3 6V7M3 11.5V12.5M3 17V18M21 6V7M21 11.5V12.5M21 17V18', 'text', 1.95) +
  play;
const restart =
  line('M21 12A9 9 0 1 1 15 3.5', 'ink', 5.4) +
  line('M21 12A9 9 0 1 1 15 3.5', 'gilt', 3.65) +
  line('M21 11.6A9 9 0 1 1 15 3.1', 'gold', 2.5) +
  line('M2.9 11.4Q4 4 11 3', 'shine', 1.45) +
  face('M12 7.6 21.5 9 20.5 .9Z', 'gold', 'ink', 1.14) +
  face('M12 7.6 20.5 .9 18 6.8Z', 'shine');
const quit =
  face('M2 3H15V21H2Z', 'wine', 'ink', 1.4) +
  face('M2 3 10 1V23L2 21Z', 'berry', 'ink', 1) +
  line('M3 20V4L9 2', 'health-low', 1.55) +
  bead(7.5, 12, 1.35, 'shine') +
  face('M12 9.6H17V5L23.5 12 17 19V14.4H12Z', 'berry', 'ink', 1) +
  face('M12 9.6H17V5L23.5 12H12Z', 'health-low');
const debug =
  face('M3 6 10 8 12 1 14 8 21 6 17 12 23 15 16 16 16 23 12 18 8 23 8 16 1 15 7 12Z', 'brass', 'ink', 1.1) +
  bead(12, 12, 7.5, 'enamel', 'stone', 1.55) +
  line('M12 8V16M8 12H16', 'text', 1.8);
const techTree =
  line('M12 5V10H4V18M12 10H20V18M12 10V18', 'ink', 4.1) +
  line('M12 5V10H4V18M12 10H20V18M12 10V18', 'brass', 2.2) +
  face('M12 1 16.5 5 12 9 7.5 5Z', 'gold', 'ink') +
  face('M12 1V8L7.5 5Z', 'shine') +
  [4, 12, 20].map(x => bead(x, 18.5, 3.3, 'enamel', 'ink', 1.2) + bead(x - .62, 17.9, 2.5, 'teal')).join('');
const civilizations = pose('translate(.6 .5) scale(.95)', kite);

const GAME_MENU_ICON_BODY: Record<GameMenuIconKind, string> = {
  resume: roundel + play, save, load, replay, restart, quit, debug, techTree, civilizations,
};

export function gameMenuGlyph(kind: GameMenuIconKind): string {
  return `<svg
    class="hud-menu-item__glyph"
    data-menu-icon="${kind}"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >${GAME_MENU_ICON_BODY[kind]}</svg>`;
}
