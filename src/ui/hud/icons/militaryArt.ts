// Riding and military studies. Drawn for a 32-unit board.
import { bead, broadsword, face, kite, line, pose } from './enamel';

export const sword = pose('scale(1.3)', broadsword);
export const shield = pose('scale(1.3)', kite);

export const bay =
  face('M6 29Q6 25 15 16L11 14 7 20 2 19 1 15 9 6 9 1 13 5 19 1 19 5 26 4 24 9 30 10 27 14 31 19 28 20 31 29Z', 'timber', 'ink', 1.35) +
  face('M1.8 15 9 6 9.4 1.8 13.5 5Q22 6 25 19L28 28H7L18 14 15 12 9 14 6 19Z', 'wood') +
  face('M7 28 17 15 21 12 18 19 13 24 27 22 28 28Z', 'brass') +
  line('M3 14 8.9 6 11 6M8 26 17 16', 'shine', 1.45) +
  face('M2 15 7 18 6 20 2 19Z', 'ink') +
  line('M12.3 5Q25 7 26 22', 'gilt', 2.15) +
  line('M5 12 9 16M12 9 18 5M11 10 22 14', 'wine', 2.2) +
  line('M9 10 10.7 9', 'ink', 2.25) + bead(13, 10.6, 1.65, 'gold', 'ink', .7) +
  line('M8 27Q17 26 25 18', 'enamel', 3.5) +
  line('M8 26Q17 25 24 18', 'teal', 1.2);

export const bow =
  line('M2 4 6 9 4 28 22 26 28 30', 'text', 1.2) +
  line('M2 4C4 11 8 3 14 8L23 17C28 25 19 25 28 30', 'ink', 5) +
  line('M2 4C4 11 8 3 14 8L23 17C28 25 19 25 28 30', 'gilt', 3.65) +
  line('M2 3.3C4 10 8 2 14 7L24 17Q26 19 24 23', 'gold', 1.8) +
  line('M14 7 22 16', 'wine', 4.2) +
  line('M3 29 24 8', 'ink', 3.8) + line('M3 29 24 8', 'wood', 2.35) +
  face('M19 5 30 1 27 13 24 8Z', 'slate', 'ink', 1.25) +
  face('M19 5 30 1 24 8Z', 'text') +
  face('M1 27 2 19 9 13 8 20Z M5 30 12 23 19 22 13 29Z', 'berry', 'ink', .85) +
  line('M3 22 8 16M11 26 17 24','health-low',1.4);

export const helmet =
  face('M2 17Q2 4 15 2 29 3 29 17L26 30 20 25 21 18 12 18 13 24 7 30Z', 'slate', 'ink', 1.65) +
  face('M3 15Q4 4 15 3L15 15Z M4 18H10L11 24 7 28Z', 'stone') +
  face('M17 3Q24 5 25 14L18 13Z M22 18 27 17 25 26 22 24Z', 'enamel') +
  line('M6 11Q8 6 13 5M6 20 8 25', 'text', 2.1) +
  face('M12 3Q16 0 19 3L18 13 29 14 30 18 18 17 17 26 13 26 13 17 2 18 2 14 13 13Z', 'gilt', 'ink', 1.15) +
  face('M13 3L16 2 16 25 14 25 14 16 3 17 3 14 14 14Z', 'gold') +
  line('M3 14 15 13 28 14M13.6 3 14 10', 'shine', 1.5) +
  bead(15.5, 14.75, 2, 'berry', 'timber', .8);

export const standard =
  line('M6 3V30', 'ink', 5) + line('M6 3V30', 'brass', 3) + line('M5 4V29', 'shine', 1) +
  face('M7 5Q12 1 18 5T30 4L25 14 31 21Q25 26 19 22T7 22Z', 'wine', 'gold', 1.35) +
  face('M7.5 5.5Q14 2 19 6V21Q12 17 7.5 21Z M24 7 29 6 25 13 29 21 25 22Z', 'berry') +
  face('M7.6 5.4Q13 2 19 6L14 8 8 10Z', 'health-low') +
  face('M14 7 16 11 20 13 16 15 14 19 12 15 8 13 12 11Z', 'gold') +
  line('M9 13 12 12 14 8','shine',1.55) + bead(6, 3.3, 2.6, 'gold', 'ink') + bead(5.6, 2.65, 1.14, 'shine');

export const trumpet =
  line('M9 21Q15 33 21 23L20 15', 'ink', 5) +
  line('M9 21Q15 33 21 23L20 15', 'gold', 2.55) +
  face('M2 23 18 11Q22 7 21 3L26 6 31 18Q25 14 18 18L4 26Z', 'gilt', 'ink', 1.3) +
  face('M2 23 17 12Q21 9 21 6L26 13Q22 12 16 16L3 25Z', 'gold') +
  line('M5 21 17 12 20 9', 'shine', 1.7) +
  face('M21 3Q27 3 31 18 25 16 21 3Z', 'timber', 'gold', 1.65) +
  line('M1 21.5 4.5 27', 'brass', 3) + line('M1 21 4 26', 'shine', 1.4) +
  face('M12 20 18 17 23 26 18 25 16 30Z', 'berry', 'gold', .9);

export const target =
  bead(16, 16, 14, 'timber', 'ink', 1.8) + bead(15.1, 15.4, 13, 'berry', 'wood') +
  bead(15, 15.2, 9.6, 'shine', 'wine') + bead(15, 15.2, 6.1, 'berry') +
  bead(15, 15.2, 2.8, 'gold', 'wine') +
  line('M15 15 28 3', 'ink', 3.75) + line('M14.8 14.6 28 2', 'wood', 2.1) +
  face('M19 8V3L25 1 24 5 30 5 26 10 21 10Z', 'teal', 'ink', .86) +
  line('M20 5 24 2M23 9 28 7', 'text', 1.28);
