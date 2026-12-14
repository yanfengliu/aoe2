// A small field of overlapping grass blades baked at texture resolution.
// Strokes share a root and a prevailing direction. Both ends wrap so the
// mip chain has the same contrast through a tile boundary as inside it.
import { hash01 } from './aoeVoxelRecipeTypes';

export function meadow(size: number, seed: number) {
  const light = new Float32Array(size * size);
  const straw = new Float32Array(size * size);

  function lay(x: number, y: number, tone: number, dry: number, opacity: number) {
    const index = ((y + size) % size) * size + ((x + size) % size);
    light[index] = light[index]! + (tone - light[index]!) * opacity;
    straw[index] = straw[index]! + (dry - straw[index]!) * opacity;
  }

  // Step along the longer axis. Divide coverage between the two closest
  // samples across the blade and narrow the tip as it turns toward the light.
  function blade(x: number, y: number, u: number, v: number, shade: number, dry: number) {
    const count = Math.ceil(Math.max(Math.abs(u), Math.abs(v)));
    const across = Math.abs(u) > Math.abs(v);
    for (let k = 0; k <= count; k++) {
      const t = k / count;
      const px = x + u * t;
      const py = y + v * t;
      const a = across ? Math.round(px) : Math.floor(px);
      const b = across ? Math.floor(py) : Math.round(py);
      const f = across ? py - b : px - a;
      const tone = shade + (t - 0.55) * 0.21;
      const opacity = 0.97 - 0.38 * t * t;
      lay(a, b, tone, dry, opacity * (1 - f));
      lay(a + (across ? 0 : 1), b + (across ? 1 : 0), tone, dry, opacity * f);
    }
  }

  const count = Math.floor((size * size) / 9);
  for (let i = 0; i < count; i++) {
    const x = hash01(i, 0, seed) * size;
    const y = hash01(i, 1, seed) * size;
    const layAngle = 0.67 + 1.15 * Math.sin((x * 6 * Math.PI) / size) * Math.cos((y * 8 * Math.PI) / size);
    const direction = layAngle + 3.5 * (hash01(i, 2, seed) - 0.5);
    const dry = Math.max(0, (hash01(i, 3, seed) - 0.76) * 2.5);
    const spread = 0.6 + 0.8 * hash01(i, 4, seed);
    for (let j = 0; j < 5; j++) {
      const salt = 5 + 3 * j;
      const angle = direction + spread * (hash01(i, salt, seed) - 0.5) * 2;
      const length = 2 + 5.4 * hash01(i, salt + 1, seed);
      const shade = 0.48 * (hash01(i, salt + 2, seed) - 0.5);
      blade(x, y, Math.cos(angle) * length, Math.sin(angle) * length, shade, dry);
    }
  }
  return { light, straw };
}
