import { tailored } from './cut.mjs';
import { pants } from './regaliaLimbs.mjs';
import { belt, handPiece } from './regaliaTrim.mjs';
import { tails } from './surcoats.mjs';
import { kabuto } from './kabuto.mjs';
import { sashimono } from './silkBanner.mjs';
import { coatSleeves, doublet, gaiter } from './scaleCoat.mjs';
import { headpiece } from './courtCap.mjs';

const patterns = {
  samurai: { lacquer: true, boot: 134, breeches: 0x32333b, scale: 1.026, hemY: 594, limit: 4390 },
  chuKoNu: { silk: true, boot: 253, breeches: 0x54473c, scale: 0.939, hemY: 502, limit: 4460 },
  marksman: { boot: 144, breeches: 0x716349, scale: 0.956, hemY: 602, limit: 3880 },
  arbalest: { mail: true, boot: 298, breeches: 0x46342b, scale: 0.983, hemY: 579, limit: 4510 },
  conquistador: {
    ride: true,
    horse: true,
    broad: true,
    boot: 403,
    breeches: 0x5f4433,
    scale: 0.997,
    hemY: 649,
    limit: 4250,
  },
};
export const wearsScales = (id) => Object.hasOwn(patterns, id);

export function easternDress(id, root, bones) {
  const pattern = patterns[id];
  return tailored(
    id,
    bones,
    (g, cut, finish) => {
      const p = { ...cut, ...pattern };
      for (const side of ['Left', 'Right']) {
        pants(g, p, side, finish);
        if (p.boot < 270) gaiter(g, p, side, finish);
      }
      const hip = p.pose('Hips');
      g.blob('Hips', p.breeches, 0, hip.y - 43, hip.z, p.scale * 173, 118, 117, 12, 5);
      finish('cloth');
      for (const s of [1, -1]) for (const f of [1, -1]) tails(g, p, s, f, finish);
      coatSleeves(g, p, finish);
      doublet(g, p, finish);
      belt(g, p, finish);
      if (p.lacquer) {
        kabuto(g, p, finish);
        sashimono(g, finish);
      } else {
        headpiece(g, p, finish);
        if (!p.ride) {
          handPiece(g, root, 'attach-righthand-mesh', 'RightHand');
          finish('wood');
        }
      }
    },
    pattern.limit,
  );
}
