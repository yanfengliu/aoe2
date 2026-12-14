import { team, trim, slate } from './joinery.mjs';
import { Bone, Vector3 } from 'three';
const { sin, cos, min, PI } = Math;
const width = 5;
const name = (i) => 'Mantle' + i;
export const hasMantle = (bone) => bone.name === name(width - 1);

// The pleats below the leather case are free to swing. Sample their
// hinges offline alongside the torso and the legs, so a replay or a
// paused scene sees the same drape without a per-unit cloth solver.
export function mantleBones(source) {
  const back = source.find((b) => b.name === 'Spine1');
  const hinges = Array.from({ length: width }, (_, i) => {
    const h = new Bone();
    h.name = name(i);
    h.position.copy(back.worldToLocal(new Vector3((i - 2) * 0.103, 1.042, -0.16)));
    back.add(h);
    h.updateMatrixWorld(true);
    return h;
  });
  return [...source, ...hinges];
}

export function swingMantle(bones, t, walking) {
  const ankle = (side) => bones.find((b) => b.name === side + 'Foot').getWorldPosition(new Vector3());
  const behind = ankle('Right').z - ankle('Left').z;
  const beat = 2 * PI * t;
  for (let i = 0; i < width; i++) {
    const hinge = bones[bones.length - width + i],
      u = (i - 2) * 0.5;
    const ripple = sin(beat * 2 - 1.2 * u - 0.46);
    const lift = 0.17 + 0.089 * ripple + 0.13 * u * behind + 0.054 * sin(beat + u);
    hinge.rotation.set(
      walking ? lift : 0.014 + 0.011 * sin(beat + 0.5 * u),
      walking ? 0.058 * cos(beat - 1.3 * u) : 0,
      walking ? 0.097 * sin(beat - 0.41 * u) : 0.014 * sin(beat + 0.6 * u),
    );
    hinge.updateMatrixWorld(true);
  }
}
export function mantle(g, p, finish) {
  const back = p.pose('Spine1');
  const braid = [slate, 0xb78b53, 0xe3d2ae, team, trim, team, team, team, team, team, team, slate, slate];
  // Fold the lining back into the outer wool at the two selvages.
  // The gathers converge at the shoulders and loosen at the hem.
  const seams = [
    [-0.49, 0.269, -0.245, 0.038, 0x274439],
    [-0.478, 0.27, -0.246, 0.038, 0xac9258],
    [-0.466, 0.27, -0.246, 0.038, 0x456c48],
    [-0.438, 0.264, -0.243, 0.034, 0x305c45],
    [-0.42, 0.269, -0.238, 0.033, 0x766a40],
    [-0.38, 0.264, -0.231, 0.031, 0x3e6648],
    [-0.234, 0.256, -0.205, 0.028, 0x3e6347],
    [-0.134, 0.242, -0.192, 0.024, 0x30553a],
    [0.019, 0.222, -0.18, 0.017, 0x41654b],
    [0.143, 0.218, -0.169, 0.014, 0x445f3f],
    [0.235, 0.226, -0.15, 0.012, 0x536f4b],
    [0.281, 0.209, -0.091, 0.009, 0x3a5643],
    [0.302, 0.136, -0.051, 0.004, 0x445f39],
  ];
  g.strip(
    seams.length,
    68,
    (i, t, j) => {
      const [y, r, z, amplitude, color] = seams[i];
      const front = j >= 34,
        u = (front ? 67 - j : j) / 16.5 - 1;
      const crease = sin(u * 15.1 + 0.8 * y) + 0.375 * cos(u * 26.7 + y);
      const lift = Math.max(0, -y - 0.253) * 0.495;
      const drape = Math.max(0, Math.min(1, (-y + 0.127) / 0.364));
      const d = z + amplitude * crease + 0.043 * u * u - 0.054 * drape;
      const k = ((u + 1) * (width - 1)) / 2;
      const span = min(width - 2, Math.floor(k));
      const bind = y > -0.096 ? 'Spine1' : [name(span), name(span + 1), k - span];
      return g.point(
        r * u * (p.grand ? 1110 : 1000),
        back.y +
          1000 *
            ((p.grand ? y * (y < 0 ? 0.588 : 1.173) : y) +
              lift * (u * u + 0.16 * cos(u * 17.5)) -
              0.059 * Math.abs(u) ** 4),
        back.z + 1000 * (d + (front ? 0.008 : 0)),
        p.grand ? (front ? 0x262c37 : braid[i]) : front ? 0x233a2e : color,
        bind,
        0.949 - 0.067 * crease,
      );
    },
    true,
  );
  finish('cloth');
}
