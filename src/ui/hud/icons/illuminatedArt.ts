// Painted studies for the monastery, trade hall and university.
// The dark outline stands apart from the grey-green backing even while
// a technology is locked. All artwork uses the shared 32-unit grid.
import { bead, face, line, pose } from './enamel';

export const book =
  face('M1.2 6Q8 3 16 8 24 3 30.8 6V27Q22 25 16 30 9 25 1.2 27Z', 'wine', 'ink', 1.4) +
  face('M2.5 4Q8 1 16 6 24 1 29.5 4V24Q21 23 16 27 10 23 2.5 24Z', 'brass', 'ink', 1.25) +
  face('M3 4Q8 1 16 6V26Q10 21 3 22Z', 'shine') +
  face('M17 7Q25 3 29.5 4V21Q23 20 17 25Z', 'text') +
  face('M5 7 10 7 10 13 5 12Z', 'berry') +
  line('M12 9 14 10M12 12 14 13M5 16 13 17M5 19 12 20M19 9 26 7M19 12 26 10M19 15 25 13M19 18 26 16', 'timber', 1.15) +
  line('M16 7V26','gilt',1.4) +
  face('M7 19 11 20V30L9 28 7 30Z', 'wine');
export const cross =
  face('M12 1H20L19 9 28 8V16L19 15 21 30H11L13 15 4 16V8L13 9Z', 'gilt', 'ink', 1.5) +
  face('M12 1H20L16 12 4 8 13 9Z M4 8 16 12 13 15 4 16Z M13 15 16 12 16 27 11 30Z', 'gold') +
  face('M16 12 28 8 28 12Z M16 12 19 15 21 30 16 27Z', 'accent') +
  line('M13 2H19M5 9 12 10M12 28 14 16', 'shine', 1.42) +
  face('M10 12 16 6 22 12 16 18Z', 'timber') +
  face('M11 12 16 7 21 12 16 17Z', 'gold') +
  bead(16, 12, 3, 'wine') + bead(15.6, 11.7, 2.2, 'berry') + bead(14.9, 10.9, 1.02, 'shine');

export const mitre =
  face('M8 29 3 12 16 1 29 12 24 29Z', 'brass', 'ink', 1.4) +
  face('M8 28 3 12 16 1 16 28Z', 'shine') +
  face('M10 25 6 13 16 5 26 13 22 25Z', 'wine') +
  face('M10 25 6 13 16 5 16 25Z', 'berry') +
  line('M16 8V24M10.5 14H21.5M8 26H24', 'gold', 2.6) +
  line('M4 12 16 1M8 25H15', 'text', 1.15) +
  bead(16, 26, 2.3, 'teal', 'gilt', 1.2);

export const candle =
  face('M3 24H29L27 28 16 31 5 28Z', 'gilt', 'ink', 1.4) +
  face('M9 25V10H22V25Z', 'brass', 'ink', 1.1) +
  face('M10 10H17V24H10Z', 'shine') +
  face('M9 10 21 9V16L19 14 18 18 16 12 12 14 9 13Z', 'text') +
  face('M16 12Q6 8 18 .7 23 8 16 12Z', 'berry', 'wine', 1.3) +
  face('M16 11Q12 8 17 4L18 9Z', 'gold') +
  line('M4 25 14 27 26 25', 'gold', 2) + line('M4 25 12 26', 'shine', 1.25);

export const flask =
  face('M10.5 2H21.5V6H20V12L29 24 26 29H6L3 24 12 12V6H10.5Z', 'portrait-dark', 'ink', 2) +
  face('M12 5H20V12L29 24 26 29H6L3 24 12 12Z', 'enamel', 'stone', 1.25) +
  face('M13 5H17L15 15 8 25 5 23 13 12Z', 'teal') +
  face('M5 24 10 16Q14 15 17 17T23 17L27 24 25 27H7Z', 'leaf') +
  face('M10 16Q14 15 17 17L11 27H7L5 24Z', 'food') +
  line('M11 3H21','brass',3.5) + line('M11 2H17', 'shine', 1.1) +
  line('M6 22 12.6 13M14 6V10', 'text', 1.6) +
  bead(20.4, 21.5, 1.75, 'food') + bead(16.3, 14.3, 1.42, 'shine');

export const coin =
  bead(16, 16, 14.5, 'timber', 'ink', 1.45) +
  bead(15.2, 15, 13.55, 'gold') +
  bead(15.2, 15, 10.8, 'gilt', 'timber', 1.1) +
  bead(15.5, 15.6, 9.65, 'brass') +
  face('M7 16 15 6 24 16 15 24Z', 'timber') +
  face('M7 15 15 6 23 15 15 23Z', 'gold') +
  face('M7 15 15 6V15Z M15 15 23 15 15 23Z', 'shine') +
  line('M3 12Q5 4 14 2M8 11Q10 7 13 7', 'shine', 1.46) +
  line('M16 29Q26 28 29 18', 'gilt', 1.5);

export const crown =
  face('M4 26 1.5 6 10 12 16 2 22 12 30.5 6 28 26Q16 30 4 26Z', 'gilt', 'ink', 1.5) +
  face('M4.8 22 1.5 6 10 12 16 2 17 21Z', 'gold') +
  face('M5.5 20 4 11 11 16 16 8 21 16 28 11 26.4 20Z', 'wine') +
  face('M5.5 20 4 11 11 16 16 8 16 20Z', 'berry') +
  line('M4 22H28M9 12 16 2 22 12', 'gold', 2.1) +
  line('M3.2 8.8 5 19M11 10 16 3M4 21.6H13', 'shine', 1.42) +
  bead(16, 20, 4.1, 'gold', 'timber') + bead(16, 20, 2.7, 'enamel') +
  bead(15.2, 19.1, 1.45, 'teal') + bead(23.5, 23.6, 1.15, 'gold') + bead(9, 23.6, 1.15, 'shine');

export const ring =
  bead(14, 18, 11.8, 'brass', 'ink', 1.5) + bead(14, 18, 7.8, 'ink', 'gilt') +
  line('M4.6 19Q5 10 11 9', 'shine', 2.55) +
  face('M8 8 16 1 24 8 16 15Z', 'gilt', 'ink', 1.13) +
  face('M10 8 16 3 22 8 16 13Z', 'enamel', 'accent', 1) +
  face('M10 8 16 3V8L19 10 16 13Z', 'teal') + bead(14, 6.4, 1.35, 'text');

export const fire =
  face('M16 30Q1 26 6 10L11 15Q16 9 14 1 24 5 24 16L29 12Q32 28 16 30Z', 'wine', 'ink', 1.45) +
  face('M15 29Q6 28 6 13L12 19Q17 13 16 4 24 11 21 22L27 17Q25 28 15 29Z', 'berry') +
  face('M15 29Q10 27 11 21L15 23 19 14Q24 24 15 29Z', 'gold') +
  face('M15 29 18 21 19 26Z', 'shine');

export const mill =
  face('M7 28 11 10 20 10 25 28Z', 'brass', 'ink', 1.4) +
  face('M8 28 11 10H15L14 28Z', 'shine') +
  face('M5 12 15 2 26 12Z', 'berry', 'ink', 1.3) +
  face('M13 28V22Q16 17 19 22V28Z', 'ink') +
  line('M4 3 27 26M27 3 4 26', 'ink', 5) +
  line('M4 3 27 26M27 3 4 26', 'wood', 3.3) +
  line('M3 3 10 10M21 9 27 3M4 26 10 20M21 20 27 26', 'shine', 2.9) +
  bead(15.4, 14.4, 3.1, 'gold', 'ink');

// Keep two large silhouettes at native tile size. For specialty emblems,
// an ink border separates the foreground's contour from its subject.
export function withMark(picture: string, emblem: string): string {
  return pose('scale(.88)', picture) +
    bead(22.65, 22.65, 9.3, 'ink', 'ink', .45) +
    pose('translate(13.6 13.6) scale(.56)', emblem);
}
