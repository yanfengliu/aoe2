import { Color, Box3, Vector3, MeshStandardMaterial, Mesh, TubeGeometry, CatmullRomCurve3 } from 'three';
import { recipe } from './studio.mjs';
import { Faces } from './faces.mjs';
import { wood, oak, beam, box, timber, team, round, barrel, flag, trim, slate } from './joinery.mjs';
// The model includes the crates, parcel and its two bindings. Move it
// out of the porter's frame and set its base on the floorboards.
function parcel(root) {
  const load = recipe('venetian-handcart-porter').getObjectByName('CargoCrateStack').clone();
  load.position.set(0, 0, 0);
  load.rotation.set(0, 0, 0);
  load.scale.set(1.271, 0.796, 1.245);
  const box3 = new Box3().setFromObject(load, true);
  const center = box3.getCenter(new Vector3());
  load.position.set(-center.x, 0.471 - box3.min.y, 0.277 - center.z);
  load.traverse((m) => {
    if (!m.isMesh) return;
    // The original mixes planks and the parcel in one mesh. Keep the
    // wood grain, but pin cloth and both straps to the finish swatches
    // before compression. Even the mirrored straps have different tints.
    m.geometry = m.geometry.clone();
    if (m.name.endsWith('Matte')) {
      const c = new Color(),
        tint = new Color(0xd2ad79);
      const paint = m.geometry.getAttribute('color');
      for (let i = 0; i < paint.count; i++) {
        c.fromBufferAttribute(paint, i);
        if (c.r > 0.5) c.copy(tint);
        else c.multiply(tint);
        paint.setXYZ(i, c.r, c.g, c.b);
      }
      m.material = new MeshStandardMaterial({ vertexColors: true });
    } else {
      m.geometry.deleteAttribute('color');
      m.material = new MeshStandardMaterial({ color: m.name.endsWith('Accent') ? 0x4c3424 : 0x8f643c });
    }
  });
  root.add(load);
}

const iron = 0x443f39,
  cap = 0x776350,
  flax = 0xbb8953;
function line(root, tint, radius, points, count) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const mesh = new Mesh(new TubeGeometry(curve, count, radius, 6), new MeshStandardMaterial({ color: tint }));
  root.add(mesh);
}

// Heavy folded canvas. The cloth rests on the parcel and spills over both rails.
function cover(g) {
  const f = new Faces();
  const pos = (i, j, inside = 0) => {
    const t = j / 16;
    const b = Math.sign(i);
    const [x, y] = [
      [0, 1.149],
      [0.142, 1.141],
      [0.248, 1.137],
      [0.274, 1.121],
      [0.294, 1.067],
      [0.325, 0.971],
      [0.385, 0.841],
      [0.414, 0.808],
      [0.424, 0.769],
      [0.419, 0.71],
      [0.424, 0.691],
      [0.425, 0.648],
    ][Math.abs(i)];
    const weight = Math.abs(i) / 11;
    const k = 30 * t + 1.01 * Math.cos(weight * 3.4) + b * 0.42;
    const slack = 0.009 * Math.sin(k) + 0.005 * Math.sin(1.87 * k - 0.7);
    const drop = Math.pow(weight, 4) * (0.028 * Math.sin(t * 10 + 1.5 * b) + 0.015 * Math.sin(28 * t + 3 * b));
    return [
      b * (x + (slack - inside) * weight),
      y + (slack - inside) * (1 - weight) + drop,
      -0.061 + 0.679 * t + 0.011 * Math.sin(i * 0.7 + t),
    ];
  };
  for (let i = -11; i < 11; i++) {
    for (let j = 0; j < 16; j++) {
      const hue =
        i === -11 || i === 10
          ? slate
          : j === 1 || j === 14
            ? 0xe3af63
            : j === 0 || j === 15
              ? slate
              : i === -10 || i === 9
                ? trim
                : team;
      const patch = [pos(i, j), pos(i, j + 1), pos(i + 1, j + 1), pos(i + 1, j)];
      const lining = [pos(i, j, 0.009), pos(i, j + 1, 0.009), pos(i + 1, j + 1, 0.009), pos(i + 1, j, 0.009)];
      f.quad(hue, ...patch);
      f.quad(slate, ...lining, true);
      for (const [a, b, edge] of [
        [0, 1, i === -11],
        [1, 2, j === 15],
        [2, 3, i === 10],
        [3, 0, j === 0],
      ]) {
        if (edge) f.quad(slate, patch[a], lining[a], lining[b], patch[b]);
      }
    }
  }
  f.addTo(g);
}

// Common timber and ironwork for both draught harnesses.
export function drawbar(g, x) {
  timber(g, wood, [x * 0.353, 0.381, 0.669], [x * 0.397, 0.902, 2.069], 0.056, 0.059);
  for (const z of [0.844, 0.899, 1.739, 1.953, 2.028]) {
    box(g, iron, x * (0.353 + (z - 0.669) * 0.0314), 0.381 + (z - 0.669) * 0.372, z, 0.069, 0.069, 0.042).rotation.x =
      -0.356;
  }
}

function sideboards(g) {
  for (const x of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      box(g, [0x865434, wood, 0x98623b][i], x * 0.375, 0.501 + i * 0.108, 0, 0.044, 0.101, 1.495);
      box(g, [0x8c5834, oak, 0x98582f][i], 0, 0.503 + i * 0.102, x * 0.72, 0.71, 0.095, 0.052);
    }
    box(g, beam, x * 0.371, 0.784, 0, 0.064, 0.039, 1.556);
    box(g, beam, 0, 0.777, x * 0.724, 0.669, 0.059, 0.068);
    for (const z of [-0.73, -0.129, 0.733]) {
      box(g, beam, x * 0.397, 0.636, z, 0.075, 0.427, 0.073);
      box(g, iron, x * 0.397, 0.813, z, 0.081, 0.054, 0.078);
      box(g, cap, x * 0.397, 0.854, z, 0.073, 0.009, 0.067);
      for (const y of [0.628, 0.811])
        round(g, cap, x * 0.437, y, z, 0.015, 0.015, 0.012, 6).rotation.z = (-x * Math.PI) / 2;
    }
    for (const z of [-1, 1]) {
      const point = x * 0.316;
      box(g, iron, point, 0.621, z * 0.753, 0.045, 0.324, 0.022);
      box(g, iron, point, 0.801, z * 0.728, 0.045, 0.016, 0.071);
      for (const y of [0.529, 0.691, 0.747])
        round(g, cap, point, y, z * 0.769, 0.012, 0.012, 0.01, 6).rotation.x = (z * Math.PI) / 2;
    }
    drawbar(g, x);
  }
}

function lace(g) {
  for (const k of [-1, 1]) {
    const oneSide = (x) => [
      [x * 0.36, 0.409, 0.271 + 0.297 * k],
      [x * 0.459, 0.612, 0.271 + 0.265 * k],
      [x * 0.461, 0.796, 0.271 + 0.232 * k],
      [x * 0.399, 0.871, 0.271 + 0.218 * k],
      [x * 0.288, 1.138, 0.271 + 0.173 * k],
      [x * 0.237, 1.154, 0.271 + 0.17 * k],
    ];
    line(g, flax, 0.012, [...oneSide(-1), [0, 1.167, 0.271 + 0.163 * k], ...oneSide(1).reverse()], 38);
  }
  // A cross rope secures the cask over the rear gate.
  line(
    g,
    flax,
    0.013,
    [
      [-0.438, 0.601, -0.725],
      [-0.442, 0.813, -0.723],
      [-0.249, 1.006, -0.527],
      [-0.142, 1.094, -0.465],
      [0.146, 1.091, -0.321],
      [0.422, 0.864, -0.136],
      [0.446, 0.654, -0.135],
    ],
    25,
  );
}

export function loadCart(g) {
  sideboards(g);
  parcel(g);
  cover(g);
  barrel(g, 0.013, 0.469, -0.387, 0.56);
  lace(g);
  for (const k of [-1, 1]) {
    for (const z of [-0.73, -0.129, 0.733]) {
      for (let j = 0; j < 3; j++)
        round(g, j === 0 ? 0x966833 : flax, k * 0.397, 0.73 + j * 0.021, z, 0.06, 0.022, 0.06, 9);
    }
  }
  flag(g, 0.339, 0.844, -0.663, 0.714);
  return g;
}
