import { Box3, Vector3 } from 'three';
import { carve } from './carve.mjs';

// A wind-bent pair of bulrushes. Folded leaves rise from two fans in the
// mud. The higher ear has dried to toast, the lower one is still russet.
function reed({ face, band, cap }, x, z, h, dx, dz, young) {
  function ring(t, r) {
    return Array.from({ length: 5 }, (_, i) => {
      const a = i * ((Math.PI * 2) / 5) + 0.24;
      return [x + t * dx + r * Math.cos(a), h * t, z + t * dz + r * Math.sin(a)];
    });
  }
  const stem = [0x95944e, 0xb7ae55, 0x968f36, 0x786a24, 0x9b903b];
  const spike = young
    ? [0x904626, 0xa55a30, 0x783821, 0x68331e, 0x8d4324]
    : [0xb06435, 0xc68349, 0x984e2b, 0x843f23, 0x9b502a];
  const base = ring(0.735, 0.0039);
  band('wood', stem, ring(0, 0.0058), base);
  const bottom = ring(0.77, 0.012),
    shoulder = ring(0.955, 0.011);
  band('bristle', spike, base, bottom);
  band('bristle', spike, bottom, shoulder);
  cap('bristle', [0xe6b56b, 0xd39456, 0xc2823b], shoulder, [x + dx, h, z + dz]);

  // Each side catches a different amount of skylight along the midrib.
  for (let i = 0; i < 5; ++i) {
    const a = 2.4 * i + (young ? 0.2 : 2.1);
    const c = Math.cos(a),
      s = Math.sin(a);
    const spread = [0.054, 0.077, 0.041, 0.095, 0.068][i];
    const height = h * [0.62, 0.51, 0.79, 0.42, 0.68][i];
    const point = (t, d, w) => [
      x + c * (spread * d - (w === 0 ? 0.004 : 0)) - w * s,
      height * t,
      z + s * (spread * d - (w === 0 ? 0.004 : 0)) + w * c,
    ];
    const root = point(0, 0.02, 0);
    const rib = point(0.44, 0.2, 0);
    const bend = point(0.86, 0.63, 0);
    const tip = point(1, 1, 0);
    for (const side of [-1, 1]) {
      const a = point(0.44, 0.2, side * 0.011),
        b = point(0.86, 0.63, side * 0.006);
      face('leaf', side < 0 ? 0x43592e : 0x536924, root, rib, a);
      face('leaf', side < 0 ? 0x637934 : 0x88913c, rib, bend, b, a);
      face('leaf', side < 0 ? 0x94a34a : i % 2 ? 0xb1b453 : 0xc6b25a, bend, tip, b);
    }
  }
}

export function cattails() {
  const frame = new Box3(new Vector3(-0.15, 0, -0.15), new Vector3(0.15, 0.26, 0.15));
  return {
    cattails: carve(
      (tools) => {
        reed(tools, -0.046, 0.024, 0.256, -0.02, 0.027, false);
        reed(tools, 0.04, -0.031, 0.207, 0.028, -0.013, true);
      },
      { frame },
    ),
  };
}
