import { tailored } from './cut.mjs';
import { arms, pants } from './regaliaLimbs.mjs';
import { handPiece, belt } from './regaliaTrim.mjs';
import { coatSleeves, doublet } from './scaleCoat.mjs';
import { tails } from './surcoats.mjs';
import { dome, travelWrap, brigandine, straps } from './ridingTrim.mjs';
import { sleeve } from './marchCoats.mjs';

const cutFor = {
  lancer: { foot: true, guard: true, scale: 0.984, boot: 314, breeches: 0x755634, hemY: 568, budget: 3960 },
  horseman: {
    mail: true,
    horse: true,
    scale: 1.035,
    broad: true,
    boot: 385,
    breeches: 0x343641,
    hemY: 627,
    budget: 3980,
  },
  rider: { horse: true, scale: 0.958, boot: 392, breeches: 0x463e36, hemY: 679, budget: 4510 },
  camelRider: { desert: true, horse: true, scale: 0.97, boot: 326, breeches: 0x635034, hemY: 621, budget: 4150 },
};
export const ridingProfile = (id) => Object.hasOwn(cutFor, id);

export function ridingCoat(id, source, bones) {
  const pattern = cutFor[id];
  return tailored(
    id,
    bones,
    (g, cut, finish) => {
      const p = { ...cut, ...pattern };
      const hip = p.pose('Hips');
      g.blob('Hips', p.breeches, 0, hip.y - 42, hip.z, 169 * p.scale, 117, 113, 12, 6);
      finish('cloth');
      for (const side of ['Left', 'Right']) {
        pants(g, p, side, finish);
        if (p.mail) arms(g, p, side, finish);
        else if (!p.desert) sleeve(g, p, side, finish);
      }
      if (p.desert) coatSleeves(g, p, finish);
      for (const s of [-1, 1]) for (const f of [-1, 1]) tails(g, p, s, f, finish);
      if (p.mail) doublet(g, p, finish);
      else brigandine(g, p, finish);
      belt(g, p, finish);
      if (!p.foot && !p.desert) dome(g, p, finish);
      else travelWrap(g, p, finish);
      straps(g, p, finish);
      if (p.foot || p.mail) {
        handPiece(g, source, 'attach-righthand-mesh', 'RightHand');
        finish('wood');
      }
    },
    pattern.budget,
  );
}
