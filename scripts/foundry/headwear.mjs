import { team, trim } from './joinery.mjs';
const { sin, cos } = Math;

export function headwear(g, id) {
  const straw = id === 'farmer';
  const steel = 0x77808a,
    iron = 0x42474e,
    gilt = 0xb48c52,
    wheat = 0xd6a34f;
  const rows = straw
    ? [
        [138, 77, 0x735334],
        [122, 171, 0x8a642d],
        [119, 202, 0xb08442],
        [121, 204, wheat],
        [125, 201, 0x926327],
        [129, 193, 0xd7a956],
        [133, 154, 0xbf913d],
        [143, 106, wheat],
        [146, 107, 0x836639],
        [150, 107, team],
        [160, 105, team],
        [164, 105, trim],
        [167, 102, wheat],
        [183, 98, 0xc29545],
        [207, 91, wheat],
        [218, 87, 0xe2b960],
        [222, 74, wheat],
        [211, 43, 0xb6843c],
        [207, 0, 0xa97431],
      ]
    : [
        [143, 89, iron],
        [128, 166, iron],
        [129, 171, steel],
        [133, 172, steel],
        [137, 169, iron],
        [136, 161, steel],
        [147, 109, steel],
        [148, 105, iron],
        [162, 104, iron],
        [164, 103, steel],
        [182, 96, steel],
        [202, 81, steel],
        [217, 61, steel],
        [225, 37, steel],
        [229, 17, iron],
        [232, 0, iron],
      ];
  g.strip(
    rows.length,
    30,
    (i, t) => {
      const [y, r, color] = rows[i];
      const flex = straw ? (r > 112 ? 8 * cos(3 * t) + 3 * sin(t) : 2 * cos(t * 5)) : 0;
      return g.point(
        r * sin(t),
        y + flex + 7 * cos(t),
        r * 1.079 * cos(t) - 3,
        color,
        'Head',
        straw && color !== team && color !== trim ? 0.938 + 0.061 * cos(t * 13) : 1,
      );
    },
    false,
    'end',
  );
  if (!straw) {
    for (let j = 0; j < 11; j++) {
      const a = (j * 6.283) / 11;
      g.blob('Head', gilt, 104 * sin(a), 155 + 7 * cos(a), 112 * cos(a) - 3, 4.4, 4.4, 4.4, 6, 4);
    }
  }
}
// Tuck the edge behind each ear and turn it under the bun.
export function kerchief(g) {
  const hem = 0xdcd1b3;
  g.strip(
    15,
    33,
    (j, t) => {
      const c = cos(t),
        s = sin(t);
      const start = 1.012 * c - 0.543;
      const v = Math.max(0, (j - 1) / 13);
      const a = start + (Math.PI / 2 - start) * v;
      const rib = [-14, 6, 4, 7, 5, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0][j];
      const fold = (3.011 * sin(t * 15 - 11 * v) + 2.17 * cos(t * 9 + 5 * v)) * (1 - j / 14);
      const w = 102 + rib + fold;
      const dye = j < 3 ? hem : j === 3 ? trim : team;
      return g.point(
        s * w * cos(a),
        94 + (122 + rib + fold) * sin(a),
        -9 + c * (119 + rib + fold) * cos(a),
        dye,
        'Head',
        1,
      );
    },
    false,
    'end',
  );
}

const bindings = {
  villager: [-78, 0xdfc99c],
  farmer: [-78, 0xceaf7a],
  matron: [-68, 0xf2dfb4],
  janissary: [-73, 0x763a23],
  warrior: [-73, 0x875235],
  samurai: [-82, 0x624332],
  friar: [-78, 0xc59e64],
};
export function collar(g, id) {
  const binding = bindings[id];
  if (!binding) return;
  const [y, pigment] = binding;

  const rows = [
    [-62, 68, pigment],
    [-23, 103, pigment],
    [1, 94, pigment],
    [9, 83, pigment],
    [13, 79, pigment],
    [24, 73, pigment],
    [25, 56, pigment],
    [17, 44, pigment],
  ];
  g.strip(rows.length, 22, (i, t) => {
    const [dy, w, tint] = rows[i];
    const c = cos(t);
    const x = w * sin(t);
    const front = Math.max(0, c);
    return g.point(
      x,
      y + dy - front * (id === 'matron' ? 18 : 9),
      0.842 * c * w - 6 + (id !== 'matron' ? [0, 6, 8, 4, 3, 0, 0, 0][i] * front * front : 0),
      tint,
      ['Spine2', 'Neck', i / 8],
      0.938 + 0.057 * sin(t * 13),
    );
  });
}
