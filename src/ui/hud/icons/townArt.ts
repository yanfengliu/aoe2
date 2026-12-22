// Technologies that appear beside the bell and flag in the Town Center.
// Establish the silhouette with a few large lit planes before adding seams.
import { bead, face, line, pose } from './enamel';

const wheel =
  bead(0, 0, 6.45, 'timber', 'ink', 1.4) +
  bead(0, 0, 4.75, 'solid', 'wood', 1) +
  line('M0-5V5M-4.4-2.5 4.4 2.5M-4.4 2.5 4.4-2.5', 'brass', 1.35) +
  bead(0, 0, 2, 'gold', 'gilt') +
  line('M-5.8 0A5.8 5.8 0 0 1 .7-5.8', 'stone', 1.2);

export const barrow =
  face('M7 14 10 6 15 7 18 4 24 6 27 15Z', 'leaf', 'ink', 1.4) +
  face('M9 13 11 7 15 8 17 6 21 7 18 13Z', 'food') +
  bead(22, 9, 3.2, 'berry', 'wine') + bead(21, 8, .95, 'shine') +
  line('M5 11 11 20 25 21 12 26 10 20', 'ink', 3.8) +
  line('M5 11 11 20 25 21 12 26 10 20', 'brass', 1.8) +
  face('M6 11 28 9 23.5 19 11 20Z', 'timber', 'ink', 1.25) +
  face('M6.2 11 25 10 22 13 9 15Z', 'wood') +
  line('M1.8 7 5 8 10 18M13 11 15 18M22 10 20 17', 'brass', 2) +
  line('M2 6.7 5 7.8 6.5 10 23 9', 'shine', 1.2) +
  pose('translate(23.5 22.6)', wheel);

export const wagon =
  face('M6 9 9 4 13 2 19 2 25 5 28 10 26 17H7Z', 'brass', 'ink', 1.4) +
  face('M6 10Q9-2 23 4L21 9 7 12Z', 'shine') +
  line('M11 10 13 3M19 10 20 3', 'timber', 1.7) +
  line('M2 23 8 17H27', 'ink', 4.1) +
  line('M2 23 8 17H27', 'wood', 2) +
  face('M5 9H30L28 19H8Z', 'timber', 'ink', 1.3) +
  face('M5.2 9H29.8L29 12H6Z', 'wood') +
  line('M7 9H29', 'accent', 1.45) +
  line('M10 10 11 18M18 10V18M26 10 25 18', 'ink', 1.6) +
  pose('translate(10.9 22.5) scale(.91)', wheel) + pose('translate(24.4 22.5)', wheel);

export const loom =
  face('M5 2H27V29H5Z', 'timber', 'ink', 1.5) +
  face('M7 6H25V25H7Z', 'wine', 'ink', 1.1) +
  face('M7 7H24V16L7 19Z', 'berry') +
  line('M9 5V18M13.7 6V15M18.3 6V15M23 5V18', 'shine', 1.85) +
  face('M7 15 16 12 25 15V25H7Z', 'enamel', 'portrait-dark', .9) +
  face('M10 17 16 13 22 17 16 22Z', 'accent') +
  face('M13.2 17 16 15 19 17 16 19.3Z', 'wine') +
  line('M8 22H24', 'teal', 1.4) +
  line('M4 4H28M4 27H28', 'ink', 5.5) +
  line('M4 4H28M4 27H28', 'gilt', 3.6) +
  line('M4 3.3H26M4 26.1H24', 'gold', 1.9) +
  line('M4 2.9H13M5 25.5H11', 'shine', 1) +
  face('M4 22 23 11 30 10 26 15 11 22Z', 'wood', 'ink', 1.1) +
  line('M7 21 21 13', 'shine', 1.15);

export const watch =
  face('M1 16Q15-6 31 16 16 38 1 16Z', 'slate', 'ink', 1.5) +
  face('M2 15.7Q14 .5 30 15.8 15 28 2 15.7Z', 'text') +
  bead(16, 15.9, 8.3, 'enamel', 'ink', 1.35) +
  face('M9 18Q17 21 23 18 17 28 9 18Z', 'teal') +
  bead(16.5, 15.4, 4.8, 'ink') + bead(13.6, 12, 2.4, 'text') +
  line('M1.6 14Q16-5 30.4 14', 'accent', 1.45) +
  line('M5 9.8Q10 5 16 4.7', 'shine', 1.3);

export const watchtower =
  face('M6 28 9 13 5 10V3H11V7H14V3H19V7H22V3H28V10L24 13 27 28Z', 'slate', 'ink', 1.5) +
  face('M5.3 3H11V7H14V3H17V12L8 11 5.3 10Z M9 13H17V28H6Z', 'stone') +
  face('M17 13H23L25 28H17Z', 'enamel') +
  line('M7 12H25M8 17H24M7 23H25M12 17V22M21 17V22', 'portrait-dark', 1) +
  line('M5 10H27M8 27H22', 'brass', 2) +
  face('M13.7 28V21Q16.4 16 19 21V28Z', 'ink') +
  line('M6 4V10H15M9.5 14 8.6 20', 'text', 1.5);

const advance =
  face('M17 30V19H12L21.4 8 31 19H26V30Z', 'gilt', 'ink', 2.4) +
  face('M12 19 21.4 8V28H17V19Z', 'gold') +
  face('M12 19 21.4 8 17 19Z', 'shine') +
  line('M21.4 8 31 19H26V29', 'accent', 1.1);
const house =
  face('M3 28V13L12 6 21 13V28Z', 'timber', 'ink', 1.2) +
  face('M4 13 10 8 15 13V27H4Z', 'accent') +
  face('M1 12 11 2 21 11 19 15 11 8 3 16Z', 'wine', 'ink', 1.4) +
  face('M1 12 11 2 21 11 19 12 11 6 3 14Z', 'berry') +
  line('M2 11 11 2', 'wood', 1.7) + face('M7 28V20Q10 15 13 20V28Z', 'ink');
const bastion = pose('translate(-3 0)', watchtower);
const diadem =
  face('M1 2 7 6 12 1 17 6 24 2 21 12H3Z', 'gilt', 'ink', 1.4) +
  face('M1 2 7 6 12 1 17 6 24 2 20 9H4Z', 'gold') +
  line('M4 11H20M5 5 7 7 12 2', 'shine', 1.1) +
  bead(12, 7, 2.4, 'berry', 'wine', .95) + bead(11.5, 6.3, .9, 'shine');

export const ages = [house + advance, bastion + advance, bastion + diadem + advance] as const;
