// Workshop and farm tools. A metal edge is cool on the shadow side,
// almost white on the sun side. Timber gets one broad honey-coloured cut.
import { bead, face, line, pose, type Enamel } from './enamel';

const haft = (d: string, glint: string) =>
  line(d, 'ink', 5.4) + line(d, 'timber', 3.7) + line(glint, 'wood', 1.55);

const doubleBlade =
  face('M2 1Q8 6 13 5V12Q7 11 2 16 .3 9 2 1Z', 'slate', 'ink', 1.25) +
  face('M2 1Q8 6 13 5V7L4 9Z', 'stone') +
  face('M2 1Q4 3 5 3.3 3 9 4.8 14L2 16Q.25 9 2 1Z', 'text') +
  line('M5 12 10.4 10', 'enamel', 1.4);
export const axe = pose('rotate(32 16 13)',
  haft('M16 2V28', 'M15.4 2V27') + doubleBlade + pose('translate(32 0) scale(-1 1)', doubleBlade) +
  face('M12 4H20V13H12Z', 'gilt', 'ink', 1.1) +
  face('M12 4H16V13H12Z', 'gold') + bead(16.5, 8.6, 1.7, 'wood', 'timber', .95) +
  line('M14 21H18M14 25H18', 'accent', 1.35));

const teeth = face('M3 19 27 19 26 23 23 22 21 25 18 23 16 25 14 23 11 25 9 23 6 24Z', 'stone', 'ink', .95);
export const frameSaw = pose('rotate(-28 16 16)',
  teeth + line('M4 20H26','text',1.4) +
  line('M4 9H26M15 6 17 12', 'brass', 1.45) +
  haft('M4.5 7 6 20M26 7 24 20M5 14H25', 'M4 7 5.5 19M25 7 23.2 19M6 13.6H25') +
  bead(5.7, 19.2, 1.25, 'gold') + bead(24.2, 19.2, 1.25, 'gold'));

export const crosscut =
  face('M3 21Q15 6 27 4L30 10 27 10 26 14 23 14 22 18 19 17 18 21 15 20 13 24 10 23 8 27Z', 'slate', 'ink', 1.15) +
  face('M3 21Q15 6 27 4L27 8Q15 11 7 24Z', 'stone') +
  line('M4.9 19Q16 6 26.4 5', 'text', 1.25) +
  haft('M2 17 10 29M22 3 30 14', 'M2.4 16.5 10.6 28.4M22.6 2.6 30 13.2') +
  bead(5.1, 21.7, 1.5, 'gold', 'timber') + bead(24.8, 6.9, 1.5, 'gold', 'timber');

export const pick =
  haft('M4 28 22 4', 'M3.2 27.3 21.4 3.6') +
  face('M2 3.4Q23-1 30 24L18 12 9.2 7Z', 'slate', 'ink', 1.55) +
  face('M2 3.4Q23-1 30 24L21 11 11 5.7Z', 'stone') +
  line('M3 3.2Q14 1.9 22 8.6', 'text', 1.45) +
  face('M15 10 19.5 5 24 8.9 19.5 14Z', 'enamel', 'ink', .95) +
  line('M17 8.7 21.2 12', 'brass', 1.9) +
  line('M3.2 23.8 6.8 26.8M6.2 20.5 9.6 23', 'wood', 1.85);

function outcrop(gold: boolean): string {
  const light: Enamel = gold ? 'gold' : 'stone';
  const mid: Enamel = gold ? 'gilt' : 'slate';
  return face('M1 26 5 13 13 3 23 6 30 15 27 27 15 30Z', mid, 'ink', 2.2) +
    face('M5 13 13 3 23 6 12 14Z', gold ? 'shine' : 'text') +
    face('M5 13 12 14 15 30 1 26Z', light) +
    face('M23 6 30 15 21 22 12 14Z', light) +
    face('M15 30 21 22 27 27Z', gold ? 'timber' : 'enamel') +
    (gold ? face('M23 3 26 8 31 9 26 11 24 16 22 11 17 9 21 8Z', 'shine')
      : line('M5 15 13 16 21 13M13 17 14 26', 'enamel', 1.8));
}

const timbering =
  face('M2 28 5 8 14 2 26 4 31 22 27 28Z', 'slate', 'ink', 1.2) +
  face('M5 27 9 12 15 7 23 13 25 28Z', 'ink') +
  haft('M5.5 27 7.7 8M23 8 26 27M4 8H27', 'M5 26 7 8M22.4 8 25.3 27M4 7.4H27') +
  line('M8 16 13 10M17.5 10 24 16', 'wood', 2.3) +
  line('M2 29 11 19M22 29 15 19', 'stone', 1.7) +
  bead(7.7, 8.2, 1.2, 'ink') + bead(23, 8.2, 1.2, 'ink');

export function mining(gold: boolean, deep = false): string {
  return (deep ? timbering : pick) + pose('translate(12 13) scale(.61)', outcrop(gold));
}

export const collar =
  face('M4 23Q0 12 10 3 16-1 22 3 32 12 28 23 25 30 16 30 7 30 4 23Z', 'timber', 'ink', 1.55) +
  face('M5 23Q2 13 11 4 15 2 20 4L17 17 16 28Q9 28 5 23Z', 'wood') +
  face('M10 20Q10 13 14 9 16 7 18 9 22 13 22 20 22 24 16 24 10 24 10 20Z', 'ink', 'gilt', 1.44) +
  line('M7 20Q6 10 13 4M25 20Q26 10 19 4', 'ink', 3.4) +
  line('M7 20Q6 10 13 4M25 20Q26 10 19 4', 'gold', 1.85) +
  bead(6, 19, 2.8, 'gilt', 'ink') + bead(26, 19, 2.8, 'gilt', 'ink') +
  bead(5, 18, 1.2, 'shine') + bead(25, 18, 1.2, 'shine') +
  face('M13 24H19V30H13Z', 'brass', 'timber') + line('M14 25H17', 'shine', 1.1);

export const wheel =
  bead(16, 16, 13.9, 'ink', 'ink') +
  bead(16, 16, 12.7, 'timber', 'slate', 1.6) +
  bead(16, 16, 9.6, 'solid', 'brass', 1.2) +
  line('M16 6V26M6 16H26M9 9 23 23M9 23 23 9', 'timber', 2.75) +
  line('M15.6 6V26M6 15.6H26M9.2 8.5 23 22.3M8.9 22.4 22.4 9', 'wood', 1.24) +
  line('M3.2 16Q4.2 5 14 3M16 3Q21 3 24 6', 'stone', 1.7) +
  bead(16, 16, 4, 'gold', 'ink', 1.12) + bead(16.5, 16.4, 2.1, 'gilt') + bead(15, 15, 1, 'shine');

export const plough =
  pose('translate(15 14) scale(.51)', wheel) +
  haft('M3 6 7 6 16 23M1.8 11H5L10 25M8 16 29 11', 'M3 5.4H7L16 22M2 10.4H5L10 24M8 15.5 29 10.5') +
  face('M5 20 13 24 21 18Q20 28 10 30Z', 'slate', 'ink', 1.32) +
  face('M5 20 13 24 21 18 17 25 9.5 27Z', 'stone') +
  line('M10 27Q17 26 21 20', 'text', 1.4) + bead(10.8, 15.3, 1.36, 'gold');

export const wheat =
  line('M5 29 24 7', 'ink', 3.9) + line('M5 29 24 7', 'gold', 2) +
  face('M9 24Q1 23 4 12 10 17 10 20 6 10 11 6L16 14Q12 7 18 3L21 10Q21 3 30 1 29 9 23 12L30 13Q27 19 19 18L25 20Q21 25 14 22L17 25Q13 28 9 24Z', 'gilt', 'ink', 1.3) +
  face('M8 22 4.5 13 9 18M14 17 11 7 15 12M19 11 18 3 21 8M21 11 25 4 29 2 26 8M17 16 24 13 29 14 25 17M12 21 21 19 24 20 18 22', 'gold') +
  line('M10 24 26 6', 'shine', 1.45);
