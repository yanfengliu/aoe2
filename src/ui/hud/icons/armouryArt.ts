// Original 32-unit equipment drawings. A tier changes the actual cut of the
// metal, the silhouette and the insignia. The small lower studs add a count
// even when the command is dim or the player has difficulty seeing colour.
import { bead, broadsword, face, line, pose } from './enamel';

type Tier = 1 | 2 | 3;

function rank(body: string, n: Tier): string {
  const finish = n === 1 ? 'wood' : n === 2 ? 'stone' : 'gold';
  let studs = '';
  for (let i = 0; i < n; i++) {
    const x = 16 + (i - (n - 1) / 2) * 5.7;
    studs += bead(x, 29.25, 2.12, finish, 'ink', 1.15) + bead(x - .46, 28.63, .84, 'shine');
  }
  return body + studs;
}

// Forging, iron casting, blast furnace. Progress from a short leaf blade
// through a fuller and swept guard to a firelit sword with a gilded collar.
const forged =
  face('M9 20 14 12Q17 6 28 3 26 13 20 17L12 23Z', 'timber', 'ink', 1.5) +
  face('M9 20 14 12Q17 6 28 3L11 21.5Z', 'wood') +
  face('M9 20 14 12Q17 6 28 3L17 11 11 19Z', 'shine') +
  line('M15 20 23 14', 'accent', 1.1) +
  line('M11 20 4 27', 'ink', 5) + line('M11 20 4 27', 'timber', 3) +
  line('M8 21 10 23M6 23 8 25', 'wood', 1.15) +
  line('M5 15 16 26', 'ink', 4.4) + line('M5 15 16 26', 'brass', 2.4) +
  line('M5.9 15 12 21', 'shine', 1.1) + bead(4, 27, 2.4, 'brass', 'ink');
const castBlade = pose('translate(.8 -.05) scale(1.22)', broadsword) +
  line('M13.4 15.4 24.5 4.6', 'enamel', 1.25);
const flame =
  face('M9 18Q1 16 5 8L8 11Q5 6 10 1 11 8 15 8L17 5 18 14 24 13 23 10Q31 15 23 23 23 19 17 21Z', 'wine', 'ink', 1.25) +
  face('M9 17Q5 16 5 10L10 14Q8 8 10 5 11 11 15 10L17 15 26 14 23 20 17 18Z', 'berry') +
  face('M10 16 8 12 14 14 14 11 21 19Z', 'wood');
const tempered = pose('translate(3 2) scale(.79)', flame) +
  face('M8 19 11 16 12 11 14 13 23 3 31 .8 29 9 19 18 21 20 16 21 13 24Z', 'gilt', 'ink', 1.5) +
  face('M8 19 11 16 12 11 14 13 23 3 31 .8 12 22Z', 'gold') +
  face('M12 18 24 4 30.6 1 28 8 14 20Z', 'stone') +
  face('M12 18 24 4 30.6 1 13.2 19Z', 'text') +
  line('M10 21 5 26', 'ink', 5.4) + line('M10 21 5 26', 'wine', 3.5) +
  face('M3 12 6 11 8 16 15 23 20 25 19 28 13 26 5 18Z', 'gold', 'ink', 1.2) +
  line('M5 14 7 17 13 23', 'shine', 1) + bead(10.8, 20.6, 2.46, 'berry', 'gilt', 1) +
  bead(10, 19.7, 1, 'shine') + bead(4.6, 26.5, 2.92, 'gold', 'ink', 1.3);

// A broken row of scales needs to be coarse enough for a 32 px command.
const scales = (x: number, y: number, count: number, bright: boolean) => {
  let links = '';
  for (let j = 0; j < count; j++) links += `M${x + j * 4.25} ${y}q1.8 4 3.9 0`;
  return line(links, 'ink', 1.9) + line(links, bright ? 'stone' : 'accent', 1.05);
};

const scaleMail =
  face('M9 3Q16 8 23 3L30 10 25 17 22 15 24 25Q16 28 8 25L10 15 7 17 2 10Z', 'timber', 'ink', 1.44) +
  face('M9 4Q13 8 17 6L14 26 8 25 10 14 7 16 2.3 9.8Z', 'wood') +
  face('M8.5 4Q16 10 23.5 4L21 9 16 12 10 9Z', 'wine', 'ink', 1.12) +
  line('M6 7 11 13M26 7 21 13', 'accent', 1.75) +
  line('M9 4Q16 14 23 4', 'gold', 1.5) +
  scales(9.8, 12, 3, false) + scales(11.5, 15.6, 2, false) + scales(9.8, 19, 3, false) +
  line('M9 23Q16 25 23 23', 'ink', 2) + bead(16, 23.9, 1.7, 'gold', 'gilt');
const chainMail =
  face('M11 2H21L23 5 29 8 31 20 25 22 23 16 24 25 16 27 8 25 9 16 7 22 1 20 3 8 9 5Z', 'enamel', 'ink', 1.6) +
  face('M11 2H16L15 26 8 25 9 16 7 22 1 20 3 8 9 5Z', 'slate') +
  face('M11 2H21L23 7 16 10 9 7Z', 'stone', 'ink') +
  line('M12 3.5H20', 'ink', 1.85) +
  line('M4 10 9.5 7 13 10M22.5 7 28 10', 'text', 1.5) +
  scales(9.8, 10.8, 3, true) + scales(11.8, 14, 2, true) + scales(9.8, 17.2, 3, true) +
  line('M4 13 7 14M3 16 6 17M25 14 28 13M26 17 29 16', 'stone', 1.15) +
  line('M9 22 16 23 23 22', 'timber', 3.4) + bead(16, 23.2, 1.8, 'gold', 'ink');
const cuirass =
  face('M9 2Q16 6 23 2L28 9 22 19 25 25 16 27 7 25 10 19 4 9Z', 'slate', 'ink', 1.6) +
  face('M9 2Q13 5 16 4V21L10 19 5 10Z', 'stone') +
  face('M9 5 16 9 16 21 12 15Z', 'text') +
  face('M16 9 22 5 20 15 16 21Z', 'portrait-dark') +
  face('M10 19 16 22 22 19 24.7 25 16 27 7.3 25Z', 'enamel', 'ink') +
  line('M8 23 16 25 24 23M9.5 4 16 8 22.5 4', 'gold', 1.9) +
  line('M16 8V20', 'accent', 1.4) +
  face('M16 9 19 12 16 17 13 12Z', 'gold', 'gilt') +
  face('M16 9 16 15.5 13.5 12Z', 'shine') +
  face('M1 13Q1 3 9 3L11 9 9 14 4 16Z M31 13Q31 3 23 3L21 9 23 14 28 16Z', 'gilt', 'ink', 1.1) +
  face('M1.4 11Q1.4 4 9 3.2L10.2 8 6 10Z M30.6 11Q30.6 4 23 3.2L21.8 8 26 10Z', 'gold') +
  line('M2 9 6 5 8 5M23.4 5 27.6 6M10 10 4 13M22 10 28 13', 'shine', 1.4);

export const swordStudies = [rank(forged, 1), rank(castBlade, 2), rank(tempered, 3)] as const;
export const infantryMail = [rank(scaleMail, 1), rank(chainMail, 2), rank(cuirass, 3)] as const;

// The same bay horse carries hide scales, a long mail caparison, and finally
// a ridged chamfron with separate crinet plates and a pennon.
function horse(n: Tier): string {
  const cloth = n === 1 ? 'timber' : n === 2 ? 'enamel' : 'wine';
  const mane = n === 1
    ? face('M14 6 18 2 18 5 23 3 23 7 28 7 26 12 30 15 27 18 30 24 21 24Z', 'ink')
    : n === 2
      ? face('M13 6Q28 2 30 24H20Z', 'slate', 'ink', 1.3)
      : face('M12 7Q18-2 29 3L25 5 31 7 25 11Z', 'berry', 'ink', 1.3) + line('M15 6Q22 2 25 4', 'health-low', 1.6);
  const bay =
    face('M7 26Q7 22 15 14L11 13 7 18 3 18 1.5 14 8 6 8.5 1.4 13 5Q24 4 27 24L21 27Z', 'timber', 'ink', 1.4) +
    face('M2.3 14 8.5 6 8.6 2 11 5 16 6 12 8 4 15Z', 'wood') +
    line('M3 14 6.6 17.2M12 11 22 13', 'brass', 1.6) +
    bead(4.35, 15, .9, 'ink') + line('M8 9 10 8', 'ink', 1.85) +
    face('M8 23 14 15Q23 10 25 18L28 25 17 27 8 25Z', cloth, 'ink', 1.25);
  let plates: string;
  if (n === 1) {
    plates = scales(14, 16.5, 2, false) + scales(11, 20, 3, false) +
      line('M10.4 23Q17 25 26 23', 'wood', 2.05);
  } else if (n === 2) {
    plates = face('M16 6Q25 7 28 23L19 24Q22 15 16 6Z', 'slate', 'ink', .9) +
      scales(13.4, 16.7, 2, true) + scales(10.5, 20.2, 3, true) +
      line('M19 9 24 10M21 13 26 14M22 17 27 18M21.5 21 27 22M8 6 13 6', 'stone', 1.6) +
      line('M10 23Q16 25 22 24', 'teal', 1.7);
  } else {
    plates = face('M14 5Q24 5 27 14L29 25 22 26Q22 14 14 5Z', 'stone', 'ink', 1.3) +
      line('M20 9 24 8M22 13 26 12M23.5 17 27.5 16M24 21 28 20', 'enamel', 1.7) +
      face('M5 13 8 5 13 4 16 8 12 13 10.8 10 9 9Z', 'gold', 'gilt') +
      face('M5 13 8 5 11 5 9 8Z', 'shine') +
      bead(10.6, 8.4, 1.5, 'ink') +
      face('M11 19 16 14 21 17 21 24 17 26Z', 'gilt', 'ink') +
      face('M11 19 16 14 17 26Z', 'gold') +
      line('M16 16 19 18 19 22', 'shine', 1.3);
  }
  return rank(mane + bay + plates, n);
}

const padded =
  face('M7 4 13 3 16 9 19 3 25 4 29 12 24 15 23 23 16 27 9 23 8 15 3 12Z', 'wine', 'ink', 1.6) +
  face('M7 4 13 3 16 9V27L9 23 8 15 3 12Z', 'berry') +
  line('M9 5 3.8 12M12 6 8 13M20 6 24 13M23 5 28.4 12M9 18 14 13M10 22 14 18M18 13 23 18M18 18 22 22', 'timber', 1.5) +
  line('M11 3 16 11 21 3M16 11V25M9 21 16 23 23 21', 'accent', 1.9) +
  line('M10 4 14 10M6 6 4.4 9.5', 'shine', 1.2);
const leather =
  face('M6 4 12 2 16 10 20 2 26 4Q20 11 26 15L24 25 17 26 16 23 15 26 8 25 6 15Q12 11 6 4Z', 'timber', 'ink', 1.55) +
  face('M7 4 12 2 16 10 14.9 23 8.5 22 6.3 15Q12 10 7 4Z', 'wood') +
  line('M9 4 14 11V19M23 4 18 11V19', 'wine', 2.1) +
  line('M12 11 20 14M20 11 12 14M12 15 20 18M20 15 12 18', 'shine', 1.14) +
  line('M8 21H24', 'ink', 3.6) +
  face('M13 19H19V23H13Z', 'gold', 'gilt') +
  line('M9 5Q13 12 7.8 15', 'accent', 1.35);
const rings =
  face('M7 4 13 1 16 7 19 1 25 4 23 9 26 14 24 25 16 27 8 25 6 14 9 9Z', 'enamel', 'ink', 1.5) +
  face('M7 4 13 1 16 7V26L8 25 6 14 9 9Z', 'slate') +
  line('M7 4 12 2 16 9 20 2 25 4M8 24 16 26 24 24', 'gold', 2.1) +
  line('M7 6 12 9M25 6 20 9', 'text', 1.5) +
  scales(9.8, 11, 3, true) + scales(8, 14.7, 4, true) + scales(9.8, 18.5, 3, true) +
  line('M8 22 16 23 24 22', 'portrait-dark', 2) +
  bead(16, 22.7, 1.9, 'gold', 'gilt');

const shaft = line('M4 26 24 6', 'ink', 4.4) + line('M4 26 24 6', 'wood', 2.5) +
  line('M6 23 22 7', 'shine', .88);
const vanes =
  face('M2 25V16L11 8 10 17Z M5 27 13 19 22 18 13 27Z', 'wine', 'ink', 1.1) +
  face('M2.5 23V16L10 9 9.6 13Z M6 26 13 19 20 19Z', 'berry') +
  line('M5 16 6 20M9 24 13 26', 'health-low', 1.45);
export const feather = shaft + vanes +
  face('M14 6 29 1 25 16 21 10Z', 'gilt', 'ink', 1.25) +
  face('M14 6 29 1 21 10Z', 'shine') +
  line('M15 11 19 15', 'accent', 1.7);
export const bodkin = shaft + pose('translate(1.5 5) scale(.75)', vanes) +
  face('M11 15 15 8 31 1 23 17 17 20Z', 'slate', 'ink', 1.45) +
  face('M11.5 15 15 8 31 1 16 16Z', 'stone') +
  face('M14 12 30 1 15 8Z', 'text') +
  line('M11 14 17 20', 'accent', 2.2);
const bracer =
  face('M1 10 9 4 23 17 16 24 8 21Z', 'timber', 'ink', 1.5) +
  face('M1 10 9 4 14 9 6 15Z', 'wood') +
  line('M5 13 12 7M13 21 20 15', 'gold', 2.2) +
  line('M9 13 12 17', 'ink', 1.35) +
  bead(16.8, 19, 1.5, 'shine', 'gilt') +
  face('M1.5 25 1.5 19 9 12 9 19 16 19 9 26Z', 'teal', 'ink', 1.35) +
  line('M2.5 26 25.7 6', 'ink', 5.5) + line('M2.5 26 25.7 6', 'gold', 3.05) +
  line('M3.5 24 24.7 5.7', 'shine', 1.25) +
  face('M13.8 5.5 31 1 27 17 21.5 10Z', 'gilt', 'ink', 1.4) +
  face('M14 5.5 31 1 21.5 10Z', 'shine') +
  face('M21.5 10 31 1 27 15Z', 'gold') + line('M16 9 21 14.4', 'accent', 1.45);

export const barding = [horse(1), horse(2), horse(3)] as const;
export const archerCoats = [rank(padded, 1), rank(leather, 2), rank(rings, 3)] as const;
export const missiles = [rank(feather, 1), rank(bodkin, 2), rank(bracer, 3)] as const;
