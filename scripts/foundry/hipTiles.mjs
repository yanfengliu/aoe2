import { clay } from './tiles.mjs';
import { Faces } from './faces.mjs';
import { box, group, timber } from './joinery.mjs';

// Four slopes stop at a short flat crown. Lay pans between the hips,
// narrowing the courses towards the top. Roll each outer edge up and
// turn the exposed lip down over the course below it.
function pitch(parent, width, halfDepth, rise, gauge, colors) {
  const roof = new Faces();
  const rows = Math.ceil(Math.hypot(halfDepth * 0.87, rise) / gauge);
  const lip = gauge * 0.133;
  const span = (t) => 0.13 + 0.87 * t;
  const p = (u, t, lift = 0) => [u * width * span(t), rise * (1 - t) + lift, halfDepth * span(t)];
  roof.quad(0x693e2d, p(-0.5, 0), p(-0.5, 1), p(0.5, 1), p(0.5, 0));
  roof.quad(0x573720, p(-0.5, 0), p(-0.5, 1), p(0.5, 1), p(0.5, 0), true);
  for (let row = 0; row < rows; row++) {
    const head = row / rows,
      foot = (row + 1) / rows;
    const columns = Math.ceil((width * span(foot)) / (gauge * 0.85));
    for (let i = 0; i < columns; i++) {
      const left = i / columns - 0.5,
        right = (i + 1) / columns - 0.5;
      const tint = colors[(i * 5 + row * 7 + Math.floor(i * 0.6 * row)) % colors.length];
      const t = foot + 0.021 / rows;
      const h = lip * (1.09 + 0.169 * Math.sin(i * 12.4 + row * 3.49));
      const a = p(left, head, 0.11 * lip),
        b = p(left, t, h),
        c = p(right, t, h * 0.91),
        d = p(right, head, 0.11 * lip);
      roof.quad(tint, a, b, c, d);
      roof.quad(colors[5], b, p(left, t, -0.29 * lip), p(right, t, -0.29 * lip), c);
      if (!i) continue;
      const r = 0.12 / columns;
      const peak = p(left, t, h + lip * 0.58);
      const cap = p(left, head, lip * 0.49);
      roof.quad(tint, p(left - r, head), p(left - r, t, 0.88 * h), peak, cap);
      roof.quad(tint, cap, peak, p(left + r, t, 0.93 * h), p(left + r, head));
      roof.triangle(colors[5], p(left - r, t, h * 0.88), p(left + r, t, 0.93 * h), peak);
    }
  }
  roof.addTo(parent);
}

export function hipTiles(g, w, d, h, gauge = 0.102, colors = clay) {
  for (let i = 0; i < 4; i++) {
    const side = group(g, 0, 0, 0, (i * Math.PI) / 2);
    pitch(side, i % 2 ? d : w, (i % 2 ? w : d) / 2, h, gauge, colors);
  }
  for (const x of [-w / 2, w / 2]) {
    for (const z of [-d / 2, d / 2]) {
      const pos = (t) => [x * (1 - 0.87 * t), t * h + 0.102 * gauge, z * (1 - 0.87 * t)];
      const count = Math.ceil(Math.hypot(x, z, h) / gauge);
      for (let i = 0; i < count; i++)
        timber(g, colors[(i + 2) % colors.length], pos(i / count), pos((i + 1.083) / count), 0.349 * gauge);
    }
  }
  box(g, colors[5], 0, h, 0, w * 0.139, gauge * 0.218, d * 0.139);
  box(g, colors[3], 0, h + 0.166 * gauge, 0, w * 0.151, 0.167 * gauge, d * 0.151);
}
