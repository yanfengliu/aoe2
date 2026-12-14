import { Mesh, MeshStandardMaterial } from 'three';
import { Anatomy } from './anatomy.mjs';
import { recipe } from './studio.mjs';
import { studioPiece } from './regaliaTrim.mjs';

// The artwork is assembled in a neutral vertical frame. Wrist placement
// belongs to the costume, independent of the animation or surface finish.
const prop = 'prop',
  brass = 0xd4a052,
  bronze = 0xa17135,
  edge = 0xc4d0d7,
  blue = 0x516572;
function sculpt() {
  return new Anatomy([{ name: prop }]);
}
function finish(g, angle = 0) {
  const geometry = g.geometry().deleteAttribute('joints');
  geometry.rotateY(angle);
  return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true }));
}

// Keep the cord, bosses and ornaments from the studio model. Different
// uniforms have different patina, pommel shapes and facing patterns.
function ornaments(g, style) {
  const model = recipe('knight-broadsword-rack').getObjectByName('BroadSword');
  model.removeFromParent();
  model.position.set(0, 0, 0);
  const plain = style === 'plain',
    tall = style === 'court';
  function tint(c) {
    if (c === 0xd9a43b) return plain ? 0x8c9090 : brass;
    if (c === 0x3e878e) return tall ? 0x426c77 : brass;
    if (c === 0x25282a) return 0x382524;
    return style === 'lacquer' ? 0x92371f : 0x76523a;
  }
  studioPiece(g, model, prop, (m, c) => {
    const x = m.position.x;
    if (x > 0 || (x > -0.46 && !plain && !tall)) return;
    const color = tint(c);
    // Keep the relief outside the curled fingers after the decoder
    // places the bottom of the artwork on its local origin.
    const lift = x > -0.46 ? 0.009 : 0;
    const scale = x < -0.75 ? 0.315 : x > -0.46 ? 0.462 : 0.369;
    return (p) => [-p.y * scale, (p.x + 0.887) * 0.477 + lift, p.z * scale, color];
  });
  for (let j = 0; j < 6; j++) {
    const y = 0.062 + j * 0.024;
    g.tube(
      prop,
      style === 'lacquer' ? 0x48201e : 0x5e3928,
      Array.from({ length: 11 }, (_, i) => {
        const a = i * Math.PI * 0.2;
        return [0.0157 * Math.sin(a), y + 0.0013 * i, 0.0157 * Math.cos(a), 0.0012];
      }),
      4,
    );
  }
}
function brightwork(style) {
  const g = sculpt();
  ornaments(g, style);
  const tall = style === 'court',
    arc = style === 'lacquer';
  if (arc) {
    g.tube(
      prop,
      blue,
      [
        [0, 0.214, 0, 0.023],
        [0, 0.221, 0, 0.054],
        [0, 0.234, 0, 0.054],
        [0, 0.238, 0, 0.016],
      ],
      18,
    );
    g.tube(
      prop,
      brass,
      [
        [0, 0.227, 0, 0.055],
        [0, 0.231, 0, 0.055],
      ],
      18,
    );
  }
  // A continuous strip catches two different bands of sky light.
  const tones = [0xe1e3df, edge, 0x8a9ca9, 0x6c818e, 0x899aa6, edge];
  const outline = [
    [-1, 0],
    [-0.84, 0.47],
    [-0.27, 0.94],
    [0, 0.79],
    [0.27, 0.94],
    [0.84, 0.47],
  ];
  const h = tall ? 1.096 : arc ? 0.997 : 0.948;
  const profile = [
    [0.221, 0.032],
    [0.275, 0.032],
    [0.338, 0.029],
    [0.568, 0.024],
    [0.812, 0.021],
    [0.905, 0.017],
    [0.961, 0.011],
    [1, 0],
  ];
  g.strip(
    profile.length,
    12,
    (i, t, j) => {
      const [y, w] = profile[i];
      const u = (y - 0.221) / 0.779;
      const [v, a] = outline[j % 6];
      const side = j < 6 ? 1 : -1;
      return g.point(
        a * side * (0.0129 - 0.0038 * u),
        0.221 + u * (h - 0.221),
        (arc ? -0.061 * u * u : 0) + v * side * w * (arc ? 0.837 : 1),
        tall && j % 6 === 3 && i < 6 ? bronze : tones[j % 6],
        prop,
        0.926 + 0.074 * u,
      );
    },
    true,
    'end',
  );
  if (!arc)
    for (const s of [-1, 1]) {
      g.blob(prop, bronze, 0.026 * s, 0.236, 0, 0.005, 0.021, 0.022, 9, 5);
      g.blob(prop, tall ? 0x377d73 : blue, 0.029 * s, 0.236, 0, 0.003, 0.012, 0.012, 8, 4);
    }
  return finish(g, 0.528);
}
// The spotted mantle uses small pieces of green stone framed in dark
// raised lozenges. Keep this motif on the broad costume accessory as well.
function jade() {
  const g = sculpt();
  ornaments(g, 'jade');
  const ochre = 0x9c5733,
    dark = 0x352e30,
    jade = 0x47998c;
  g.tube(
    prop,
    ochre,
    [
      [0, 0.204, 0, 0.018],
      [0, 0.244, 0, 0.021],
      [0, 0.34, 0, 0.014, 0.048],
      [0, 0.52, 0, 0.014, 0.057],
      [0, 0.799, 0, 0.015, 0.062],
      [0, 0.849, 0, 0.015, 0.049],
      [0, 0.864, 0, 0.013, 0.031],
      [0, 0.868, 0, 0.001, 0.001],
    ],
    12,
  );
  for (const side of [-1, 1]) {
    g.tube(
      prop,
      dark,
      [
        [0, 0.326, 0.033 * side, 0.004],
        [0, 0.392, 0.05 * side, 0.011],
        [0, 0.661, 0.056 * side, 0.012],
        [0, 0.816, 0.059 * side, 0.01],
        [0, 0.852, 0.04 * side, 0.006],
      ],
      6,
    );
    for (let i = 0; i < 6; i++) {
      const y = 0.373 + i * 0.082;
      const edge = 0.049 + i * 0.00194;
      g.blob(prop, i % 2 ? 0x273c41 : 0x3a4544, 0, y, edge * side, 0.0087, 0.047, 0.023, 7, 5);
      const x = 0.014 * side;
      g.blob(prop, i % 2 ? bronze : brass, x, y, 0, 0.003, 0.036, 0.022, 6, 4);
      g.blob(prop, jade, x * 1.19, y, 0, 0.004, 0.026, 0.014, 5, 4);
    }
  }
  return finish(g, 1.047);
}
// The small fitted belt wallet and the larger back case share one
// studio source. Both are separate from the animated skin.
function beltCase() {
  const g = sculpt();
  const bag = recipe('ranger-quiver-harness').getObjectByName('BeltPouch');
  bag.removeFromParent();
  bag.position.set(0, 0, 0);
  studioPiece(g, bag, prop, (_m, c) => (q) => [
    q.x * 0.696,
    q.y * 0.668 + 0.083,
    q.z * 0.446,
    c === 0x9aaba9 ? brass : 0x643725,
  ]);
  // Rounded turn of the flap, with two loops and a brass clasp.
  const profile = [
    [-0.048, 0.061],
    [-0.048, 0.142],
    [-0.04, 0.156],
    [-0.012, 0.162],
    [0.033, 0.161],
    [0.046, 0.148],
    [0.049, 0.128],
    [0.05, 0.098],
    [0.048, 0.092],
  ];
  g.strip(profile.length, 16, (i, t) => {
    const [z, y] = profile[i],
      sa = Math.sin(t);
    return g.point(
      0.089 * Math.sign(sa) * Math.abs(sa) ** 0.35,
      y + 0.006 * Math.cos(t),
      z + 0.006 * Math.cos(t),
      i < 7 ? 0x995b32 : 0x693f28,
      prop,
    );
  });
  for (const side of [-1, 1]) {
    const x = side * 0.058;
    g.tube(
      prop,
      0x472b20,
      [
        [x, 0.015, 0.047, 0.008, 0.005],
        [x, 0.116, 0.056, 0.008, 0.006],
        [x, 0.163, 0.043, 0.009, 0.006],
        [x, 0.168, -0.034, 0.009, 0.005],
        [x, 0.091, -0.052, 0.01, 0.004],
      ],
      8,
    );
    g.blob(prop, brass, x, 0.062, 0.054, 0.008, 0.008, 0.004, 8, 5);
  }
  return finish(g, 0.91);
}

function quiver() {
  const g = sculpt();
  const model = recipe('ranger-quiver-harness').getObjectByName('QuiverBody');
  model.removeFromParent();
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  studioPiece(g, model, prop, (m, c) => {
    if (m.position.y > 0.32 || m.parent !== model) return;
    return (p) => [p.x * 0.692, (p.y + 0.41) * 0.648, p.z * 0.644, c === 0x5c4028 ? 0x663624 : 0x412421];
  });
  for (let i = 0; i < 2; i++) {
    const y = i ? 0.524 : 0.018;
    g.tube(
      prop,
      bronze,
      [
        [0, y - 0.01, 0, 0.119, 0.114],
        [0, y, 0, 0.125, 0.119],
        [0, y + 0.007, 0, 0.125, 0.119],
        [0, y + 0.012, 0, 0.111, 0.108],
      ],
      16,
    );
  }
  for (let j = 0; j < 15; j++) {
    const a = ((Math.PI * 2) / 15) * j;
    g.blob(
      prop,
      j % 3 ? 0xc68849 : brass,
      Math.sin(a) * 0.122,
      j % 3 ? 0.424 : 0.109,
      Math.cos(a) * 0.116,
      0.008,
      0.0075,
      0.008,
      6,
      4,
    );
  }
  for (let j = 0; j < 7; j++) {
    const a = j * 2.39996,
      r = 0.032 + 0.008 * j;
    const xx = r * Math.cos(a),
      zz = r * Math.sin(a);
    const h = 0.844 + 0.029 * (j % 4);
    const at = (y) => [xx * (1 + (y - 0.53) * 1.83), y, zz * (1 + (y - 0.53) * 1.83)];
    g.tube(
      prop,
      0x955f35,
      [
        [...at(0.48), 0.011],
        [...at(h), 0.01],
        [...at(h + 0.008), 0.0002],
      ],
      7,
    );
    for (const side of [-1, 1]) {
      const path = [
        [h - 0.196, 0],
        [h - 0.154, 0.026],
        [h - 0.053, 0.034],
        [h - 0.024, 0.032],
        [h - 0.021, 0],
      ];
      g.strip(
        path.length,
        5,
        (i, t) => {
          const [y, w] = path[i],
            [x, , z] = at(y);
          const u = side * (0.004 + 0.5 * w * (1 + Math.cos(t)));
          const v = Math.sin(t) * 0.004;
          return g.point(
            x + Math.cos(a) * u - Math.sin(a) * v,
            y,
            z + Math.sin(a) * u + Math.cos(a) * v,
            i === 2 ? 0xb49c76 : 0xe1d6b6,
            prop,
          );
        },
        side < 0,
        'start end',
      );
    }
  }
  return finish(g);
}
export function uniformProps() {
  return {
    quiver: quiver(),
    beltCase: beltCase(),
    jade: jade(),
    sidearm: brightwork('plain'),
    courtSteel: brightwork('court'),
    lacquer: brightwork('lacquer'),
  };
}
