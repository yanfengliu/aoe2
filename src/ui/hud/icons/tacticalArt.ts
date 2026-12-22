// Small tactical orders. Keep the direction of travel legible even when
// the order sits in a worker's compact header rather than the army deck.
import type { UnitCardOrder } from '../../../game/simulation/types';
import type { UnitStance } from '../../../game/simulation/unitStance';
import { bead, broadsword, face, kite, line, pose } from './enamel';

const ship =
  line('M3 20q3-2 6 0t6 0 6 0', 'enamel', 3.5) +
  line('M2 19.2q3-2 6 0t6 0 6 0', 'teal', 1.45) +
  face('M1 12Q9 14.5 17.8 11L14 18H5Z', 'timber', 'ink', 1.4) +
  line('M2.4 13Q8 15 16.6 12.5', 'wood', 1.5) +
  face('M2 11Q7 6.6 9 1 12 6 10.8 11Z', 'stone', 'ink') +
  face('M2 11Q7 6.6 9 1L7 10Z', 'text') +
  face('M12.8 4.7H17V1.6L23 7 17 12V9.1H12.8Z', 'gilt', 'ink', 1.4) +
  face('M13 4.8H17V1.8L22.8 7H13Z', 'gold');

const turn =
  face('M1.3 11Q4-2 17.5 3L20 1 22 9.5 13.5 8.7 15.5 6.8Q8 4.3 4 11.3Z', 'gilt', 'ink', 1.35) +
  face('M1.3 11Q4-2 17.5 3L20 1 21.7 9 17.1 5.5Q7 1.5 2.4 10.9Z', 'gold') +
  line('M3.3 6.8Q8 0 17.5 3.4L19.6 1.7', 'shine', .95);
const patrol = turn + pose('rotate(180 12 12)', turn) +
  face('M8.9 12 12 7.5 15.1 12 12 16.5Z', 'teal', 'ink') +
  face('M9 12 12 7.5V12Z', 'text');

const arrow =
  face('M1 1.5H10V10L7 7 3.2 11 .65 7.6 4 4Z', 'wine', 'ink', 1.2) +
  face('M1 1.5H10L1.5 9.1 .65 7.6 4 4Z', 'berry') +
  line('M2 2H9.4', 'health-low', .85);

const mark = bead(12, 12, 9.3, 'wine', 'ink', 1.4) +
  bead(12, 12, 8.75, 'berry', 'accent', 1) +
  bead(12, 12, 6.5, 'shine', 'wine', .9) +
  bead(12, 12, 4.45, 'wine') + bead(11.9, 11.9, 2.9, 'berry') +
  bead(11.65, 11.65, 1.48, 'gold') +
  line('M12 1V6M12 18V23M1 12H6M18 12H23', 'ink', 3.2) +
  line('M12 1V6M12 18V23M1 12H6M18 12H23', 'text', 1.65);

const stop =
  face('M7.5 1H16.5L23 7.5V16.5L16.5 23H7.5L1 16.5V7.5Z', 'wine', 'ink', 1.25) +
  face('M7.5 1H16.5L23 7.5 2 17 1 16.5V7.5Z', 'berry') +
  line('M1.9 16V8L8 1.9H16L22 7.9', 'health-low', 1.55) +
  line('M3.8 7 8 2.4H13', 'shine', .9) +
  face('M6.6 7.8H17.4V18H6.6Z', 'wine') +
  face('M6.8 6.8H17.2V17.2H6.8Z', 'text', 'ink', .9);

export const orders = {
  unload: ship,
  patrol,
  'attack-move': arrow + pose('translate(13.3 13.3)', arrow) + broadsword,
  'attack-ground': mark,
  stop,
} satisfies Record<UnitCardOrder, string>;

const pike =
  face('M7 5 2 6V19L7 20 5.7 16V9Z M17 5 22 6V19L17 20 18.3 16V9Z', 'brass', 'ink', 1.15) +
  line('M2.6 18V6.6L6.4 5.9M17.6 5.9 21.4 6.6', 'shine', 1.1) +
  line('M12 7V21', 'ink', 4.2) + line('M12 7V21', 'timber', 2.75) +
  line('M11.5 9V21', 'wood', 1) +
  face('M12 .7 7.5 8 12 12 16.5 8Z', 'slate', 'ink', 1.25) +
  face('M12 .7 7.5 8 12 12Z', 'text') +
  line('M10.3 11.3H13.7M8 21.5H16', 'gold', 2);

const sheathe = pose('translate(4.8 4.8) scale(.6)', broadsword) +
  line('M12 2.8A9.2 9.2 0 1 1 11.99 2.8M5.5 5.5 18.5 18.5', 'ink', 4.5) +
  line('M12 2.8A9.2 9.2 0 1 1 11.99 2.8M5.5 5.5 18.5 18.5', 'wine', 3) +
  line('M3 12A9 9 0 0 1 21 12M5.9 5.1 18.7 18', 'berry', 2.6) +
  line('M3.5 7.5Q8 .5 15.1 3M7 5.2 15 13.2', 'health-low', 1);

export const stances: Record<UnitStance, string> = {
  aggressive: broadsword,
  defensive: kite,
  'stand-ground': pike,
  'no-attack': sheathe,
};
