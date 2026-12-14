import { tailored } from './cut.mjs';
import { arms, legs } from './regaliaLimbs.mjs';
import { belt, clasp } from './regaliaTrim.mjs';
import { surcoat } from './surcoats.mjs';

export function regalia(id, bones) {
  return tailored(id, bones, (g, cut, finish) => {
    for (const side of ['Left', 'Right']) {
      arms(g, cut, side, finish);
      legs(g, cut, side, finish);
    }
    surcoat(g, cut, finish);
    belt(g, cut, finish);
    clasp(g, cut, finish);
  });
}
