import { studioPiece } from './regaliaTrim.mjs';
import { recipe } from './studio.mjs';
import { team, slate, trim } from './joinery.mjs';
const { cos, sin, atan2 } = Math;
const amber = 0xffc560,
  copper = 0xb67b35,
  black = 0x40271b,
  jade = 0x288779;

function band(g, p, finish) {
  const rows = [
    [936, 192, 149, black],
    [949, 202, 155, slate],
    [964, 202, 154, p.long ? 0xa13d22 : team],
    [987, 193, 150, p.long ? 0xd1582d : trim],
    [1007, 193, 147, p.long ? 0xa73b24 : team],
    [1015, 182, 137, black],
  ];
  g.strip(rows.length, 24, (i, a) => {
    const [y, w, d, c] = rows[i];
    return g.point(w * sin(a), y + 9 * sin(2 * a + i * 0.74), d * cos(a), c, 'Hips');
  });
  finish('cloth');
  const belt = [
    [968, 204, 160, black],
    [972, 205, 162, copper],
    [976, 205, 162, black],
    [991, 204, 160, black],
    [994, 204, 160, copper],
    [997, 198, 154, black],
  ];
  g.strip(belt.length, 24, (i, a) => {
    const [y, w, d, c] = belt[i];
    return g.point(w * sin(a), y + 9 * sin(a), d * cos(a), c, 'Hips');
  });
  finish('leather');
  g.blob('Hips', amber, 0, 982, 162, p.long ? 31 : 42, p.long ? 25 : 39, 11, 10, 5);
  finish('gold');
  g.blob('Hips', p.long ? black : jade, 0, 982, 169, 20, 17, 9, 9, 4);
  finish('leather');
}

function mantle(g, finish) {
  const front = recipe('forest-druid-shaman').getObjectByName('Chest');
  const stones = front.children.filter((c) => c.geometry?.type === 'SphereGeometry' && c.scale.x === 0.11);
  if (stones.length !== 10) throw Error('Missing radial collar');
  g.strip(5, 32, (i, a) => {
    const y = [1298, 1305, 1344, 1398, 1414][i] + (1 - cos(a)) * 24;
    return g.point(
      [212, 213, 202, 147, 76][i] * sin(a),
      y,
      [157, 159, 152, 129, 78][i] * cos(a),
      [copper, amber, jade, amber, copper][i],
      'Spine2',
    );
  });
  finish('gold');
  for (const stone of stones) {
    const { x, z } = stone.position;
    const a = atan2(x / 0.34, z / 0.26);
    const y = 1352 - 25 * cos(a);
    g.blob(
      'Spine2',
      stone.material.color.getHex() === 0xc99c4e ? amber : jade,
      187 * sin(a),
      y,
      160 * cos(a),
      24,
      36,
      12,
      8,
      4,
      -sin(a) * 0.33,
    );
  }
  finish('gold');
  g.blob('Spine2', amber, 0, 1296, 162, 46, 52, 12, 12, 6);
  g.blob('Spine2', jade, 0, 1296, 171, 32, 35, 9, 9, 4);
  finish('gold');
}

function facing(g, p, finish) {
  // Two columns of buttons taken from the fitted studio jacket.
  const layer = recipe('chief-concierge').getObjectByName('Chest');
  const buttons = layer.children.filter(
    (m) => m.geometry?.type === 'CylinderGeometry' && m.material.color.getHex() === 0xcfa44c,
  );
  for (let pair = 0; pair < 2; pair++) {
    for (const mesh of buttons) {
      const { x, y } = mesh.position;
      const h = 1161 + 832 * y + pair * 137;
      const z = pair ? 145 : 134;
      g.blob(p.spine(h), amber, 662 * x, h, z, 11, 11, 9, 7, 4);
    }
  }
  const rows = [
    [986, 154],
    [1040, 133],
    [1088, 136],
    [1141, 138],
    [1223, 148],
    [1290, 149],
    [1341, 136],
    [1383, 119],
    [1393, 109],
  ];
  for (const sign of [-1, 1])
    g.tube(
      'Hips',
      amber,
      rows.map(([y, z]) => [sign * (y < 1295 ? 7 : 7 + 0.54 * (y - 1295)), y, z, 5, 5, p.spine(y)]),
      6,
    );
  for (let i = 0; i < 4; i++) {
    const y = 1082 + 67 * i;
    const z = i < 2 ? 134 : 144;
    g.tube(
      p.spine(y),
      copper,
      [
        [-63, y, z, 4],
        [0, y - 2, z + 10, 4],
        [63, y, z, 4],
      ],
      6,
    );
  }
  finish('gold');
}

function hipBag(g, finish) {
  const bag = recipe('desert-nomad').getObjectByName('NomadSatchel').removeFromParent();
  bag.position.set(0, 0, 0);
  const theta = -0.725,
    u = sin(theta),
    v = cos(theta);
  for (const hardware of [false, true]) {
    studioPiece(g, bag, 'Hips', (m, c) => {
      if (hardware !== (c === 0x9aaba9)) return;
      const tint = c === 0x9aaba9 ? amber : c === 0xc9975b ? 0x653a23 : c === 0x2f6d7a ? 0x95613c : black;
      return (q) => {
        const w = -q.z * 582,
          d = q.x * 396;
        return [219 * u + w * v + d * u, 927 + q.y * 504, 173 * v + d * v - w * u, tint];
      };
    });
    finish(hardware ? 'gold' : 'leather');
  }
}
// The free end bears on the leading knee, like the worker's apron.
// Model the woven border with extra columns so the stripe follows each fold.
function fall(g, finish) {
  const rows = [
    [581, 86, 214, slate],
    [594, 86, 214, 0xe1ad65],
    [605, 86, 214, slate],
    [621, 85, 213, jade],
    [630, 85, 213, slate],
    [644, 84, 212, team],
    [677, 83, 211, team],
    [718, 82, 210, team],
    [749, 81, 206, team],
    [793, 80, 199, team],
    [852, 78, 190, team],
    [921, 76, 177, slate],
    [965, 71, 156, slate],
  ];
  const widths = [-1, -0.96, -0.89, -0.84, -0.56, 0, 0.56, 0.84, 0.89, 0.96, 1];
  const strip = rows.map(([y, w, d, pigment], j) =>
    widths.map((u, i) => {
      const f = Math.abs(u);
      const c =
        f > 0.97
          ? slate
          : f >= 0.89
            ? amber
            : (j === 7 && (i === 4 || i === 6)) || (i === 5 && (j === 6 || j === 8))
              ? amber
              : pigment;
      const z = d + 4 * cos(8 * u + j * 0.121) - 10 * u * u;
      return g.point(w * u, y + 6 * sin(5 * u + j * 0.12), z, c, [
        'Hips',
        'Apron',
        Math.max(0, Math.min(1, (952 - y) / 31)),
      ]);
    }),
  );
  for (let k = 1; k < strip.length; k++)
    for (let i = 1; i < widths.length; i++) {
      const a = strip[k - 1][i - 1],
        b = strip[k - 1][i],
        c = strip[k][i],
        d = strip[k][i - 1];
      g.face(a, b, c);
      g.face(a, c, d);
    }
  finish('cloth');
}
export function accents(g, p, finish) {
  band(g, p, finish);
  if (p.long) {
    facing(g, p, finish);
    hipBag(g, finish);
  } else {
    mantle(g, finish);
    fall(g, finish);
  }
}
