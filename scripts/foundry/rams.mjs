// Timber siege engines, in metres. +Z is the business end. All three
// carriages use the same wheelset and the same two swing bearings.
import { Box3, Vector3 } from 'three';
import { carve } from './carve.mjs';

const oak = [0x673723, 0x904e29, 0xc28248, 0x895131, 0x673d2a, 0x754428, 0x9b5d34, 0x542e21];
const dark = [0x402825, 0x613726, 0x89583b, 0x663a23, 0x543022, 0x513626, 0x71422a, 0x382822];
const iron = [0x252937, 0x676c78, 0x434854, 0x666c75, 0x4c515a, 0x303340, 0x373741, 0x20212b];
const gilt = [0x874c23, 0xd39b4c, 0xfbe5ad, 0xb3732c, 0xe3b457, 0xa05d28, 0xc7873e, 0x794529];
const dye = 0x256bb5;

function sculpt(make, frame) {
  return carve(
    ({ face }) => {
      // Emit one contiguous run per finish, including the heads of pins.
      const surfaces = new Map();
      function panel(material, tint, ...points) {
        if (!surfaces.has(material)) surfaces.set(material, []);
        surfaces.get(material).push([tint, ...points]);
      }
      function join(material, palette, a, b) {
        for (let i = 0; i < a.length; i++) {
          const j = (i + 1) % a.length;
          panel(material, palette[i % palette.length], a[i], b[i], b[j], a[j]);
        }
      }
      // A flat bevel catches light along hand-hewn edges and metal straps.
      function bar(mat, palette, start, end, width, depth = width, bevel = 0.011) {
        const axis = new Vector3().subVectors(new Vector3(...end), new Vector3(...start)).normalize();
        const across = Math.abs(axis.y) > 0.96 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
        const u = across.cross(axis).normalize(),
          v = u.clone().cross(axis);
        const w = width / 2,
          h = depth / 2,
          b = Math.min(bevel, 0.65 * w, 0.65 * h);
        const corners = [
          [b - w, -h],
          [w - b, -h],
          [w, b - h],
          [w, h - b],
          [w - b, h],
          [b - w, h],
          [-w, h - b],
          [-w, b - h],
        ];
        const cut = (o) =>
          corners.map(([x, y]) => new Vector3(...o).addScaledVector(u, x).addScaledVector(v, y).toArray());
        const a = cut(start),
          bEnd = cut(end);
        panel(mat, palette[1], ...a);
        join(mat, palette, a, bEnd);
        panel(mat, palette[2], ...bEnd.reverse());
      }
      make({ panel, bar, join });
      for (const [material, faces] of surfaces) for (const points of faces) face(material, ...points);
    },
    {
      frame,
      hull: !!frame,
      paint: (hex) => (hex === dye ? [0x6580a6, 0.977] : [hex, 0]),
    },
  );
}

function carriage({ bar }, level) {
  for (const s of [-1, 1]) {
    const x = s * 0.367;
    bar('wood', dark, [x, 0.327, -0.89], [x, 0.327, 0.875], 0.151, 0.151);
    bar('wood', oak, [x, 0.67, -0.882], [x, 0.67, 0.902], 0.084, 0.088);
    for (const z of [-0.602, 0.602]) {
      bar('metal', iron, [x, 0.307, z - 0.05], [x, 0.307, z + 0.05], 0.177, 0.191);
      bar('wood', oak, [x, 0.347, z], [x, 1.332, z * 0.86], 0.139, 0.126);
      bar('metal', iron, [x, 0.47, z], [x, 0.565, z - 0.014 * Math.sign(z)], 0.154, 0.158);
      const side = Math.sign(z);
      bar('wood', dark, [x, 0.64, z * 0.225], [x, 1.17, side * 0.541], 0.092, 0.077);
      bar('wood', dark, [x, 0.64, side * 0.855], [x, 1.17, side * 0.541], 0.074, 0.077);
      bar('metal', iron, [s * 0.395, 0.684, z * 0.955], [s * 0.469, 0.684, z * 0.955], 0.055);
      bar('metal', level === 3 ? gilt : iron, [s * 0.4, 1.12, 0.54 * side], [s * 0.47, 1.12, 0.54 * side], 0.067);
    }
  }
  // Offset ends and vary the species and stain of the floor planks.
  for (let i = 0; i < 10; i++) {
    const z = (i - 4.5) * 0.165,
      stagger = Math.sin(9.6 * i) * 0.019;
    bar('wood', i % 3 ? oak : dark, [-0.446 + stagger, 0.43, z], [0.44 + stagger, 0.43, z], 0.16, 0.081);
  }
  for (const z of [-0.52, 0.52]) {
    bar('wood', dark, [-0.532, 1.29, z], [0.532, 1.29, z], 0.136, 0.108);
    for (const s of [-1, 1]) {
      const x = s * 0.196;
      bar('metal', iron, [x - 0.04, 1.29, z], [x + 0.04, 1.29, z], 0.153, 0.135);
    }
  }
}

function cover({ panel, bar }, level) {
  const edge = 0.574 + 0.03 * level,
    crest = 1.575 + 0.038 * level;
  const fall = (crest - 1.216) / edge;
  const stone = [0x48515b, 0x687783, 0x414850, 0x596671, 0x67737e, 0x4e545c];
  const hide = [0xbc854b, 0xca9557, 0xa67043, 0xd29c60, 0xb6783c, 0xaf773f];
  const dressed = [0x895730, 0x985c32, 0xa86936, 0x734630, 0x8c5630, 0x9c633d];
  for (const s of [-1, 1]) {
    const point = (u, z, rise) => [s * u, crest - fall * u + rise, z];
    const face = (m, c, ...v) => panel(m, c, ...(s > 0 ? v : v.reverse()));
    // Scribe a closed plate, including a dark underside and a worn
    // leading bevel. Each course stands proud of the one below it.
    function sheet(material, color, l, r, a, b, rise, thickness, worn, seam = 0) {
      const rim = [point(l, a, rise), point(l, b, rise), point(r, b + seam, rise), point(r, a + seam, rise)];
      if (s < 0) rim.reverse();
      const back = rim.map(([x, y, z]) => [x, y - thickness, z]);
      panel(material, color, ...rim);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        panel(material, i === 1 ? worn : 0x39291f, rim[i], back[i], back[j], rim[j]);
      }
      panel(material, 0x483126, ...back.reverse());
    }
    const pads = level === 3 ? 3 : 1;
    const segments = level === 2 ? 11 : 7;
    for (let i = 0; i < segments; i++) {
      const a = (1.896 * i) / segments - 0.948,
        b = (1.896 * (i + 1)) / segments - 0.948;
      for (let j = 0; j < pads; j++) {
        const u = (edge * j) / pads;
        const v = (edge * (j + 1)) / pads + 0.012 * Math.sin(14 * i + 2 * j);
        const tint = (level === 1 ? hide : level === 2 ? dressed : stone)[(i + 3 * j + (s + 1)) % 6];
        const rise = -0.014 * j + 0.004 * Math.sin(8 * i - j);
        sheet(
          level === 1 ? 'leather' : level === 2 ? 'wood' : 'metal',
          tint,
          u,
          v + 0.014,
          a + 0.002,
          b - 0.002,
          rise,
          0.047,
          level === 3 ? 0xabb8c2 : 0xd89d60,
          0.005 * Math.cos(i * 3),
        );
      }
    }
    for (const z of [-0.943, 0.943]) {
      bar('wood', dark, [0, crest - 0.047, z], [s * (edge + 0.034), 1.161, z], 0.093, 0.105);
    }
    bar('wood', oak, [s * (edge - 0.054), 1.18, -0.974], [s * (edge - 0.054), 1.18, 0.974], 0.081, 0.088);
    // The wider metal edge bands and rows of rivets remain visible
    // from above when the wooden trestle is hidden behind the roof.
    for (const z of [-0.89, 0.89]) {
      const width = level === 3 ? 0.087 : 0.052;
      sheet(
        level === 1 ? 'leather' : 'metal',
        level === 1 ? 0x714125 : 0x38424b,
        0.005,
        edge + 0.024,
        z - width,
        z + width,
        0.026,
        0.064,
        0x9babb6,
      );
      for (const u of [0.109, 0.329, edge - 0.049]) {
        const pin = point(u, z, 0.03);
        bar('metal', level > 1 ? gilt : iron, point(u, z, 0.012), [pin[0] + s * 0.008, pin[1] + 0.018, z], 0.038);
      }
    }
    if (level > 1) {
      for (const z of [-0.543, 0.543]) {
        sheet('metal', 0x32373f, 0.012, edge + 0.014, z - 0.044, z + 0.044, 0.019, 0.065, 0xc3cbd2);
        for (const u of [0.143, 0.37, edge - 0.047]) {
          bar('metal', iron, point(u, z, 0.015), point(u, z, 0.043), 0.033);
        }
      }
      bar('metal', iron, [s * edge, 1.172, -0.973], [s * edge, 1.172, 0.973], 0.047, 0.092);
    }
    if (level === 3) {
      // Riveted side protection stops above the turning wheels.
      for (let j = 0; j < 6; j++) {
        const z = (j - 2.5) * 0.284,
          x = s * 0.465;
        const bottom = 0.715 + 0.018 * Math.sin(j + 4 * s);
        face(
          'metal',
          stone[(j + 3) % 6],
          [x, bottom + 0.055, z - 0.137],
          [x, 1.18, z - 0.137],
          [x, 1.18, z + 0.137],
          [x, bottom + 0.055, z + 0.137],
          [x, bottom, z + 0.084],
          [x, bottom, z - 0.084],
        );
        bar('metal', gilt, [x, 1.065, z], [s * 0.505, 1.065, z], 0.053);
        for (const u of [0.145, 0.345, 0.562]) {
          bar('metal', iron, point(u, z, -0.029), point(u, z, 0.018), 0.031);
        }
      }
      bar('metal', iron, [s * 0.46, 0.716, -0.87], [s * 0.46, 0.716, 0.87], 0.073, 0.068);
    }
    // A separate saddle cloth wraps the eave. The white broken chevron
    // is pieced into the cloth, leaving the dyed field uninterrupted.
    const w = 0.315,
      hem = edge + 0.047;
    sheet('cloth', dye, 0, hem, -w, w, 0.06, 0.036, 0x334973);
    // Pleats hang unevenly from the lip, down to the woven gold trim.
    function pleat(i) {
      const z = (i / 6 * 2 - 1) * w;
      const x = s * (hem + (i % 2 ? 0.016 : -0.007));
      const y = 1.017 + Math.sin(i * 4.8 + s) * 0.018 + 0.11 * Math.abs(z);
      return [point(hem, z, 0.06), [x, y + 0.044, z], [x, y, z]];
    }
    for (let i = 0; i < 6; i++) {
      const a = pleat(i), b = pleat(i + 1);
      face('cloth', dye, a[1], a[0], b[0], b[1]);
      face('cloth', 0xe6b856, a[2], a[1], b[1], b[2]);
    }
    for (const z of [-w, w]) {
      sheet('cloth', 0xe5b752, 0.016, hem + 0.004, z - 0.027, z + 0.027, 0.065, 0.048, 0xc4873b);
    }
    const stitch = (u, z) => point(u * edge, z, 0.068);
    face('cloth', 0xfff2d7, stitch(0.215, -0.162), stitch(0.215, -0.038), stitch(0.553, 0.17), stitch(0.553, 0.048));
    face('cloth', 0xf8e6bf, stitch(0.553, 0.048), stitch(0.553, 0.17), stitch(0.891, -0.038), stitch(0.891, -0.162));
  }
  bar(
    level === 1 ? 'wood' : 'metal',
    level === 1 ? dark : iron,
    [0, crest + 0.035, -1],
    [0, crest + 0.035, 1],
    0.13,
    0.107,
  );
  for (const z of [-0.895, -0.327, 0.327, 0.895]) {
    bar('metal', level === 3 ? gilt : iron, [0, crest + 0.041, z - 0.03], [0, crest + 0.041, z + 0.03], 0.148, 0.119);
  }
}

function mallet({ panel, join, bar }) {
  // A real taper, bark flats and broad forged bands. The iron shoe
  // widens at the shoulder before returning to a bright battered lip.
  const ring = (z, r, roughness = 0) =>
    Array.from({ length: 12 }, (_, i) => {
      const a = ((i + 0.5) * Math.PI) / 6;
      const size = r + Math.sin(i * 11.2 + 0.27) * roughness;
      return [Math.cos(a) * size, -Math.sin(a) * size, z];
    });
  const butt = ring(-1.144, 0.146, 0.009),
    nose = ring(1.15, 0.169, 0.006);
  join('wood', [0xad6b36, 0x995125, 0x794422, 0x674024, 0x804226, 0x8d4925, 0xb4763e, 0xd69b55, 0xb17a47], butt, nose);
  panel('wood', 0xe4ae72, ...butt);
  for (const [z, r] of [
    [-1.147, 0.098],
    [-1.15, 0.058],
    [-1.153, 0.045],
  ])
    panel('wood', r === 0.058 ? 0xe6aa61 : 0x96582b, ...ring(z, r, 0.006));
  for (const [z, w, r] of [
    [-1.015, 0.098, 0.179],
    [-0.52, 0.141, 0.188],
    [0.52, 0.141, 0.19],
    [0.927, 0.074, 0.192],
  ]) {
    const start = ring(z - w / 2, r),
      end = ring(z + w / 2, r);
    join('metal', iron, start, end);
    panel('metal', 0x4a4a48, ...start);
    panel('metal', 0x747474, ...end.reverse());
  }
  for (const z of [-0.52, 0.52]) bar('metal', iron, [-0.235, 0, z], [0.235, 0, z], 0.078);
  const profile = [
    [1.064, 0.18],
    [1.094, 0.231],
    [1.16, 0.231],
    [1.188, 0.204],
    [1.28, 0.222],
    [1.355, 0.201],
    [1.405, 0.157],
  ];
  const finish = [iron, gilt, iron, iron, [0x777c82, 0x90959b, 0x676768], [0xbec3c6, 0x999c9c, 0xe1d8c8]];
  let prev = ring(...profile[0]);
  for (let i = 1; i < profile.length; i++) {
    const next = ring(...profile[i], i > 4 ? 0.006 : 0);
    join('metal', finish[i - 1], prev, next);
    prev = next;
  }
  panel('metal', 0x797a7a, ...prev.reverse());
}

function sling({ bar }) {
  for (const s of [-1, 1]) {
    const x = s * 0.195;
    bar('metal', iron, [x, 0, 0], [x, -0.51, 0], 0.071, 0.042);
    for (const y of [0, -0.51]) {
      bar('metal', iron, [s * 0.174, y, 0], [s * 0.224, y, 0], 0.123, 0.123, 0.031);
      bar('metal', gilt, [s * 0.222, y, 0], [s * 0.246, y, 0], 0.064, 0.064, 0.018);
    }
  }
}

function body(level) {
  const frame = new Box3(new Vector3(-0.74, 0, -1.04), new Vector3(0.74, 1.738 + 0.025 * level, 1.04));
  const model = sculpt((tools) => {
    carriage(tools, level);
    cover(tools, level);
  }, frame);
  model.axles = [
    { x: 0, z: -0.602 },
    { x: 0, z: 0.602 },
  ];
  return model;
}

export function rams() {
  return { ram: body(1), cappedRam: body(2), siegeRam: body(3), ramLog: sculpt(mallet), ramSling: sculpt(sling) };
}
