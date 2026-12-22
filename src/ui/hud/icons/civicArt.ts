// Civilian command tiles. All pieces share a high left key, a dark lip
// below the front edge and an ink contour against the illuminated panel.
import type { ActionType } from '../../../game/simulation/types';
import { bead, broadsword, face, kite, line, pose } from './enamel';

const bell =
  line('M9.4 6V4a2.6 2.6 0 0 1 5.2 0v2', 'ink', 3.3) +
  line('M9.4 6V4a2.6 2.6 0 0 1 5.2 0v2', 'brass', 1.8) +
  line('M9.3 4q0-2 2.7-2.7', 'shine', .9) +
  face('M1.8 18.5Q2.1 17 3.5 15.8 5.4 13.4 5.9 8 6.4 4.2 12 4Q17.6 4.2 18.1 8 18.6 13.4 20.5 15.8 22 17 22.2 18.5 12 22 1.8 18.5Z', 'gilt', 'ink', 1.25) +
  face('M3.5 16Q5.4 13.4 5.9 8 6.4 4.2 12 4L13 4.6Q11.8 11 13.2 17.2Z', 'accent') +
  face('M8.6 5Q6.3 8 6.4 14.9L4 16 6.5 7Z', 'gilt') +
  face('M9.2 5.1Q8.2 8.6 7.7 15.5L10.5 16 11.3 4.8Z', 'shine') +
  face('M11.3 5 14 4.8Q13.3 10.3 15 16.3L10.7 16Z', 'gold') +
  face('M15.2 5.6Q17.2 6.2 17.8 10L19.7 15.6 17.3 16Q15.1 9.9 15.2 5.6Z', 'timber') +
  line('M6 8.2Q12 9.7 18 8.2M4.7 14.2Q12 16 19.4 14.2', 'timber', .85) +
  line('M6.6 7.5Q11.4 8.7 16 7.9M4.6 14.9Q11 16.4 16.2 15.5', 'shine', .85) +
  face('M1.8 18.5Q2 17 3.8 15.4 12 17 20.2 15.4L22.2 18.5Q12 22 1.8 18.5', 'brass') +
  face('M2.1 18Q3.6 15.3 5 15.8L12 16.3 11 19Z', 'gold') +
  face('M1.8 18.5Q11 16.7 22.2 18.5 12 22.9 1.8 18.5Z', 'ink', 'accent', .7) +
  bead(12, 20.1, 2.6, 'timber', 'ink') + bead(11.7, 19.8, 2, 'wood') +
  bead(11.2, 19.2, .9, 'shine') + line('M3.6 17.9 9 17.5', 'text', .9);

export const flag =
  face('M.8 21 3.5 17.9 9.9 17.9 13 21 9 22.6 3.3 22.2Z', 'slate', 'ink', 1.2) +
  face('M1.1 21 3.9 18 9.5 18 7.9 20Z', 'stone') +
  line('M6.3 3V19.6', 'ink', 3.6) + line('M6.3 3V19.6', 'gilt', 2.3) +
  line('M5.8 3V19', 'shine', 1) +
  face('M7.3 4Q11 1.4 15.6 3.7 19 5.3 23 3.2L20.3 8.7 23 13.4Q17.8 15.3 14.8 13.2 11.6 11.3 7.3 13.8Z', 'portrait-dark', 'ink', 1.2) +
  face('M7.4 4Q11 1.4 15.6 3.7L14.8 13.2Q11.6 11.3 7.3 13.8Z', 'enamel') +
  face('M8.2 4 12.8 2.9 11.8 12.1 8 13Z', 'teal') +
  face('M17.1 5.1Q20.3 5.3 23 3.2L20.3 8.7 23 13.4 19.1 14.1Z', 'enamel') +
  line('M7.4 4Q11 1.4 15.6 3.7 19 5.3 22.5 3.5M7.4 13.8Q11.6 11.3 14.8 13.2 17.8 15.3 22 13.6', 'gold', .95) +
  face('M12.2 4.1 15.5 7.9 11.7 11.4 9.6 7.5Z', 'shine', 'gilt', .6) +
  face('M6.3 .6 8.9 3.2 6.3 5.5 3.9 3.2Z', 'gold', 'ink') +
  face('M6.3 .6V5L3.9 3.2Z', 'shine');

const remove = line('M14 14 21.5 21.5M21.5 14 14 21.5', 'ink', 5.5) +
  line('M14 14 21.5 21.5M21.5 14 14 21.5', 'berry', 3.4) +
  line('M14.2 13.4 18.2 17.4 21.2 13.6M13.8 21 17.2 17.7', 'health-low', 1);

export const cottage =
  face('M4 10 12 3 20 10V21H4Z', 'timber', 'ink', 1.35) +
  face('M5 10 12 5 18 10V20H5Z', 'accent') +
  face('M6 11 12 6 18 11 14 10 12 12 10 10Z', 'shine') +
  face('M9 21V15A3 3 0 0 1 15 15V21Z', 'ink', 'timber') +
  face('M1 10 12 1 23 10 21 13 12 5.4 3 13Z', 'wine', 'ink') +
  face('M1 10 12 1 23 10 21 11 12 4 3 11.8Z', 'berry') +
  line('M1.6 9.5 12 1.5 18 6', 'wood', 1.4) +
  line('M4 20.8H20', 'stone', 1.5);

export const buildPages = {
  economic: cottage,
  military: pose('translate(.2 2) scale(.85)', kite) + broadsword,
};

// A thick arrow and a low platform distinguish where a worker is headed.
export const descent =
  face('M9 1H15V8H20L12 16 4 8H9Z', 'gilt', 'ink', 1.3) +
  face('M9 1H15L12 2.6V13L5.6 8.5H9Z', 'shine') +
  face('M12 3 14.2 1.9V9H18L12 14.6Z', 'gold');

const chest =
  face('M2 11H22V21L12 23 2 21Z', 'timber', 'ink', 1.3) +
  face('M2 11H22V14L12 16 2 14Z', 'wood') +
  line('M3 16 12 18 21 16M6 13V21M18 13V21', 'ink', 1.7) +
  line('M6 13V21M18 13V21', 'brass', 1) +
  face('M10 17H14V21H10Z', 'gold', 'ink', .8);

export const cargo = chest + descent;
export const shelter = cottage + pose('translate(9 12) scale(.74)', kite);
export const relic =
  face('M1.5 20 4.2 17.4 3.2 11 7 7 11 11 10 17.4 12.4 20V22H1.5Z', 'gilt', 'ink') +
  face('M4 11 7 8V19H4.5Z', 'shine') +
  line('M7 3V10M4 5H10M2.5 20H11', 'gold', 2.1) +
  bead(7, 14.6, 2, 'berry', 'gold', .8) + pose('translate(6.6 4) scale(.85)', descent);

const gate =
  face('M2 22 3 10 1.3 7V2H5V5H9V2H14V5H18V2H22V7L20.5 10 22 22Z', 'slate', 'ink', 1.25) +
  face('M1.6 2H5V5H9V2H13V8H2Z', 'stone') +
  face('M2 22 3 10H11V22Z', 'stone') +
  line('M2 9H21M3.2 15H20.4M3 19H21', 'portrait-dark') +
  face('M6 22V15A6 6 0 0 1 18 15V22Z', 'ink', 'brass', 1.2);
const pick =
  line('M3.5 20 17 4', 'ink', 4.6) + line('M3.5 20 17 4', 'timber', 3) +
  line('M2.6 19.4 16.3 3.3', 'wood', 1) +
  face('M2 4Q17-2.4 22 15L13 8 8 5Z', 'slate', 'ink', 1.2) +
  face('M2 4Q16-2 22 15L15.5 7 8 4Z', 'stone') +
  line('M4 3.5Q10 1 16 5.8', 'text', 1.2) + line('M11 7.6 14.3 10.4', 'brass', 2) +
  face('M15.8 12 21.8 17.3 15.8 23V20.1H9V15.7H15.8Z', 'leaf', 'ink', 1.3) +
  face('M15.8 12 21.8 17.3 9 18.3V15.7H15.8Z', 'food');

export const civicActions = {
  ungarrison: gate + pose('translate(6 26) rotate(-90) scale(.94)', descent),
  'remove-gather-point': flag + remove,
  'ring-town-bell': bell,
  'back-to-work': pick,
} satisfies Record<ActionType, string>;
