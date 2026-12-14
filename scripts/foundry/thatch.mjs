import { Faces } from './faces.mjs';
import { brass, flag, team, timber } from './joinery.mjs';

const reed = [0xb38850, 0xc39859, 0xbe9155, 0xb58e53, 0xac8147, 0xc19b65];
const straw = [0xe4b876, 0xd6a55f, 0xebc88d, 0xae743b];
const butt = [0x986731, 0x986538, 0xa27647];

// Slightly hollow slopes with an upturned verge over the gable.
function crown(x) {
  return 4.89 + 0.175 * (x / 2.86) ** 4;
}

function slope(x, z) {
  return crown(x) - 1.075 * z - 0.096 * Math.sin(1.49 * z);
}

function bed(faces, side) {
  let points;
  for (let i = 0; i <= 12; i++) {
    const x = (i - 6) * 0.475;
    const p = (z, h) => [x, slope(x, z) - h, side * z];
    const section = [p(0, 0.085), p(1.04, 0.085), p(2.023, 0.07), p(2.023, 0.3), p(1.04, 0.29), p(0, 0.29)];
    for (let j = 0; points && j < 5; j++) {
      faces.quad(j === 2 ? 0x88582e : 0x754a28, points[j], points[j + 1], section[j + 1], section[j], side < 0);
    }
    if (i === 0 || i === 12)
      for (let j = 0; j < 2; j++) {
        faces.quad(0x985f2b, section[j], section[j + 1], section[4 - j], section[5 - j], (i === 0) === side > 0);
      }
    points = section;
  }
}

// Each handful has a rounded profile along the fall, a rough cut end
// and a few long stalks projecting beyond the cut.
function bundles(faces, side, row) {
  const count = 33 + (row % 2);
  const pitch = 5.73 / count;
  let seed = 3819 + row * 1157 + side * 181;
  const vary = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (colors) => colors[Math.floor(vary() * colors.length)];
  for (let i = 0; i < count; i++) {
    const x = pitch * (i - count * 0.5);
    const ripple = 0.048 * Math.sin(0.42 * i + row * 0.71) + 0.035 * Math.cos(1.29 * i - 0.42 * row);
    const start = row * 0.667 + (row === 0 ? 0 : ripple - 0.035);
    const end = row * 0.667 + 0.738 + ripple + (vary() - 0.5) * 0.061;
    const rise = 0.018 + 0.044 * vary();
    const tint = pick(reed);
    const lean = (vary() - 0.5) * 0.089;
    const point = (k, t, up = 0) => {
      const w = x + pitch * k + lean * (1 - t);
      const z = start + (end - start) * t;
      const hump = (1 - 4 * (k - 0.5) ** 2) * 0.017;
      return [w, slope(w, z) + t * rise - 0.032 * (1 - t) + hump + up, side * z];
    };
    const top = [0, 0.29, 0.72, 1];
    for (let j = 0; j < 3; j++) {
      const a = top[j],
        b = top[j + 1];
      faces.quad(tint, point(a, 0), point(a, 1), point(b, 1), point(b, 0), side < 0);
      faces.quad(
        pick(butt),
        point(a, 1, row === 2 ? -0.248 : -0.103),
        point(b, 1, row === 2 ? -0.248 : -0.103),
        point(b, 1),
        point(a, 1),
        side < 0,
      );
      const s = a + 0.06 + 0.16 * vary();
      const foot = point(s, 1 + 0.114 * vary(), 0.003);
      const tip = point(s, 0.096 + 0.4 * vary(), 0.009);
      faces.triangle(pick(straw), side > 0 ? tip : foot, side > 0 ? foot : tip, point(s + 0.099, 0.831, 0.009));
    }
    for (const k of [0, 1]) {
      faces.quad(0x986538, point(k, 0), point(k, 1), point(k, 1, -0.153), point(k, 0, -0.048), (k === 0) === side > 0);
    }
  }
}

export function thatch(g) {
  const faces = new Faces();
  for (const side of [1, -1]) {
    bed(faces, side);
    for (let row = 0; row < 3; row++) bundles(faces, side, row);
  }
  faces.addTo(g);
  for (let i = 0; i < 18; i++) {
    const x = (i - 9) * 0.319;
    const p = (u, v, z) => [x + u, crown(x + u) + v, z];
    timber(g, 0x976136, p(-0.013, 0, 0), p(0.333, 0, 0), 0.232, 0.406);
    timber(g, team, p(-0.007, 0.13, 0), p(0.324, 0.13, 0), 0.091, 0.245);
    for (const s of [-1, 1]) {
      timber(g, 0x875833, p(-0.025, 0.113, s * 0.112), p(0.241, -0.422, s * 0.473), 0.027);
      timber(g, 0x976438, p(0.081, -0.422, s * 0.473), p(0.349, 0.12, s * 0.12), 0.023);
    }
    timber(g, i % 4 ? 0x9b672d : brass, p(0, 0.168, -0.135), p(0, 0.168, 0.135), 0.043);
  }
  flag(g, -0.277, 4.403, -0.247, 2.285);
}
