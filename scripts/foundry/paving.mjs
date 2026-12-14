import { markSurface } from './finishes.mjs';
import { Faces } from './faces.mjs';
import { box, group } from './joinery.mjs';

const sandstone = [0xa18e79, 0xa28e79, 0x927d70, 0xae9b87, 0x968576, 0x9c8b79, 0xa5957d, 0xb4a18b];
const edge = [0x937e6b, 0x9f8e73, 0x847661, 0x907d65, 0x96846b, 0xa18c74, 0x86725e];
const soil = [0x7f6e53, 0x7a684f, 0x776349, 0x77644a, 0x836d55, 0x725e41, 0x8a7359];

function midpoint(a, b) {
  return a.map((v, i) => (v + b[i]) * 0.5);
}

// Fit the projecting edge stones to the field of flags. The outermost toes
// stay on the old footprint. Recess the upper edges and bury the lower
// ones in earth. Adjacent blocks share their entire end profile.
function coping(f, w, d, raised) {
  const rim = [];
  for (let side = 0; side < 4; side++) {
    const width = side % 2 ? d : w,
      depth = side % 2 ? w : d;
    const count = side % 2 ? 12 : 13;
    for (let i = 0; i <= count; i++) {
      const k = rim.length;
      const across = i / count - 0.5;
      const corner = i === 0 || i === count;
      const offset = corner ? 0 : Math.sin(k * 7.174) * 0.047;
      const point = (inset, rise, cut) => {
        const a = across * (width - 2 * cut) + offset;
        const b = depth * 0.5 - inset;
        return side === 0 ? [a, rise, b] : side === 1 ? [b, rise, -a] : side === 2 ? [-a, rise, -b] : [-b, rise, a];
      };
      // Leave a flat landing in front of the church steps.
      const stair = side === 0 && Math.abs(across) < 0.21;
      const soilLine =
        i % 5 === 3 ? 0 : (0.025 + 0.022 * Math.sin(k * 17.25)) * (stair && raised ? 0.126 : stair ? 0.38 : 1);
      const setBack = stair ? 0.016 : 0.047 + 0.003 * Math.cos(k * 5.236);
      const toe = point(soilLine, 0, 0.148);
      const shoulder = point(soilLine + setBack, 0.075 + 0.008 * Math.sin(k * 8.18), 0.191);
      const lip = point(
        soilLine + setBack + (stair ? 0.013 : 0.026),
        stair ? 0.178 : 0.175 + 0.004 * Math.sin(k * 33.25),
        0.212,
      );
      const inner = point(0.271, 0.177 + 0.004 * Math.sin(k * 8.313), 0.314);
      const block = { toe, shoulder, lip, inner };
      // The high western foundations retain their original backing.
      // Rebate three shallow risers into the front run of coping.
      if (raised && stair) {
        block.steps = [
          toe,
          point(soilLine + 0.003, 0.059, 0.173),
          point(0.052, 0.059, 0.191),
          point(0.057, 0.119, 0.195),
          point(0.136, 0.119, 0.205),
          point(0.141, 0.185, 0.217),
          inner,
        ];
      }
      rim.push(block);
    }
  }
  for (const [k, a] of rim.entries()) {
    const b = rim[(k + 1) % rim.length];
    if (a.steps || b.steps) {
      // Continue the full course into the flanking stones so the
      // transition has neither an exposed side nor a raised end cap.
      const profile = ({ steps, toe, shoulder, lip, inner }) =>
        steps ?? [toe, midpoint(toe, shoulder), shoulder, midpoint(shoulder, lip), lip, midpoint(lip, inner), inner];
      const left = profile(a),
        right = profile(b);
      for (let j = 0; j < 6; j++) {
        const palette = j === 0 ? soil : j % 2 === 1 ? sandstone : edge;
        f.quad(palette[(k * 5 + j * 2) % palette.length], left[j], right[j], right[j + 1], left[j + 1]);
      }
      continue;
    }
    f.quad(soil[(k * 5) % soil.length], a.toe, b.toe, b.shoulder, a.shoulder);
    f.quad(edge[(k * 3) % edge.length], a.shoulder, b.shoulder, b.lip, a.lip);
    f.quad(sandstone[(k * 7) % sandstone.length], a.lip, b.lip, b.inner, a.inner);
  }
}

export function paving(parent, w, d, raised = false) {
  // A low sill lets the forecourt meet the road in one stride. Keep
  // the original irregular stone outlines at every entrance.
  const rise = raised ? 0.18 : 0.052;
  const g = group(parent);
  g.scale.y = rise / 0.18;
  const stone = new Faces();
  coping(stone, w, d, raised);
  box(g, 0x78695a, 0, 0.083, 0, w - 0.42, 0.166, d - 0.42);
  const width = w - 0.55,
    depth = d - 0.55;
  const rows = 12,
    columns = 10;
  for (let row = 0; row < rows; row++) {
    const shift = (row % 2) * 0.5;
    const z0 = depth * (row / rows - 0.5) + 0.005;
    const z1 = depth * ((row + 1) / rows - 0.5) - 0.005;
    const x = (col) =>
      width * (Math.max(0, Math.min(columns, col - shift)) / columns - 0.5) +
      (col === 0 || col >= columns + shift ? 0 : 0.041 * Math.sin(row * 417 + col * 51));
    for (let col = 0; col < columns + shift; col++) {
      const x0 = x(col) + 0.005,
        x1 = x(col + 1) - 0.005;
      if (z0 > -0.921 && z1 < 0.69 && x0 > -1.599 && x1 < 1.599) continue;
      const tint = sandstone[Math.abs((row * 841 + col * 53 + row * col * 6) % sandstone.length)];
      const y = 0.18 + 0.005 * Math.cos(row * 125.7 + col * 73.86);
      stone.quad(tint, [x0, y, z0], [x0, y + 0.003, z1], [x1, y, z1], [x1, y - 0.003, z0]);
    }
  }
  stone.addTo(g);
  markSurface(g, 'stone');
  return rise;
}
