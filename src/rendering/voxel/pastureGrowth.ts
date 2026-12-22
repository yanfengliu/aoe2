// The seed heads ripen where the ground itself dries. Read the bilinear
// macro sample at each cell centre once, using the same weights as the
// pasture shader. A camera pan only looks up the cached cell.
import { deGroundMacroBytes, DE_GROUND_MACRO_SIZE as side, DE_GROUND_MACRO_SPAN as span } from './aoeDeGroundDetail';
import { smoothstep } from './aoeDeGroundBaking';

const crop = new Float32Array(span * span);
let ready = false;

export function ripePasture(x: number, z: number): number {
  if (!ready) {
    const field = deGroundMacroBytes();
    const texel = (i: number) => (0.60 * field[i]! + 0.14 * field[i + 1]!
      + 0.37 * field[i + 2]! - 0.17 * field[i + 3]!) / 255;
    for (let j = 0; j < span; j++) {
      const row = ((j + 0.5) * side / span - 1) * side;
      for (let i = 0; i < span; i++) {
        const p = 4 * (row + (i + 0.5) * side / span - 1);
        const q = p + 4 * side;
        const dry = (texel(p) + texel(p + 4) + texel(q) + texel(q + 4)) / 4 + 0.03;
        crop[j * span + i] = smoothstep(.42, .73, dry);
      }
    }
    ready = true;
  }
  return crop[(z % span) * span + (x % span)]!;
}
