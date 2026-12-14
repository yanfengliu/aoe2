import { studioPart, studioPiece } from './regaliaTrim.mjs';
import { team } from './joinery.mjs';
const { sin, cos, abs, max } = Math;
const bright = 0xb9c3c9,
  pewter = 0x747f86,
  iron = 0x535a61,
  deep = 0x252d35;
const gold = 0xc69c56,
  bronze = 0x86542e;

// Both open helmets leave room for the original brow and upper eyelid.
// Drop the rolled rim beneath the ear only at the back of the head.
function crown(g, h, grand, finish) {
  const w = grand ? 1.064 : 0.991;
  const rows = [
    [72, 82, 95, deep],
    [94, 116, 117, deep],
    [99, 121, 128, bright],
    [108, 125, 127, iron],
    [119, 124, 129, grand ? bright : pewter],
    [130, 119, 124, iron],
    [137, 116, 124, grand ? pewter : iron],
    [156, 111, 118, grand ? bright : pewter],
    [183, 94, 105, grand ? bright : pewter],
    [209, 68, 75, pewter],
    [224, 35, 41, iron],
    [231, 8, 11, bright],
    [232, 0, 0, pewter],
  ];
  g.strip(
    rows.length,
    24,
    (i, t) => {
      const [y, r, d, c] = rows[i];
      const seam = i > 5 ? 1 + 0.016 * cos(6 * t) : 1;
      const dip = max(0, (118 - y) / 64) * cos(t);
      return g.point(
        h.x + w * r * seam * sin(t),
        h.y + y + dip * 42 - 0.09 * max(y - 148, 0) * (grand ? 0 : 1),
        h.z - 12 + d * seam * cos(t) - max(y - 165, 0) * 0.233,
        c,
        'Head',
        0.924 + 0.071 * cos(6 * t),
      );
    },
    false,
    'end',
  );
  finish('metal');
  g.strip(4, 26, (i, t) => {
    const r = [121, 126, 126, 122][i],
      y = [102, 104, 114, 116][i];
    return g.point(
      h.x + w * r * sin(t),
      h.y + y + 9 * cos(t),
      h.z - 12 + (r + 4) * cos(t),
      i === 0 ? bronze : grand ? gold : 0xb18c58,
      'Head',
    );
  });
  finish('gold');
}

function cheek(g, h, side, grand) {
  const rows = [
    [-67, 85, 37, 30, iron],
    [-57, 96, 41, 42, bright],
    [-32, 103, 37, 53, pewter],
    [6, 110, 24, 62, grand ? bright : iron],
    [48, 115, 12, 64, pewter],
    [96, 116, 10, 62, pewter],
    [121, 104, 9, 52, iron],
  ];
  g.strip(
    rows.length,
    12,
    (i, t) => {
      const [y, x, z, width, c] = rows[i];
      const f = cos(t);
      return g.point(h.x + side * (x + 9 * sin(t) - 14 * f * f), h.y + y + f * 8, h.z + z + width * f, c, 'Head');
    },
    side < 0,
  );
}

export function openHelm(g, p, finish) {
  const h = p.pose('Head');
  const grand = p.grand;
  crown(g, h, grand, finish);
  for (const s of [-1, 1]) cheek(g, h, s, grand);
  finish('metal');
  const hardware = studioPart('plumed-knight-helm', 'ArmetVisor');
  studioPiece(g, hardware, 'Head', (m) => {
    if (Math.abs(m.position.x) < 0.21) return;
    return (q) => [
      h.x + q.x * (grand ? 434 : 411),
      h.y + 77 + q.y * 465,
      h.z + 41 + q.z * 488,
      m.material.color.getHex() === 0x161c20 ? deep : gold,
    ];
  });
  if (grand) {
    // A separate raised crest turns from temple to nape.
    g.tube(
      'Head',
      gold,
      [
        [151, 105],
        [164, 100],
        [183, 88],
        [208, 56],
        [222, 19],
        [232, -14],
        [232, -37],
        [225, -66],
        [207, -97],
        [182, -121],
        [150, -131],
        [121, -141],
      ].map(([y, z]) => [h.x, h.y + y, h.z + z, y < 150 ? 5 : 7, 5.6]),
      8,
    );
  } else {
    // Fix a row of studs to the rolled rim.
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.393;
      g.blob('Head', gold, h.x + 125 * sin(a), h.y + 119, h.z - 12 + 130 * cos(a), 5, 5, 5, 6, 3);
    }
  }
  finish('gold');
  if (grand) {
    const relief = studioPart('medieval-knight', 'HelmVisor');
    studioPiece(g, relief, 'Head', (_, c) => (q) => {
      const x = q.x * 694;
      return [
        h.x + x,
        h.y + 164 + q.y * 319 - 0.00055 * x * x,
        h.z + 13 + q.z * 665 - 0.00463 * x * x,
        c === 0x161c20 ? deep : bright,
      ];
    });
    finish('metal');
  } else {
    const tab = studioPart('royal-guard', 'GuardShako');
    studioPiece(g, tab, 'Head', (m, c) => {
      if (c !== 0xe0b844 || m.position.y <= 0) return;
      return (q) => [h.x + q.x * 294, h.y + 109 + q.y * 298, h.z + 30 + q.z * 327, team];
    });
    finish('cloth');
  }
}
