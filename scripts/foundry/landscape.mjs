import { warWagon } from './coveredWagon.mjs';
import { loadCart } from './tradeCart.mjs';
import { wheelbase, rollingStock } from './axles.mjs';
import { saddleCloth } from './drape.mjs';
import { shoalFish } from './shoal.mjs';
import { brambles } from './brambles.mjs';
import { freeModel, recipe } from './studio.mjs';
import { outcrops } from './outcrops.mjs';
import { woodland } from './woodland.mjs';
import { ferryFloor } from './coastalCraft.mjs';
import { dragonShip, galleonHull, longship, skiff, vesselVariants } from './ships.mjs';
import {
  barrel,
  beam,
  box,
  brass,
  cream,
  dark,
  flag,
  fit,
  group,
  light,
  oak,
  roof,
  round,
  shadow,
  team,
  timber,
  wood,
} from './joinery.mjs';

async function transport() {
  const g = group();
  fit(g, await freeModel('bay-fishing-boat-16e9df'), 0, 0, 1.641, 4.296, 0.881);
  ferryFloor(g);
  for (let k = 0; k < 9; k++) box(g, k % 2 ? wood : oak, 0, 0.679, (k - 4) * 0.228, 1.019, 0.085, 0.219);
  for (const x of [-0.441, 0.441]) {
    for (const z of [-0.88, 0.88]) box(g, beam, x, 0.958, z, 0.061, 0.544, 0.065);
    box(g, team, x, 1.159, 0, 0.073, 0.132, 1.821);
  }
  barrel(g, 0.245, 0.711, -0.578, 0.456);
  barrel(g, -0.214, 0.711, -0.526, 0.411);
  flag(g, -0.242, 0.712, -1.217, 1.543);
  return g;
}

function ram() {
  const g = wheelbase();
  for (const x of [-0.387, 0.387]) for (const z of [-0.731, 0.731]) box(g, beam, x, 0.801, z, 0.119, 0.782, 0.104);
  roof(g, 0, 1.178, 0, 1.125, 1.793, 0.365);
  saddleCloth(g, 1.178, 1.125 / 2, 0.365, 1.273);
  for (const [z, l, r, c] of [
    [0.166, 1.883, 0.154, wood],
    [1.057, 0.222, 0.178, dark],
    [1.175, 0.023, 0.122, light],
  ]) {
    round(g, c, 0, 0.856, z, r, l).rotation.x = Math.PI / 2;
  }
  return g;
}
function engine(kind) {
  const g = wheelbase();
  if (kind === 'bombard') {
    for (const x of [-0.259, 0.259]) box(g, team, x, 0.631, 0, 0.152, 0.404, 0.939);
    const part = group(g, 0, 0.823, 0.108);
    part.rotation.x = Math.PI / 2 - 0.212;
    round(part, 0x404652, 0, 0, 0, 0.224, 1.523, 0.178, 10);
    for (const y of [-0.612, 0.153, 0.705]) round(part, brass, 0, y, 0, 0.23 - y * 0.025, 0.079, 0.234 - y * 0.025, 10);
    round(part, shadow, 0, 0.762, 0, 0.126, 0.014, 0.124, 10);
  } else if (kind === 'trebuchet') {
    for (const x of [-0.341, 0.341])
      for (const s of [-1, 1]) timber(g, wood, [x, 0.43, s * 0.701], [x, 1.743, 0], 0.11);
    box(g, team, 0, 1.742, 0, 0.922, 0.136, 0.137);
    timber(g, beam, [0, 1.012, 0.301], [0, 2.667, -0.559], 0.142);
    box(g, dark, 0, 0.89, 0.311, 0.449, 0.64, 0.463);
    flag(g, 0.357, 1.749, 0, 0.633);
  } else {
    box(g, beam, 0, 0.644, 0, 0.193, 0.403, 1.603);
    for (const s of [-1, 1]) {
      timber(g, wood, [0, 0.839, 0.536], [s * 0.569, 0.839, 0.61], 0.119);
      timber(g, oak, [s * 0.569, 0.839, 0.61], [s * 0.902, 0.839, 0.305], 0.092);
      timber(g, cream, [s * 0.902, 0.839, 0.301], [0, 0.839, -0.59], 0.027);
      box(g, team, s * 0.339, 0.643, 0.173, 0.102, 0.381, 0.655);
    }
  }
  return g;
}

export async function landscape() {
  const trees = await woodland();
  const minerals = await outcrops();
  const fish = shoalFish();
  const galleon = galleonHull();
  flag(galleon, 0, 2.779, 0.013, 0.714);
  return {
    ...trees,
    ...(await brambles()),
    ...minerals,
    fish,
    relic: recipe('brass-armillary-sundial'),
    warWagon: warWagon(),
    ferry: await transport(),
    trireme: await freeModel('trireme-warship-f15a0e'),
    dragonBoat: dragonShip(await freeModel('dragon-boat-1c79b1')),
    fishingBoat: skiff(),
    ...longship(),
    galleon,
    ...vesselVariants(),
    ...rollingStock(),
    ram: ram(),
    trebuchet: engine('trebuchet'),
    bombard: engine('bombard'),
    scorpion: engine('scorpion'),
    cart: loadCart(wheelbase()),
  };
}
