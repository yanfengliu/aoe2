// A short, heavy poll balances the tooth. The socket is part of the
// same forging. The centre line of the ash handle and the striking
// point are measured in metres in the worker's local frame.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { packGeometry } from './packing.mjs';

function miningPick() {
  const positions = [],
    paint = [],
    indices = [];
  function triangle(a, b, c, colour) {
    const tint = new Color(colour);
    for (const p of [a, b, c]) {
      indices.push(positions.length / 3);
      positions.push(...p);
      paint.push(tint.r, tint.g, tint.b);
    }
  }
  // Rings advance along the local Y axis of the shaft and the Z axis
  // of the head. The side facets follow the tool, including both bevels.
  function turn(bands, iron) {
    const shape = iron
      ? [
          [1, 0.56],
          [0.61, 1],
          [-0.61, 1],
          [-1, 0.56],
          [-1, -0.56],
          [-0.61, -1],
          [0.61, -1],
          [1, -0.56],
        ]
      : Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
    let previous;
    for (const [step, width, depth, y, colour, light] of bands) {
      const ring = shape.map(([u, v]) =>
        iron ? [u * width, y + depth * v, step] : [u * width, step, -v * depth],
      );
      if (previous) {
        for (let i = 0; i < ring.length; i++) {
          const j = (i + 1) % ring.length;
          const tone = light && (i === 0 || i === 2 || i === 6) ? light : colour;
          triangle(previous[i], previous[j], ring[i], tone);
          triangle(previous[j], ring[j], ring[i], tone);
        }
      } else {
        for (let k = 2; k < ring.length; k++) triangle(ring[0], ring[k], ring[k - 1], colour);
      }
      previous = ring;
    }
    for (let k = 2; k < previous.length; k++) triangle(previous[0], previous[k - 1], previous[k], bands.at(-1)[4]);
  }

  turn(
    [
      [0, 0.02, 0.023, 0, 0x704528],
      [0.01068, 0.024, 0.027, 0, 0x95643b],
      [0.04078, 0.022, 0.026, 0, 0x714027, 0x904429],
      // A leather binding beds the lower hand. Press the edge into
      // the haft before the smoother, lighter wood of the leading grip.
      [0.057, 0.019, 0.0215, 0, 0x563120],
      [0.066, 0.0195, 0.022, 0, 0x815139],
      [0.074, 0.019, 0.021, 0, 0x492719],
      [0.094, 0.0195, 0.022, 0, 0x8c4b2c],
      [0.103, 0.019, 0.021, 0, 0x5e331d],
      [0.127, 0.0195, 0.022, 0, 0x915833],
      [0.136, 0.018, 0.0205, 0, 0x67381c],
      [0.19, 0.018, 0.021, 0, 0xbb8147, 0xe3ac65],
      [0.24, 0.019, 0.0215, 0, 0xc78b50, 0xe5ae68],
      [0.268, 0.019, 0.022, 0, 0x925931, 0xb87942],
      [0.31069, 0.017, 0.022, 0, 0xba8047],
      [0.65924, 0.018, 0.023, 0, 0xad733d, 0xdeab65],
      [0.7204, 0.024, 0.026, 0, 0xa96b36, 0xcc8848],
      [0.734, 0.027, 0.03, 0, 0x523320],
      [0.75924, 0.028, 0.031, 0, 0xaf7340],
      [0.7738, 0.03, 0.032, 0, 0x493225],
      [0.82817, 0.027, 0.032, 0, 0x844721],
      [0.88351, 0.022, 0.028, 0, 0xac7a48],
    ],
    false,
  );
  turn(
    [
      [-0.164, 0.039, 0.027, 0.79516, 0xc9d3d4],
      [-0.151, 0.039, 0.033, 0.79807, 0x89949d, 0xe8eee7],
      [-0.123, 0.031, 0.026, 0.80778, 0x515f67, 0x93a3b2],
      [-0.059, 0.035, 0.035, 0.81846, 0x546776, 0x9ca4a7],
      [-0.043, 0.046, 0.045, 0.82429, 0x778896, 0xbccbd8],
      [0.043, 0.046, 0.045, 0.82429, 0x4a5a67, 0xa2b2bf],
      [0.064, 0.034, 0.036, 0.82817, 0x768896, 0xc6d4d6],
      [0.152, 0.026, 0.031, 0.84856, 0x5e7481, 0xaabec3],
      [0.225, 0.019, 0.024, 0.87575, 0x7a8994, 0xc6d8df],
      [0.286, 0.012, 0.015, 0.90779, 0xabbac4, 0xe7f6f3],
      [0.336, 0.003, 0.003, 0.934, 0xe4efea, 0xf7fcf6],
    ],
    true,
  );

  const body = new BufferGeometry();
  body.setAttribute('position', new Float32BufferAttribute(positions, 3));
  body.setAttribute('color', new Float32BufferAttribute(paint, 3));
  body.setIndex(indices);
  body.computeBoundingBox();
  return body;
}

export function bakePick() {
  const geometry = miningPick();
  try {
    // Static meshes are centred after decoding. Balance the bounds on
    // the shaft so both wrists can turn about it without an offset.
    const frame = geometry.boundingBox.clone();
    frame.min.z = -frame.max.z;
    return packGeometry(geometry, (hex) => [hex, 0], undefined, frame);
  } finally {
    geometry.dispose();
  }
}
