import { Faces } from './faces.mjs';
import { box, beam, group } from './joinery.mjs';
export const post = 0x933f2a;

export function screen(g, x, y, z, w, h) {
  const s = group(g, x, y, z);
  box(s, beam, 0, 0, 0.003, w + 0.041, h + 0.06, 0.05);
  box(s, 0xefdcae, 0, 0, 0.032, w, h, 0.023);
  const muntins = new Faces();
  const strip = (u, v, a, b, d) =>
    muntins.quad(post, [u - a, v - b, d], [u + a, v - b, d], [u + a, v + b, d], [u - a, v + b, d]);
  for (let j = -1; j <= 1; j++) {
    strip((j * w) / 4, 0, 0.008, h * 0.5, 0.047);
    strip(0, (j * h) / 4, w * 0.5, 0.008, 0.052);
  }
  muntins.addTo(s);
}
