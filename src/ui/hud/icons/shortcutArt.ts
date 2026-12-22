// The shortcuts outside the command deck are also present when nothing
// is selected. A second shape always backs up colour for the sound state.
import { bead, face, line } from './enamel';

export const workerBust =
  face('M1.4 22Q2 16 8 15H16Q22 16 22.6 22Z', 'enamel', 'ink', 1.25) +
  face('M2 22 3.5 18 8 15 12 21 16 15 20 18 17 18 15 22Z', 'teal') +
  face('M7 16 9 13H15L17 16 12 21Z', 'wood', 'ink', .9) +
  face('M6 8Q6 16 12 17 18 16 18 8Z', 'timber', 'ink', 1.2) +
  face('M7 9H14L12 15.8 8.5 14Z', 'wood') +
  face('M1 10 6 7 8.1 2.7Q12 1 15.9 2.7L18 7 23 10Q17 12 1 10Z', 'gilt', 'ink', 1.22) +
  face('M5 8 8 3 14 2.4 13 8Z', 'gold') +
  line('M6.8 6.7H17.2', 'wine', 1.45) +
  line('M2.3 9.4 9 8.2 17 8.4', 'shine', 1.45);

const horn =
  face('M1 8H6L13.4 2V22L6 16H1Z', 'gilt', 'ink', 1.35) +
  face('M6 8 13.4 2V13L6 12Z', 'gold') +
  face('M1 8H6V16H1Z', 'brass', 'timber', .86) +
  line('M1.6 9H6L12.8 3M12.9 5V18', 'shine', 1.24);
const cross = 'M16.8 8 22.1 16M22.1 8 16.8 16';
const waves = 'M16.6 8.3Q20.4 12 16.6 15.7M19.5 5.5Q26.3 12 19.5 18.5';

export function soundArt(muted: boolean): string {
  return horn + (muted
    ? line(cross, 'ink', 4.25) + line(cross, 'berry', 2.7) + line('M17 7.7 19.5 11', 'health-low', 1.3)
    : line(waves, 'ink', 3.4) + line(waves, 'teal', 1.94));
}

export const menuBars = [5.5, 12, 18.5].map(y =>
  line(`M3.5 ${y}H20.5`, 'ink', 4.3) + line(`M3.5 ${y}H20.5`, 'brass', 2.8) +
  line(`M3.5 ${y - .65}H17`, 'shine', 1.1) + bead(20.7, y, 1.8, 'gold'),
).join('');
