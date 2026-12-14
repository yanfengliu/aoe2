import { studioPart, studioPiece } from './regaliaTrim.mjs';
import { team, trim, slate } from './joinery.mjs';
const { cos, sin, max, abs } = Math;
const head = 'Head',
  steel = 0x808e98,
  iron = 0x394149,
  light = 0xbcbdba,
  gold = 0xbf924f;
const bronze = 0x895734,
  hide = 0x794127,
  brown = 0x472820,
  thread = 0xd5ac73;

function morion(g, h, raised, finish) {
  // Sweep the brim up at the front and back. A separate tapered comb
  // grows out of the crown and narrows again behind the head.
  const rings = [
    [75, 86, iron],
    [101, 112, iron],
    [90, 146, iron],
    [83, raised ? 151 : 176, steel],
    [85, raised ? 153 : 182, gold],
    [91, raised ? 156 : 181, light],
    [96, raised ? 148 : 165, steel],
    [114, 121, iron],
    [118, 122, gold],
    [123, 120, iron],
    [126, 118, steel],
    [139, 117, steel],
    [166, 106, steel],
    [192, 83, steel],
    [213, 51, light],
    [222, 25, steel],
    [222, 0, iron],
  ];
  g.strip(
    rings.length,
    26,
    (i, t) => {
      const [y, w, c] = rings[i];
      const lift = max(0, w - 119),
        fold = raised ? cos(t) ** 6 : 0;
      const d = w * 1.062 + lift * 0.724 * fold;
      return g.point(
        h.x + w * sin(t),
        h.y + y + lift * (raised ? fold * 1.872 - 0.243 : 0.238) + cos(t) * max(129 - y, 0) * (raised ? 0.378 : 1.03),
        h.z - 13 + cos(t) * d - 0.173 * max(0, y - 134),
        c,
        head,
        0.97 + 0.052 * sin(6 * t - 0.21 * i),
      );
    },
    false,
    'end',
  );
  finish('metal');
  if (raised) {
    const path = [
      [110, 130, 10],
      [93, 160, 21],
      [59, 198, 39],
      [24, 229, 53],
      [-19, 240, 55],
      [-64, 222, 56],
      [-99, 194, 43],
      [-132, 160, 25],
      [-139, 119, 9],
    ];
    g.strip(
      path.length,
      10,
      (i, t) => {
        const [z, y, r] = path[i],
          a = (i / (path.length - 1)) * Math.PI;
        return g.point(
          h.x + sin(t) * (14 + 5 * sin(a)),
          h.y + y + cos(t) * r * sin(a),
          h.z + z + cos(t) * r * cos(a),
          cos(t) > 0.76 ? gold : steel,
          head,
        );
      },
      true,
    );
    finish('metal');
  }
  for (let i = -6; i <= 6; i++) {
    const t = i * 0.43;
    g.blob(head, gold, h.x + 118 * sin(t), h.y + 122, h.z - 12 + 126 * cos(t), 4, 4, 5, 6, 4);
  }
  finish('gold');
}

function hood(g, h, p, finish) {
  const dark = p.silk ? 0x233631 : brown;
  const wool = p.silk ? 0x384d46 : hide;
  // A gathered hood under the woven crown, or a turned leather band
  // under the stitched cap. Taper the opening toward the cheek.
  const rows = [
    [-84, 70, 67, dark],
    [-67, 94, 87, wool],
    [-42, 108, 96, dark],
    [3, 118, 109, wool],
    [38, 121, 119, wool],
    [79, 128, 122, dark],
    [88, 131, 128, bronze],
    [95, 132, 133, wool],
    [108, 130, 133, wool],
    [117, 126, 132, thread],
    [120, 122, 133, dark],
    [135, 117, 124, wool],
    [162, 114, 114, wool],
    [189, 91, 94, wool],
    [207, 59, 61, wool],
    [215, 27, 32, brown],
    [218, 0, 0, dark],
  ];
  g.strip(
    rows.length,
    26,
    (i, t) => {
      const [y, w, d, c] = rows[i];
      const lift = max(0, 118 - y);
      const front = max(0, cos(t) + 0.213);
      const fold = sin(t * 9 + 0.381 * i) * 3;
      const veil = p.silk ? 1 : 0.16;
      const a = y + (1 - veil) * lift * 0.816 + veil * lift * Math.min(0.969, front * 1.612);
      return g.point(h.x + (w + fold) * sin(t), h.y + a + fold, h.z - 21 + (d + fold) * cos(t) - 0.173 * lift, c, head);
    },
    false,
    'end',
  );
  finish(p.silk ? 'cloth' : 'leather');
  if (p.silk) {
    const hat = studioPart('ronin-wanderer', 'KasaHat');
    studioPiece(g, hat, head, (_, c) => (q) => {
      const shade = c === 0xc9543c ? 0x996238 : c === 0x2d3336 ? slate : 0xe7bd78;
      return [h.x + q.x * 484, h.y + 154 + q.y * 515 + q.z * 27, h.z - 10 + q.z * 499, shade];
    });
    finish('cloth');
    for (const s of [-1, 1]) {
      g.tube(
        head,
        trim,
        [
          [127, 142, 12],
          [98, 19, 39],
          [89, -39, 41],
          [64, -72, 64],
          [0, -88, 57],
        ].map(([x, y, z]) => [h.x + s * x, h.y + y, h.z + z, 6]),
        6,
      );
    }
    finish('cloth');
  } else {
    g.strip(4, 22, (i, t) => {
      const y = [105, 109, 117, 119][i];
      return g.point(
        h.x + 132 * sin(t),
        h.y + y + 7 * sin(2 * t),
        h.z - 21 + 137 * cos(t),
        i === 0 ? slate : team,
        head,
      );
    });
    finish('cloth');
    for (let i = 0; i < 6; i++) {
      const t = (i * Math.PI) / 3;
      g.tube(
        head,
        bronze,
        [
          [123, 124],
          [145, 121],
          [173, 110],
          [191, 89],
          [210, 50],
          [217, 22],
          [219, 3],
        ].map(([y, r]) => [h.x + r * sin(t), h.y + y, h.z - 21 + (r + 4) * cos(t), 3.5]),
        5,
      );
    }
    finish('leather');
  }
}
export function headpiece(g, p, finish) {
  const h = p.pose(head);
  if (p.ride || p.mail) morion(g, h, p.ride, finish);
  else hood(g, h, p, finish);
}
