import { Faces } from './faces.mjs';
import { cream, team } from './joinery.mjs';

// From the high beam out over the stall. Tension at both spars, slight
// slack along the seams, then a hanging scalloped hem on the leading edge.
export function awning(g, width, length, drop, strips = 7, colour = team) {
  const sheet = new Faces();
  const stripe = width / strips;
  for (let i = 0; i < strips; i++) {
    const dye = i % 2 ? cream : colour;
    const point = (f, t) => {
      const x = (i + f) * stripe - width / 2;
      const billow = Math.sin(f * Math.PI);
      const sag = length * 0.068 * Math.sin(t * Math.PI);
      return [x, -drop * t - sag + stripe * 0.089 * billow, t * length];
    };
    const hem = (f) => [
      (i + f) * stripe - width / 2,
      -drop - stripe * (0.53 + 0.3 * Math.sin(f * Math.PI)),
      length - stripe * 0.073,
    ];
    for (let j = 0; j < 4; j++) {
      const a = j / 4, b = (j + 1) / 4;
      for (let k = 0; k < 5; k++) {
        const u = k / 5, v = (k + 1) / 5;
        sheet.quad(dye, point(a, u), point(a, v), point(b, v), point(b, u));
      }
      sheet.quad(dye, point(a, 1), hem(a), hem(b), point(b, 1));
    }
  }
  sheet.addTo(g);
}
