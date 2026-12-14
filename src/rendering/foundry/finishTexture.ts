import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

const size = 256;
let pixels: Uint8Array | undefined;

// One seamless tile. A long grain with a few knots, pitted rock, a
// diagonally woven thread and an independent low-frequency weathering
// mask share the four channels. Build once and keep the byte array on
// the CPU so switching maps or restoring a context never rerolls it.
function detail(): Uint8Array {
  const rgba = new Uint8Array(4 * size * size);
  let seed = 53275436;
  const hash = new Float32Array(size * size);
  for (let i = 0; i < hash.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    hash[i] = seed / 2147483648 - 1;
  }
  const noise = (u: number, v: number, n: number, m = n) => {
    const x = u * n,
      y = v * m,
      i = Math.floor(x),
      j = Math.floor(y);
    const a = i & (n - 1),
      b = (i + 1) & (n - 1),
      t = (j & (m - 1)) * size,
      d = ((j + 1) & (m - 1)) * size;
    const sx = (x - i) ** 2 * (3 - 2 * (x - i)),
      sy = (y - j) ** 2 * (3 - 2 * (y - j));
    return ((1 - sx) * hash[a + t] + sx * hash[b + t]) * (1 - sy) + ((1 - sx) * hash[a + d] + sx * hash[b + d]) * sy;
  };
  const value = (n: number) => Math.round(Math.max(0, Math.min(255, 128 + n)));
  const circle = 2 * Math.PI;
  for (let j = 0, k = 0; j < size; j++) {
    for (let i = 0; i < size; i++, k++) {
      const u = i / size,
        v = j / size;
      const h = hash[k];
      const a = u - 0.381,
        b = v - 0.44;
      const knot = Math.max(0, 1 - 28 * a * a - 122 * b * b);
      const curl = v + 0.018 * noise(u, v, 4, 8) + 0.025 * noise(u, v, 2, 4) + 0.076 * knot * b * 22;
      const grain = Math.sin(circle * curl * 12 + noise(u, v, 4, 16) * 2.4);
      const grain2 = noise(u, curl, 8, 128);
      const rock = noise(u, v, 16) * 0.55 + noise(u, v, 32) * 0.61 + noise(u, v, 64) * 0.4;
      const seam = noise(u, v, 4) + noise(u, v, 8) * 0.43 + rock * 0.22;
      const pick = Math.sin(((i + j) * circle) / 8) * Math.cos((i * circle) / 4) + Math.sin((j * circle) / 4);
      rgba[k * 4] = value(grain * 28 + grain2 * 63 + noise(u, v, 16, 64) * 15 + h * 14 - 55 * knot ** 6);
      rgba[k * 4 + 1] = value(49 * rock + noise(u, v, 128) * 30 + h * 31 - 59 * Math.max(0, 1 - Math.abs(seam) * 21));
      rgba[k * 4 + 2] = value(pick * 43 + h * 32 + 17 * noise(u, v, 32));
      rgba[k * 4 + 3] = value(61 * seam + 28 * noise(u, v, 2));
    }
  }
  return rgba;
}

export function finishTexture(): DataTexture {
  const texture = new DataTexture((pixels ??= detail()), size, size);
  texture.name = 'Foundry surface detail';
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
