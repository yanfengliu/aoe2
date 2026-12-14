import { Group } from 'three';
import { Faces } from './faces.mjs';

const grain = [0x8c582f, 0x79462a, 0xa1653c, 0x99522d, 0x855031, 0x985939];

// The stave swells in the middle. Seat the iron hoops on that curve
// and cut the individual lid boards short of the raised upper rim.
export function barrel(g, x, y, z, s = 0.24) {
  const b = new Group();
  b.position.set(x, y, z);
  b.scale.setScalar(s);
  b.rotation.y = Math.sin(x * 11.75 + z * 7.97);
  g.add(b);
  const f = new Faces();
  const rings = [
    [0.347, 0],
    [0.37, 0.105],
    [0.398, 0.122],
    [0.403, 0.195],
    [0.392, 0.202],
    [0.43, 0.53],
    [0.396, 0.876],
    [0.41, 0.878],
    [0.397, 0.957],
    [0.371, 0.96],
    [0.344, 1.079],
    [0.304, 1.08],
    [0.304, 1.025],
  ];
  const at = (i, [radius, h]) => [radius * Math.sin((i * Math.PI) / 5), h, radius * Math.cos((i * Math.PI) / 5)];
  for (let k = 0; k < 10; k++) {
    const c = grain[(k * 5 + Math.floor(k / 3) * 3) % grain.length];
    for (let i = 0; i < rings.length - 1; i++) {
      const band = i === 2 || i === 7;
      const edge = i === 1 || i === 3 || i === 6 || i === 8;
      const hue = band ? 0x474441 : edge ? 0x302b29 : i === 11 ? 0x573728 : c;
      const a = rings[i],
        d = rings[i + 1];
      f.quad(hue, at(k, a), at(k + 1, a), at(k + 1, d), at(k, d));
    }
  }
  for (let k = 0; k < 5; k++) {
    const a = at(k, rings[12]),
      d = at(k + 1, rings[12]);
    const left = [-a[0], a[1], a[2]],
      right = [-d[0], d[1], d[2]];
    if (k === 0) f.triangle(grain[k], a, d, right);
    else if (k === 4) f.triangle(grain[k], left, a, d);
    else f.quad(grain[k], left, a, d, right);
  }
  f.addTo(b);
}
