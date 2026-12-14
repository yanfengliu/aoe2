import { Box3, Vector3 } from 'three';
import { Faces } from './faces.mjs';
import { group, round, timber, brass, team, trim, slate } from './joinery.mjs';
import { recipe } from './studio.mjs';

const { sin, cos, PI, abs } = Math;
const bone = 0xdcc9a4,
  quill = 0x765b39,
  amber = 0xc88e40;
const green = 0x15796d,
  blue = 0x235761,
  rust = 0x994c32,
  deep = 0x203c44;

// Each feather is a narrow, folded surface. A pale central shaft,
// split edges and a few missing barbs remain legible from both sides.
function feather(f, path, width, axis, color, tip, seed, n = 10) {
  const c = new Vector3(),
    l = new Vector3(),
    a = new Vector3();
  let previous, back;
  for (let i = 0; i <= n; i++) {
    const cut = i % 5 === 2 && i < n - 1;
    const t = (cut ? i - 0.76 : i) / n,
      end = i === n;
    c.fromArray(path(t));
    l.fromArray(path(Math.min(1, t + 0.012)))
      .sub(a.fromArray(path(Math.max(0, t - 0.012))))
      .normalize();
    const normal = new Vector3().crossVectors(axis, l).normalize();
    const sideways = new Vector3().crossVectors(l, normal);
    const w = width * (0.034 + 0.966 * sin(PI * t ** 1.29) ** 0.61);
    const row = [-1, -0.073, 0.073, 1].map((s) => {
      const notch = abs(s) === 1 && cut && ((seed + (i - 2) / 5) % 2 === 0) === s > 0;
      const span = s * w * (notch ? 0.43 : 1);
      return c
        .clone()
        .addScaledVector(sideways, span)
        .addScaledVector(l, abs(s) === 1 && !end ? (notch ? -0.49 : 0.34) * w : 0)
        .addScaledVector(normal, abs(s) < 0.2 ? w * 0.19 : 0)
        .toArray();
    });
    const under = row.map((q, i) =>
      i === 1 || i === 2
        ? new Vector3()
            .fromArray(q)
            .addScaledVector(normal, -0.34 * w)
            .toArray()
        : q,
    );
    if (i)
      for (let j = 0; j < 3; j++) {
        const ink = j === 1 ? (i < n * 0.32 ? quill : bone) : i >= n - 1 ? tip : color;
        const [a0, b0, c0, d0] = [previous[j], previous[j + 1], row[j + 1], row[j]];
        f.quad(ink, a0, b0, c0, d0);
        f.quad(j === 1 ? quill : ink, back[j], back[j + 1], under[j + 1], under[j], true);
      }
    previous = row;
    back = under;
  }
}

// Take the nine quill directions from the 3d-maker peacock, symmetric
// about its centre. A second row fills in the roots and leans forward.
function fan(f) {
  const bird = recipe('fanning-peacock');
  bird.updateMatrixWorld(true);
  const angles = [];
  bird.getObjectByName('TailFan').traverse((o) => {
    if (o.geometry?.type !== 'CylinderGeometry') return;
    const p = o.getWorldPosition(new Vector3());
    const box = new Box3().setFromObject(o);
    angles.push(Math.atan2(p.x, p.y - box.min.y + 0.041));
  });
  if (angles.length !== 9) throw Error('Unexpected peacock fan');
  angles.sort((a, b) => a - b);
  for (let i = 0; i < angles.length; i++) {
    const phi = angles[i] * 0.93;
    const h = 0.371 + 0.04 * cos(phi * 2) + 0.01 * cos(5 * i);
    const tint = [rust, green, blue, team, green, team, blue, green, rust][i];
    const axis = new Vector3(cos(phi), -sin(phi), 0);
    const path = (t) => [
      sin(phi) * (0.026 + h * t) + 0.008 * sin(8 * t + i),
      0.045 + cos(phi) * h * t,
      -0.025 * t - 0.099 * t * t + 0.013 * cos(i * PI) + 0.012 * sin(5 * t + i),
    ];
    feather(f, path, 0.049, axis, tint, i % 2 ? slate : bone, i, 15);
    const a = phi * 1.27;
    const cover = (t) => [sin(a) * (0.034 + 0.186 * t), 0.035 + cos(a) * 0.209 * t, 0.014 + 0.023 * t - 0.041 * t * t];
    feather(f, cover, 0.036, new Vector3(cos(a), -sin(a), 0), i % 2 ? green : team, i % 2 ? amber : deep, i + 3, 7);
  }
}

function flowing(f, royal) {
  const crown = recipe('plumed-knight-helm');
  crown.updateMatrixWorld(true);
  const curve = [];
  crown.getObjectByName('HelmPlume').traverse((m) => {
    if (m.geometry?.type === 'SphereGeometry') curve.push(m.getWorldPosition(new Vector3()));
  });
  if (curve.length !== 6) throw Error('Unexpected studio plume');
  const base = curve[0];
  for (let k = -5; k <= 5; k++) {
    const width = k / 5;
    const layer = abs(k) % 3;
    const height = (royal ? 0.27 : 0.227) - 0.026 * layer + 0.012 * sin(3.8 * k);
    const path = (t) => {
      const u = 5 * t,
        i = Math.min(4, Math.floor(u));
      const q = curve[i]
        .clone()
        .lerp(curve[i + 1], u - i)
        .sub(base);
      return [
        width * (0.009 + 0.066 * t + 0.019 * sin(t * PI) + 0.009 * sin(7 * t + k)),
        0.039 + (1 - (1 - t) ** 3) * height + q.y * 0.73 - (0.091 + 0.02 * layer + 0.015 * sin(k * 2.73)) * t * t * t,
        q.z * (royal ? 0.61 : 0.44) * (0.93 - 0.094 * layer + 0.094 * cos(k * 4)),
      ];
    };
    feather(
      f,
      path,
      0.021,
      new Vector3(1, 0, 0.32 * cos(k * 3.44)),
      royal ? (k % 2 ? 0xb04029 : 0x772622) : [team, slate, trim][layer],
      royal ? team : bone,
      k + 7,
      14,
    );
  }
}

export function crest(kind) {
  const root = group();
  const f = new Faces(),
    large = kind === 'fan';
  if (large) fan(f);
  else flowing(f, kind === 'royal');
  f.addTo(root);
  const r = large ? 0.084 : 0.056;
  round(root, quill, 0, 0.015, 0, r, 0.03, r * 0.873, 14);
  round(root, amber, 0, 0.029, 0, r * 0.96, 0.014, r * 0.92, 14);
  round(root, brass, 0, 0.041, 0, r * 0.91, 0.013, r * 0.93, 14);
  round(root, slate, 0, 0.058, 0, r * 0.88, 0.022, r * 0.739, 14);
  round(root, amber, 0, 0.072, 0, r * 0.741, 0.012, r * 0.8, 14);
  round(root, quill, 0, 0.078, 0, r * 0.64, 0.006, r * 0.64, 14);
  return root;
}

// Use the spacing along the studio eagle's outer wing for the long
// vanes, with a row of shorter, overlapping feathers at the base.
export function wings() {
  const root = group(),
    f = new Faces();
  const eagle = recipe('bald-golden-eagle');
  eagle.updateMatrixWorld(true);
  const spans = [];
  eagle.getObjectByName('WingL').traverse((m) => {
    if (m.geometry?.type === 'ConeGeometry') spans.push(m.getWorldPosition(new Vector3()).x);
  });
  if (spans.length !== 4) throw Error('Expected four primary feathers');
  spans.sort((a, b) => a - b);
  for (const side of [-1, 1]) {
    const spine = (u) => [
      side * (0.116 + 0.343 * u + 0.032 * sin(PI * u)),
      0.03 + 1.095 * u,
      -0.088 * u - 0.244 * u * u,
    ];
    // Brass saddles over leather tabs join the bottom of each rail
    // to the belt as the rider leans forward.
    timber(root, quill, [side * 0.082, 0.052, 0.096], spine(0.044), 0.067, 0.049);
    timber(root, brass, spine(0.016), spine(0.073), 0.056, 0.051);
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      timber(root, quill, spine(t), spine(t + 1 / 9), 0.041, 0.031);
      if (i % 2 === 0) timber(root, brass, spine(t), spine(t + 0.034), 0.045, 0.038);
    }
    for (let i = 0; i < spans.length; i++)
      for (let j = 0; j < 2; j++) {
        const u = ((spans[i] - spans[0]) / (spans.at(-1) - spans[0])) * 0.66 + 0.17 + 0.087 * j;
        const [x, y, z] = spine(u);
        const axis = new Vector3(side * 0.19, 0.91, 0.56);
        const path = (t) => [
          x + side * t * (0.107 + 0.049 * u),
          y + t * (0.09 + u * 0.186) + 0.062 * sin(t * PI),
          z - (0.264 + 0.077 * u) * t,
        ];
        feather(f, path, 0.059, axis, j ? 0xe0cfb0 : 0xece0ca, i === 0 ? quill : 0x968677, 2 * i + j, 11);
        const small = (t) => [x + side * (0.014 + 0.067 * t), y + 0.146 * t + 0.031 * sin(t * PI), z - 0.142 * t];
        feather(f, small, 0.046, axis, j ? 0xa89167 : bone, amber, i + j, 7);
      }
  }
  f.addTo(root);
  return root;
}
