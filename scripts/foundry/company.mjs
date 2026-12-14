import { tailored } from './cut.mjs';
import { arms, legs, pants } from './regaliaLimbs.mjs';
import { belt, handPiece } from './regaliaTrim.mjs';
import { openHelm } from './openHelm.mjs';
import { mantle } from './cloak.mjs';
import { cuirass, sleeve, tails } from './marchCoats.mjs';
import { team } from './joinery.mjs';

const cutFor = {
  guard: { guard: true, scale: 1.027, boot: 423, breeches: 0x614831, limit: 3990 },
  pike: { pike: true, scale: 0.948, boot: 184, breeches: 0x967451, limit: 4720 },
  champion: { grand: true, scale: 1.007, greave: 122, limit: 4970 },
};

function attached(g, p, root, finish) {
  if (p.pike) {
    const dye = (color) => ([0xa63f33, 0xb4484a].includes(color) ? team : color);
    handPiece(g, root, 'attach-righthand-mesh', 'RightHand', dye);
    handPiece(g, root, 'attach-lefthand-mesh', 'LeftHand', dye);
    finish('wood');
  }
  if (p.grand) {
    // Matte paint keeps heraldry readable when the sun catches the steel.
    // A dark cross also separates yellow from gold at tactical zoom.
    handPiece(g, root, 'shield', 'LeftHand', (c) => {
      if (c === 0x566b82) return team;
      return c === 0xf7cd3d ? 0x292e3a : c;
    });
    finish('wood');
    handPiece(g, root, 'arming-sword-body', 'RightHand');
    finish('metal');
  }
}

export function company(id, root, bones) {
  const pattern = cutFor[id];
  return tailored(
    id,
    bones,
    (g, cut, finish) => {
      const p = { ...cut, ...pattern };
      for (const side of ['Left', 'Right']) {
        if (p.grand) {
          legs(g, p, side, finish);
          arms(g, p, side, finish);
        } else {
          pants(g, p, side, finish);
          sleeve(g, p, side, finish);
        }
      }
      tails(g, p, finish);
      cuirass(g, p, finish);
      belt(g, p, finish);
      if (p.grand) mantle(g, p, finish);
      if (!p.guard) openHelm(g, p, finish);
      attached(g, p, root, finish);
    },
    pattern.limit,
  );
}
