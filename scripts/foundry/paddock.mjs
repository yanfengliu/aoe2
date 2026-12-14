import { Faces } from './faces.mjs';
import { barrel, box, fit, group, oak, round, timber, wood } from './joinery.mjs';
import { recipe } from './studio.mjs';

const earth = [0x977756, 0x997857, 0x9b7b59, 0x987858, 0x947353];
const straw = [0xd9ad63, 0xc7a05c, 0xca9852, 0xe1bf76, 0x9c713c];

// A rolled yard with a shallow shoulder that goes down to the soil.
// Keep the gate flat and the outermost foot of each bank on its lot.
export function yard(width, depth) {
  const root = group(),
    surface = new Faces();
  const halfX = width / 2,
    halfZ = depth / 2;
  const point = (side, t, inside) => {
    const w = side % 2 ? halfZ : halfX,
      d = side % 2 ? halfX : halfZ;
    const shoulder = 0.111;
    const s = inside ? shoulder : 0;
    const j = inside || t === 0 || t === 1 || t === 0.5 ? 0 : 0.008 * (1 + Math.sin(side * 17 + t * 51));
    const x = (2 * t - 1) * (w - s);
    const z = d - s - j;
    const y = inside ? 0.073 : 0;
    return [
      [x, y, z],
      [z, y, -x],
      [-x, y, -z],
      [-z, y, x],
    ][side];
  };
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 14; i++) {
      const a = point(side, i / 14, true),
        b = point(side, (i + 1) / 14, true);
      const p = point(side, i / 14, false),
        q = point(side, (i + 1) / 14, false);
      surface.quad(earth[(i + side) % 5], a, p, q, b);
    }
  }
  const at = (i, j) => {
    const jitter = i > 0 && j > 0 && i < 14 && j < 14;
    const u = (i + (jitter ? 0.271 * Math.cos(i * 137 + j * 9) : 0)) / 7 - 1;
    const v = (j + (jitter ? 0.27 * Math.sin(i * 18 + j * 21) : 0)) / 7 - 1;
    return [u * (halfX - 0.111), 0.073, v * (halfZ - 0.111)];
  };
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 14; j++) {
      const c = earth[(7 * i * i + j * 13 + i * j * 4) % 5];
      surface.quad(c, at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    }
  surface.addTo(root);
  return root;
}

export function rail(g, x, z, length, turn = 0) {
  const f = group(g, x, 0, z, turn);
  const radius = length / 2;
  for (const end of [-1, 1]) {
    const px = end * radius;
    box(f, wood, px, 0.289, 0, 0.064, 0.493, 0.067);
    box(f, 0x5a4737, px, 0.481, 0, 0.075, 0.035, 0.074);
    round(f, oak, px, 0.542, 0, 0.048, 0.049, 0.018, 4).rotation.y = Math.PI / 4;
  }
  for (const y of [0.207, 0.407]) {
    box(f, oak, 0, y, 0.012, length, 0.073, 0.044);
    for (const end of [-1, 1]) {
      box(f, 0x4a433a, end * (radius - 0.044), y, 0.036, 0.128, 0.029, 0.012);
      round(f, 0x89796b, end * (radius - 0.061), y, 0.045, 0.012, 0.014, 0.012, 5).rotation.x = Math.PI / 2;
    }
  }
  timber(f, wood, [-radius, 0.175, -0.015], [radius, 0.45, -0.015], 0.05, 0.026);
}

function bedding(g) {
  const litter = new Faces();
  for (let i = 0; i < 377; i++) {
    const theta = i * 41.39;
    const x = (i % 3 === 1 ? 1 : -1) * (0.704 + 0.488 * Math.cos(i * 6.819));
    const z = -0.269 + 0.8 * Math.sin(i * 1.884);
    const y = 0.082 + 0.051 * (0.5 + 0.5 * Math.sin(theta));
    const dir = Math.sin(i * 23.5);
    const length = 0.091 + 0.049 * Math.cos(i * 17.3);
    const dx = length * Math.cos(theta),
      dz = length * Math.sin(theta);
    const a = [x - dx, 0.074, z - dz],
      b = [x, y, z],
      c = [x + dx, y + 0.017 * dir, z + dz];
    const v = [x + dz * 0.094, y, z - dx * 0.094];
    const color = straw[i % straw.length];
    litter.triangle(color, a, b, v);
    litter.triangle(color, b, c, v);
  }
  litter.addTo(g);
}

// Reuse the carved sides and feet of the studio planter. Water sits below the lip.
export function fittings(g) {
  const trough = recipe('hydrangea-planter-trough');
  trough.getObjectByName('HydrangeaBlooms').removeFromParent();
  trough.getObjectByName('BronzePlaques').removeFromParent();
  // The planter ships with soil piled above a solid top slab. Remove
  // both before laying four separate curb stones and the water below.
  const stone = trough.getObjectByName('StaticMatte').geometry;
  const vertices = stone.getAttribute('position');
  const retained = [];
  for (let i = 0; i < vertices.count; i += 3) {
    if (Math.min(vertices.getY(i), vertices.getY(i + 1), vertices.getY(i + 2)) < 0.55) {
      retained.push(i, i + 1, i + 2);
    }
  }
  if (stone.index || vertices.count - retained.length !== 108) throw new Error('Unexpected planter cap');
  stone.setIndex(retained);
  for (const side of [-1, 1]) {
    box(trough, 0xbab39e, side * 0.61, 0.629, 0, 0.14, 0.152, 0.74);
    box(trough, 0xc8bfab, 0, 0.629, side * 0.316, 1.08, 0.152, 0.108);
  }
  const water = new Faces();
  const point = (i, j) => [(i - 4) * 0.136, 0.623 + 0.005 * Math.sin(7.3 * i + 5.9 * j), (j - 2) * 0.133];
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 4; j++) {
      water.quad(0x618a93, point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j));
    }
  }
  water.addTo(trough);
  fit(g, trough, -0.808, 0.897, 0.786, 0.422, 0.355, 0.073, -0.059);
  barrel(g, -1.17, 0.073, 0.201, 0.363);
  bedding(g);
  manger(g);
  for (const s of [-1, 1]) {
    rail(g, s * 1.386, 0.923, 0.756, Math.PI * 0.5);
    rail(g, s * 0.915, 1.301, 0.884);
  }
}

// Hay sits behind a slatted manger. Model the cut ends and loose
// strands as bent strips, with the deeper volume visible between slats.
function manger(root) {
  const g = group(root, -0.724, 0.073, -0.54);
  for (const x of [-0.395, 0.395]) {
    box(g, wood, x, 0.216, 0, 0.051, 0.427, 0.441);
    for (const z of [-0.171, 0.172]) box(g, oak, x, 0.191, z, 0.058, 0.389, 0.068);
  }
  for (const z of [-0.2, 0.2]) {
    box(g, wood, 0, 0.391, z, 0.827, 0.048, 0.055);
    box(g, wood, 0, 0.112, z * 0.6, 0.804, 0.043, 0.047);
    for (let j = -4; j <= 4; j++) {
      const x = j * 0.075;
      timber(g, oak, [x, 0.106, z * 0.59], [x, 0.382, z], 0.035);
    }
  }
  box(g, 0xb68743, 0, 0.233, 0, 0.735, 0.272, 0.242);
  const hay = new Faces();
  const at = (i, y, hx, hz) => {
    const a = (i * Math.PI) / 8;
    return [Math.sin(a) * hx, y + 0.023 * Math.cos(i * 51), Math.cos(a) * hz];
  };
  for (let i = 0; i < 16; i++) {
    const a = at(i, 0.32, 0.393, 0.156),
      b = at(i + 1, 0.32, 0.393, 0.156),
      c = at(i + 1, 0.457, 0.33, 0.179),
      d = at(i, 0.457, 0.33, 0.179);
    hay.quad(straw[(i * 7) % 5], a, b, c, d);
    hay.triangle(straw[i % 5], d, c, [0, 0.573, 0]);
  }
  for (let i = 0; i < 146; i++) {
    const a = i * 1.92,
      r = 0.98 * Math.sqrt((i + 0.5) / 146);
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    const y = 0.579 - 0.128 * r;
    const dx = 0.126 * Math.sin(i * 29.116),
      dz = 0.077 * Math.cos(i * 357.31);
    const c = straw[i % 5];
    const p = [0.328 * x, y + 0.037, 0.164 * z],
      q = [p[0] + dz * 0.132, p[1], p[2] - dx * 0.132];
    hay.quad(c, [x * 0.291, 0.382, z * 0.104], p, q, [x * 0.291 + 0.015, 0.382, z * 0.104]);
    hay.triangle(c, p, [p[0] + dx, y + 0.029 * Math.sin(i * 13), p[2] + dz], q);
  }
  hay.addTo(g);
}
