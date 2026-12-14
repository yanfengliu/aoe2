import { Color } from 'three';
import { team, trim, slate } from './joinery.mjs';

// Key only fabric, painted timber and slate. Keep sunlit highlights off the
// owner's color channel so different teams retain the same value structure.
const dyed = new Map([
  [team, [0x627594, 0.974]],
  [trim, [0xc9e2fe, 0.804]],
  [slate, [0x1d2530, 0.539]],
  [0x4d6f82, [0x7795bd, 0.872]],
  [0xc95c48, [0xffdeb3, 0.898]],
  [0x9e3832, [0x644948, 0.933]],
  [0x3e878e, [0xcedcf3, 0.908]],
  [0x45a496, [0x59728f, 0.828]],
  [0x54e8d2, [0xb6cfdc, 0.716]],
  [0x4e778c, [0x537695, 0.869]],
  [0xc93b2b, [0xf1d695, 0.931]],
  [0x2c6e8f, [0xd0d7e0, 0.742]],
  [0xc95a3e, [0xc3ae7d, 0.871]],
  [0x9a3b32, [0xffcb7d, 0.935]],
  [0x8f4232, [0xb16943, 0.964]],
  [0x8b8473, [0x75523c, 0.703]],
  [0x2d5679, [0x5a534b, 0.792]],
]);
// These swatches are local to one source mesh. The same hue can mean a
// farmer's bib, a leather strap or the open sea in a different recipe.
const livery = {
  farmer: { 0x5b78a0: team, 0x536f95: slate, 0x6b4a2a: team },
  catapult: { 0xc84b31: team },
  fishTrap: { 0x3e6e7d: team },
  trireme: { 0x6988a7: team },
  dragonBoat: { 0xb35c3e: team },
  forge: { 0x4a6a4f: slate },
  workshop: { 0xaa4b31: team },
};

function teamPaint(id, hex, y, x, z) {
  if (id === 'timberGate' && y > 0.8 && (hex >> 16) - ((hex >> 8) & 255) > 50) {
    // Red tiles only. Posts, straps and the open doors retain their timber and iron.
    return (hex >> 16) > 162 ? trim : team;
  }
  if (id === 'trireme' && hex === 0xf0ece4 && Math.abs(x - 0.5) < 0.153) return trim;
  if (id === 'fishingBoat' && hex === 0xe7c98f && y > 0.274) return trim;
  if (id === 'galleon' && hex === 0xf3efdb && z > 0.5) return trim;
  return livery[id]?.[hex] ?? hex;
}

const common = new Map([
  [0x2d3336, 0x624533],
  [0x59676a, 0x766e64],
  [0x9aaba9, 0xc9b69d],
  [0x161c20, 0x322523],
  [0xc9a679, 0xf3d2a3],
  [0x7c7d73, 0xb2a288],
  [0x5c5e56, 0x847566],
  [0x6f4e37, 0x77492a],
  [0x8c6a4a, 0xa06a38],
  [0xb89b72, 0xe8b86d],
]);
const local = {
  fishingBoat: { 0x9aaba9: 0x7c4c2a, 0xe7c98f: 0xb78148, 0xf3efdb: 0xffecc3 },
  gate: { 0x7c786e: 0xa89a85, 0x59676a: 0x867359, 0x9aaba9: 0xddbd7c },
  timberGate: { 0xbdbbba: 0xb3a086, 0x758299: 0x615447 },
  croft: { 0x2d3336: 0xc08c45, 0x8f593c: 0x99603f, 0x59676a: 0x94816b },
  dock: { 0x2d3336: 0xa15332 },
};
const greenery = new Set(['oak', 'elm', 'pine', 'birch', 'maple', 'cedar', 'fir', 'linden', 'berries', 'berryTrail', 'berryDome']);
// Local pigments can coexist with a team pennant. Only landscape models
// suppress team hues on every face, including matches in stone and bark.
const neutral = new Set([...greenery, 'gold', 'limestone', 'stoneLedge', 'splitStone']);
const swatch = new Color();
export function paint(model) {
  const id = model === 'gateDiagonal' ? 'gate' : model === 'timberGateDiagonal' ? 'timberGate'
    : model === 'goldVein' || model === 'goldLode' ? 'gold' : model;
  return function (hex, y, x, z) {
    const dye = dyed.get(teamPaint(id, hex, y, x, z));
    if (dye && !neutral.has(id)) return dye;
    let pigment = local[id]?.[hex] ?? common.get(hex) ?? hex;
    if (greenery.has(id)) {
      // Green variation deliberately lives in mesh space so adjacent copies
      // catch light on different sides when the forest is rotated.
      const amount = 0.561 + 0.698 * y + 0.086 * Math.sin(x * 15.6 + z * 27.3);
      pigment = swatch.setHex(pigment).multiplyScalar(amount).getHex();
    }
    return [pigment, 0];
  };
}
