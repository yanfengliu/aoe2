// One repeatable patch of wind ripples. The long waves that carry ships
// live in seaState. Here the short waves only affect light and spray.
// RG stores slope. B stores light focused onto a shallow bed. A is the
// broken border between bubbles, used sparingly in the shore wash.
export const RIPPLE_SIZE = 256;

function byte(x: number): number {
  return Math.round(Math.max(0, Math.min(255, x * 255)));
}

export function windRipples(): Uint8Array {
  const n = RIPPLE_SIZE;
  const out = new Uint8Array(n * n * 4);
  const sx = new Float32Array(n * n);
  const sz = new Float32Array(n * n);
  const light = new Float32Array(n * n);
  const periodic = (x: number, z: number) => (x & (n - 1)) + (z & (n - 1)) * n;
  let state = 746825;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  // Integer frequencies make both the slopes and their derivatives
  // continuous over the boundary. The main wind runs up the channel.
  const cos = Float32Array.from({ length: n }, (_, i) => Math.cos(2 * Math.PI * i / n));
  for (let i = 0; i < 52; i++) {
    const angle = 0.92 + (random() - 0.5) * (i % 3 ? 1.29 : 4.9);
    const frequency = 6 + 35 * random() ** 2;
    const x = Math.round(frequency * Math.cos(angle));
    const z = Math.round(frequency * Math.sin(angle));
    const scale = 0.013 / Math.hypot(x, z);
    const phase = Math.floor(n * random());
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n; k++) {
        const c = cos[(phase + j * z + k * x) & (n - 1)]! * scale;
        sx[j * n + k] += c * x;
        sz[j * n + k] += c * z;
      }
    }
  }

  // Refract one ray per sample. Bilinear splatting conserves the incoming
  // energy and gives soft highlights where neighbouring rays converge.
  for (let i = 0; i < light.length; i++) {
    const x = (i % n) + sx[i]! * 36;
    const z = Math.floor(i / n) + sz[i]! * 36;
    const a = Math.floor(x), b = Math.floor(z);
    const u = x - a, v = z - b;
    light[periodic(a, b)] += (1 - u) * (1 - v);
    light[periodic(a + 1, b)] += u * (1 - v);
    light[periodic(a, b + 1)] += (1 - u) * v;
    light[periodic(a + 1, b + 1)] += u * v;
  }

  const centers = Float32Array.from({ length: 32 * 32 * 2 }, random);
  for (let i = 0; i < light.length; i++) {
    const x = i % n, z = Math.floor(i / n);
    const px = x / 8 + 2.12 * sx[i]!, pz = z / 8 + 2.12 * sz[i]!;
    let first = 8, next = 8;
    for (let y = Math.floor(pz) - 1; y <= Math.floor(pz) + 1; y++) {
      for (let k = Math.floor(px) - 1; k <= Math.floor(px) + 1; k++) {
        const at = ((y & 31) * 32 + (k & 31)) * 2;
        const a = px - k - centers[at]!, b = pz - y - centers[at + 1]!;
        const d = a * a + b * b;
        next = Math.min(next, Math.max(first, d));
        first = Math.min(first, d);
      }
    }
    const blur = light[periodic(x - 1, z)]! + light[periodic(x + 1, z)]!
      + light[periodic(x, z - 1)]! + light[periodic(x, z + 1)]!;
    out.set([
      byte(0.5 + 3.15 * sx[i]!), byte(0.5 + 3.15 * sz[i]!),
      byte(0.17 * light[i]! + 0.041 * blur), byte(1 - 3.72 * (next - first)),
    ], 4 * i);
  }
  return out;
}
