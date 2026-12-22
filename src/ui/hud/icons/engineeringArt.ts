// A brick face, a projecting parapet and a merchant hull. The broad light
// facets are still visible when used as an emblem on the neighbouring tile.
import { bead, face, line } from './enamel';

export const masonry =
  face('M2 5H9V11H13V5H20V11H24V5H30V28H2Z', 'slate', 'ink', 1.75) +
  face('M2 5H9V11H13V5H20V11H24V5H30V15H2Z M2 16H9V21H2Z M10 16H20V21H10Z M2 22H14V28H2Z', 'stone') +
  line('M2 6H8M13 6H19M24 6H29M3 11H12M20 11H23M3 16H8M10 16H19M3 22H14', 'text', 1.6) +
  line('M2 15H30M2 21H30M9 16V21M20 15V21M15 21V28M9 5V11M20 5V11', 'ink', 1.15) +
  face('M24 5H30V28H22V21H24V15H23V11H24Z', 'enamel') +
  line('M24 5H30M24 15H29M23 22H29', 'teal', 1.6) +
  line('M24 5H29', 'stone', 1.6);

export const battlements =
  face('M5 12H26V29H5Z', 'slate', 'ink', 1.3) +
  face('M6 15H17V29H6Z', 'stone') +
  line('M6 21H13M17 21H26M9 21V26M21 21V26M6 26H11M20 26H26','enamel',1.2) +
  face('M11 30V22Q16 12 21 22V30H17V23Q16 21 15 23V30Z', 'ink', 'wood', 1.2) +
  face('M2 3H8V8H13V3H19V8H24V3H30V13L25 17H7L2 13Z', 'enamel', 'ink', 1.6) +
  face('M2 3H8V8H13V3H19V8H24V3H30V12H2Z', 'stone') +
  line('M2 4H7M13 4H18M24 4H29M3 9H12M19 9H23', 'text', 1.75) +
  line('M3 13H29', 'brass', 3.4) + line('M3 12H29', 'gold', 1.45) +
  bead(7, 13.2, 1.4, 'ink') + bead(25, 13.2, 1.4, 'ink');

const mast = line('M16 2V22', 'timber', 3.4) + line('M15.4 2V22', 'wood', 1.7) +
  face('M16 1 26 3.5 16 6Z', 'berry', 'ink', .8);
const sail =
  face('M14 3Q5 10 2 17L14 15Z', 'stone', 'ink', 1.15) +
  face('M14 4Q9 12 10 15L3 16Z', 'text') +
  face('M18 5Q25 7 30 16Q22 18 17 15Z', 'wine', 'ink', 1.15) +
  face('M18 5Q22 8 24 16H18Z', 'berry') +
  face('M18 6 20 10 19 15 18 13Z', 'health-low') +
  line('M11 10 11.5 14M9 12 13 12M19 14 26 14','gilt',1.25);
const hull =
  face('M1 17Q14 22 31 14L26 25Q15 29 6 25Z', 'timber', 'ink', 1.55) +
  face('M2 18Q14 23 30 15L28 20 15 24 5 23Z', 'wood') +
  line('M2 17Q16 22 30 14.5', 'gold', 1.84) + line('M2 17 9 18.4M22 17.4 30 14.4', 'shine', 1.1) +
  line('M8 24Q18 26 26 21', 'brass', 1.45) +
  bead(8, 21.5, 1.27, 'ink') + bead(14.1, 22, 1.27, 'ink') + bead(20, 21, 1.27, 'ink') +
  line('M2 27Q7 25 12 27T22 27Q27 25 30 27M8 30H16', 'enamel', 2.7) +
  line('M2 26Q7 24 12 26T22 26Q27 24 30 26', 'teal', 1.36);
export const ship = mast + sail + hull;

export const bombard =
  line('M4 24 21 8', 'ink', 11) +
  line('M4 24 21 8', 'slate', 8.8) +
  line('M3 21 20 6', 'stone', 2.6) +
  line('M6 18 11 24M11 13 16 19M14 10 19 16', 'timber', 3.3) +
  line('M5.8 17.6 10.5 22M11 13 16 18M14 10 19 15', 'gold', 1.42) +
  face('M2 24 16 20 24 27 27 30 4 30Z', 'timber', 'ink') +
  line('M3 24 16 21 23 27', 'wood', 2.15) +
  bead(22.8, 8.85, 7.5, 'slate', 'ink', 1.4) +
  bead(23.4, 8.1, 6.7, 'stone') + bead(23.8, 7.8, 4.65, 'ink', 'enamel', .95) +
  line('M17.9 6Q18 2 24 2.1', 'text', 1.9) +
  bead(12, 24.5, 6.44, 'brass', 'ink', 1.5) + bead(12, 24, 4.55, 'timber', 'wood', 1.35) +
  line('M8 20 16 28M8 28 16 20', 'wood', 1.6) + bead(12, 24.2, 2.1, 'gold', 'ink', .75);
