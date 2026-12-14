// Shared ground contour for every view. Wind-scoured trees send out
// longer, narrower roots. The broad oak has a high, fluted shoulder.
import { Vector3 } from 'three';
import { angle, from } from './sprays.mjs';
import { TwigMesh } from './leaves.mjs';

// Number of major roots, reach beyond foot, rise, spread, palette.
const habit = {
  oak: [6, 0.104, 0.145, 0.028, 0x805c3e],
  elm: [5, 0.072, 0.132, 0.021, 0x755036],
  maple: [5, 0.063, 0.119, 0.019, 0x6e513c],
  birch: [4, 0.055, 0.081, 0.014, 0x918875],
  linden: [5, 0.085, 0.137, 0.022, 0x7b5337],
  pine: [5, 0.083, 0.108, 0.023, 0x75503b],
  fir: [5, 0.078, 0.113, 0.019, 0x664933],
  cedar: [6, 0.094, 0.152, 0.024, 0x795338],
};

// The two sides of a root fold over a common spine. The close model
// adds curved slopes above the same two lines where bark meets soil.
function ridge(g, spine, edges, end, dye, height, shoulder) {
  const tip = g.vertex(end, dye, 0.63);
  const hill = spine.map((p, i) => g.vertex(p, dye, 1.08 - i * 0.063));
  const collar = shoulder && g.vertex(shoulder, dye, 0.99);
  for (const [j, edge] of edges.entries()) {
    const side = j === 1;
    const rim = edge.map((p, i) => g.vertex(p, dye, 0.52 - 0.053 * i));
    let upper = hill;
    if (shoulder) {
      const curve = edge.map((p, i) => {
        const flank = spine[i].clone().lerp(p, 0.741);
        if (i === edge.length - 1) flank.lerp(spine[i - 1], 0.375);
        flank.y = Math.max(p.y + 0.0107 * height, p.y + 0.734 * (spine[i].y - p.y));
        return g.vertex(flank, dye, j ? 0.82 : 0.936);
      });
      g.face(collar, curve[0], hill[0], side);
      g.face(collar, rim[0], curve[0], side);
      for (let i = 0; i < curve.length - 1; i++) {
        g.face(hill[i], curve[i], hill[i + 1], side);
        g.face(hill[i + 1], curve[i], curve[i + 1], side);
      }
      g.face(hill.at(-1), curve.at(-1), tip, side);
      upper = curve;
    }
    for (let i = 0; i < rim.length - 1; i++) {
      g.face(upper[i], rim[i], upper[i + 1], side);
      g.face(upper[i + 1], rim[i], rim[i + 1], side);
    }
    g.face(upper.at(-1), rim.at(-1), tip, side);
  }
}

export function roots(kind, foot, radius, h) {
  const [n, reach, rise, girth, dye] = habit[kind];
  const mesh = [new TwigMesh(), new TwigMesh()];
  const seed = (dye % 127) * 0.551;
  for (let i = 0; i < n; ++i) {
    const phase = seed + i * angle;
    const yaw = seed + (i * 2 * Math.PI) / n + 0.233 * Math.cos(phase);
    const length = h * reach * (0.904 + 0.267 * Math.sin(phase));
    const width = h * girth * (0.98 + 0.219 * Math.cos(phase * 3));
    const depth = h * rise * (0.865 + 0.22 * Math.sin(phase * 5));
    const curl = Math.sin(phase * 2) * 0.44;
    const at = (d, k, y = 0) => from(foot, yaw + curl * k, d, y);
    const w = from(new Vector3(), yaw + Math.PI / 2, 1, 0);
    const shoulder = at(radius * 0.56, 0, depth);
    const knee = at(radius * 0.98, 0.04, depth * 0.495);
    const ankle = at(radius + length * 0.352, -0.084, depth * 0.198);
    const toe = at(radius + length * 0.848, 0.273, h * (0.0067 + 0.0027 * Math.sin(phase)));
    const spine = [knee, ankle, toe];
    const edges = [1, -1].map((sign) =>
      [at(radius * 0.715, 0), at(radius + length * 0.361, -0.082), at(radius + length * 0.928, 0.297)].map((point, k) =>
        point.addScaledVector(w, sign * width * [1.24, 0.793, 0.344][k]),
      ),
    );
    const tip = at(radius + length, 0.299);
    for (const [detail, g] of mesh.entries()) {
      ridge(g, spine, edges, tip, dye, h, detail ? shoulder : null);
      if (i % 2) continue;
      const side = i % 4 ? 1 : -1;
      const end = from(edges[side === 1 ? 0 : 1][1], yaw + side * (0.57 + 0.16 * Math.sin(phase)), 0.542 * length, 0);
      const fork = ankle.clone().lerp(end, 0.718);
      fork.y = foot.y + h * 0.0065;
      const banks = edges.map(([, p]) => [
        p.clone().lerp(edges[side === 1 ? 0 : 1][1], 0.49),
        p.clone().lerp(end, 0.871),
      ]);
      ridge(g, [ankle, fork], banks, end, dye, h, null);
    }
  }
  return mesh.map((g) => g.mesh());
}
