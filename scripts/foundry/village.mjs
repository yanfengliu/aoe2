import { TorusGeometry } from 'three';
import { recipe } from './studio.mjs';
import { beam, box, brass, cream, dark, group, round, team, timber, wood } from './joinery.mjs';
import { fortifications } from './fortifications.mjs';
import { dock } from './harbor.mjs';
import { cottage } from './cottage.mjs';
import { cottages } from './dwellings.mjs';
import { cathedral } from './cathedral.mjs';
import { monastery } from './abbey.mjs';
import { lookout } from './lookouts.mjs';
import { field } from './wheat.mjs';
import { forge } from './ironworks.mjs';
import { workshop } from './wright.mjs';
import { range } from './practice.mjs';
import { mining } from './mine.mjs';
import { logging } from './woodshed.mjs';
import { stable } from './stable.mjs';
import { windmill } from './windmill.mjs';
import { university } from './university.mjs';
import { gateCourt } from './barracks.mjs';
import { tradingHall } from './market.mjs';
import { bellTower } from './bellTower.mjs';
import { stoneTower } from './stoneTower.mjs';
import { town, keep } from './town.mjs';

const pi = Math.PI;
function court(w, d, base = dark) {
  const g = group();
  box(g, base, 0, 0.023, 0, w, 0.046, d);
  box(g, 0xba9367, 0, 0.052, 0, w - 0.067, 0.036, d - 0.067);
  return g;
}

function fishTrap() {
  const model = recipe('timber-fishing-pier');
  const pier = model.getObjectByName('TimberFishingPier');
  const [tile, quay, left, right, ramp] = pier?.children ?? [];
  if (
    tile?.material?.name !== 'Harbor water' ||
    ![quay, left, right].every((m) => m?.material?.name === 'Seawall stone') ||
    ramp?.material?.name !== 'Barnacled piling' ||
    ramp.geometry.type !== 'BoxGeometry'
  ) {
    throw Error('Unexpected studio pier');
  }
  // An offshore trap stands on its own piles. The studio shoreline, its
  // two boulders and its access ramp belong together on the mainland.
  pier.remove(tile, quay, left, right, ramp);
  pier.traverse((part) => {
    if (part.geometry?.type !== 'TorusGeometry') return;
    const { radius, tube, arc } = part.geometry.parameters;
    part.geometry = new TorusGeometry(radius, tube, 3, 8, arc);
  });

  // A pocket net on the open side of the deck. Lash it to the two corner
  // piles. The stretched line between floats sags towards the centre.
  const rope = 0xe3bb79,
    net = 0x60999a,
    x = 1.63;
  const top = (u) => [x, 0.68 - 0.25 * Math.sin(pi * u), -0.82 + u * 2.04];
  for (const end of [0, 1]) {
    const [, y, z] = top(end);
    round(pier, wood, x, 0.47, z, 0.072, 0.84, 0.062, 6);
    round(pier, team, x, 0.875, z, 0.086, 0.11, 0.086, 6);
    timber(pier, rope, [0.64, y, z], [x, y, z], 0.043);
    timber(pier, net, [0.64, 0.13, z], [x, y, z], 0.032);
    timber(pier, net, [0.64, y, z], [x, 0.13, z], 0.032);
  }
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = top(i / n),
      b = top((i + 1) / n);
    timber(pier, rope, a, b, 0.041);
    timber(pier, net, a, [x, 0.13, b[2]], 0.033);
    timber(pier, net, b, [x, 0.13, a[2]], 0.033);
    const [, y, z] = top((i + 0.5) / n);
    round(pier, i % 2 ? cream : brass, x, y + 0.01, z, 0.092, 0.13, 0.075, 6);
  }
  timber(pier, beam, [x, 0.13, top(0)[2]], [x, 0.13, top(1)[2]], 0.043);
  return model;
}

export async function village() {
  const { mill, sails } = windmill();
  return {
    town: town(),
    keep: keep(),
    cottage: await cottage(),
    mill,
    sails,
    market: await tradingHall(court(3.034, 2.775)),
    stable: await stable(),
    forge: await forge(),
    logging: logging(),
    mining: mining(),
    range: range(),
    barracks: gateCourt(court(3.04, 2.87)),
    workshop: workshop(),
    tower: stoneTower(),
    chapel: monastery(),
    university: university(),
    wonder: cathedral(),
    outpost: lookout(),
    dock: dock(),
    fishTrap: fishTrap(),
    farm: field(),
    ...(await fortifications()),
    ...cottages(),
    watch: bellTower(),
  };
}
