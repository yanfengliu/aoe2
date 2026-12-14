import * as T from 'three';
import { noise } from './previewLight.mjs';

const { cos, sin } = Math;

// Keep the grass and scree in a single draw. Blades bend along the slope,
// and thin into patches on the stony banks and the verges of the road.
export function verge(scene, level, meadow, pathWidth, desert, forest, rng) {
  const positions = [],
    colors = [];
  const shade = new T.Color();
  function point(x, y, z, tint, light = 1) {
    positions.push(x, y, z);
    const c = shade.setHex(tint);
    colors.push(c.r * light, c.g * light, c.b * light);
  }
  function tussock(x, z, tall, green) {
    for (let j = 0; j < 12; j++) {
      const angle = rng() * 6.283;
      const a = cos(angle),
        b = sin(angle);
      const radius = rng() * tall * 0.34;
      const u = x + radius * a,
        v = z + radius * b;
      const foot = level(u, v) - 0.014;
      const h = tall * (0.41 + rng() * 0.68);
      const w = h * 0.053 + 0.003;
      const curl = tall * (0.14 + 0.54 * rng());
      const col = desert ? 0xc79955 : green ? (j % 4 ? 0x7f9635 : 0xaabb68) : 0xd5b861;
      const root = (side) => point(u + b * side * w, foot, v - a * side * w, col, 0.36);
      const middle = (side) =>
        point(
          u + curl * a * 0.28 + b * side * w * 0.59,
          foot + h * 0.62,
          v + curl * b * 0.28 - a * side * w * 0.59,
          col,
          0.91,
        );
      root(-1);
      root(1);
      middle(1);
      root(-1);
      middle(1);
      middle(-1);
      middle(-1);
      middle(1);
      point(u + curl * a + 0.027, foot + h, v + curl * b, col, 1.3);
    }
  }

  const pebble = new T.IcosahedronGeometry(1, 1);
  const face = pebble.getAttribute('position');
  function scree(u, v, r, wet) {
    const y = level(u, v);
    const axis = rng() * 6.283;
    const w = r * (0.53 + 0.31 * rng()),
      h = r * (0.36 + 0.63 * rng());
    const salt = rng() * 7.1;
    const tint = desert ? 0x995b39 : rng() < 0.55 ? 0x73695c : rng() < 0.58 ? 0x57564f : 0x958775;
    const glint = 0.84 + rng() * 0.24;
    for (let i = 0; i < face.count; i++) {
      const a = face.getX(i),
        b = face.getY(i),
        c = face.getZ(i);
      const n = noise(3 * a + salt, 2.19 * c + b, 7);
      const k = 1 + 0.146 * n;
      const x = k * (a * r * cos(axis) + c * w * sin(axis));
      const z = k * (-a * r * sin(axis) + c * w * cos(axis));
      const top = h * (b * (0.64 + 0.214 * k) + 0.17 * a + 0.181 * n);
      point(u + x, y + top - h * 0.08, v + z, tint, (wet ? 0.827 : 1) * glint * (0.76 + 0.172 * b + 0.263 * n));
    }
  }
  for (let i = 0; i < 6550; i++) {
    const x = rng() * 20 - 10,
      z = rng() * 16 - 8;
    const y = level(x, z);
    const moist = y > -0.18 && y < 0.209;
    const ok = meadow(x, z, 0.078);
    if (!ok && !moist) continue;
    if ((moist && rng() < 0.57) || (ok && rng() < 0.029)) {
      const size = 0.058 + 0.221 * rng() ** 3;
      scree(x, z, size, moist);
      for (let k = 0; k < 3; k++)
        scree(x + (rng() - 0.5) * size * 3, z + (rng() - 0.5) * size * 3, size * (0.134 + 0.257 * rng()), moist);
    } else if ((y > 0.074 && y < 0.186) || ok) {
      const humid = forest ? 0.24 : desert ? -0.49 : 0;
      const patch = noise(x * 1.14, z * 1.14, 741) + humid;
      if (patch < -0.42 || pathWidth(x, z) < 0.45 || (desert && rng() > 0.176)) continue;
      const tall = 0.059 + 0.114 * rng() + 0.071 * patch;
      tussock(x, z, tall, rng() > 0.217 - patch * 0.265);
    }
  }
  pebble.dispose();
  const ground = new T.BufferGeometry();
  ground.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const paint = new T.MeshLambertMaterial({ side: T.DoubleSide, flatShading: true, vertexColors: true });
  const layers = new T.Mesh(ground, paint);
  layers.castShadow = layers.receiveShadow = true;
  scene.add(layers);
  return () => {
    ground.dispose();
    paint.dispose();
  };
}
