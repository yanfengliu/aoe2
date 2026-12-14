// Form Foundry landmarks sit on one of five regional courts. Every set
// keeps a raised dais, a clear gate, and cloth in the owning seat's colour.
import { alpineAbbey } from './alpineAbbey.mjs';
import { oasisAbbey } from './oasisAbbey.mjs';
import { pagodaAbbey } from './pagodaAbbey.mjs';
import { lagoonAbbey } from './lagoonAbbey.mjs';
import { templeAbbey } from './templeAbbey.mjs';
import { oasisHall } from './oasisHall.mjs';
import { pagodaHall } from './pagodaHall.mjs';
import { templeHall } from './templeHall.mjs';
import { alpineHall } from './alpineHall.mjs';
import { lagoonHall } from './lagoonHall.mjs';
import { adobe } from './adobe.mjs';
import { chalet } from './chalet.mjs';
import { villa } from './villa.mjs';
import { hanok } from './hanok.mjs';
import { recipe } from './studio.mjs';
import {
  beam,
  box,
  brass,
  cream,
  dark,
  door,
  fit,
  flag,
  group,
  light,
  panel,
  roof,
  round,
  shadow,
  slate,
  stone,
  team,
  trim,
  wood,
} from './joinery.mjs';

const tile = 0xba5835;
const jade = 0x167c76;
const red = 0x9d2d19;
const sand = 0xe3b87c;
const styles = {
  alpine: { tower: 'nordic-timber-cabin', color: wood },
  oasis: { tower: 'turkish-domed-hammam', color: sand },
  pagoda: { tower: 'kyoto-tiered-pagoda', color: red },
  lagoon: { tower: 'town-clock-tower', color: tile },
  temple: { tower: 'mayan-stepped-pyramid', color: jade },
};

function court(w, d, edge, h = 0.18) {
  const g = group();
  box(g, dark, 0, h * 0.25, 0, w, h * 0.5, d);
  box(g, edge, 0, h * 0.59, 0, w - 0.04, h * 0.18, d - 0.04);
  box(g, light, 0, h * 0.8, 0, w - 0.1, h * 0.4, d - 0.1);
  return g;
}

function stairs(parent, x, z, width, height, depth, n = 4) {
  for (let i = 0; i < n; i++) {
    const h = height * (1 - i / n);
    box(parent, i % 2 ? stone : light, x, h / 2, z + (depth * (i + 0.5)) / n, width, h, depth / n + 0.015);
  }
}

function banner(g, x, y, z, w, length) {
  box(g, beam, x, y, z, w * 1.32, 0.055, 0.069);
  box(g, team, x, y - length * 0.51, z, w, length, 0.023);
  box(g, trim, x, y - length * 0.91, z + 0.013, w, 0.043, 0.018);
  box(g, brass, x, y - length * 0.44, z + 0.014, w * 0.4, w * 0.4, 0.024).rotation.z = Math.PI / 4;
}

function eaves(g, x, y, z, width, color = team) {
  // Swept ridge and upturned corners. The wing ends are separate planes
  // so their silhouettes and the warm underside read against the sky.
  for (const dir of [-1, 1]) {
    const face = group(g, x, y, z, dir < 0 ? Math.PI : 0);
    for (const axis of [0, Math.PI / 2]) {
      const side = group(face, 0, 0, 0, axis);
      for (const sign of [-1, 1]) {
        const plank = box(side, color, sign * width * 0.247, 0, width * 0.219, width * 0.51, 0.081, width * 0.584);
        plank.rotation.z = sign * 0.124;
        plank.rotation.x = 0.316;
      }
      box(side, brass, 0, -0.118, width * 0.385, width * 0.839, 0.034, 0.044);
    }
  }
  round(g, slate, x, y + 0.128, z, width * 0.417, 0.212, 0.055, 4).rotation.y = Math.PI / 4;
  round(g, brass, x, y + 0.267, z, 0.048, 0.178, 0.006);
}

function towerRoof(g, style, y) {
  if (style === 'pagoda') return eaves(g, 0, y, 0, 1.263);
  if (style === 'oasis') {
    round(g, cream, 0, y, 0, 0.518, 0.18, 0.468);
    round(g, jade, 0, y + 0.213, 0, 0.459, 0.332, 0.268, 12);
    round(g, brass, 0, y + 0.453, 0, 0.281, 0.182, 0.021, 12);
    return;
  }
  if (style === 'alpine') return roof(g, 0, y - 0.026, 0, 1.093, 1.103, 0.695);
  if (style === 'lagoon') {
    round(g, tile, 0, y + 0.241, 0, 0.841, 0.542, 0.151, 4).rotation.y = Math.PI / 4;
    round(g, brass, 0, y + 0.556, 0, 0.096, 0.18, 0.01);
    return;
  }
  for (let i = 0; i < 3; i++)
    box(g, [jade, light, jade][i], 0, y + i * 0.123, 0, 1.18 - i * 0.216, 0.141, 1.18 - i * 0.216);
}

function stronghold(style) {
  const { tower, color } = styles[style];
  const g = court(4.432, 4.184, color);
  const floor = group(g, 0, 0.18);
  for (let i = 0; i < 4; i++) {
    const side = group(floor, 0, 0, 0, i * Math.PI * 0.5);
    box(side, stone, 0, 0.889, 1.431, 3.292, 1.778, 0.376);
    box(side, color, 0, 1.629, 1.431, 3.33, 0.176, 0.419);
    for (let j = -3; j <= 3; j++) box(side, light, 0.329 * j, 1.89, 1.431, 0.186, 0.306, 0.372);
    box(side, dark, 0, 0.132, 1.431, 3.426, 0.254, 0.476);
    for (const x of [-0.893, 0.893]) {
      box(side, shadow, x, 1.036, 1.624, 0.078, 0.414, 0.032);
      banner(side, x, 1.536, 1.662, 0.205, 0.838);
    }
    const watch = group(side, 1.422, 0, 1.409);
    box(watch, light, 0, 1.176, 0, 0.848, 2.352, 0.867);
    for (const y of [0.181, 1.623, 2.3]) box(watch, color, 0, y, 0, 0.922, 0.152, 0.939);
    for (const x of [-0.192, 0.192]) {
      box(watch, shadow, x, 1.942, 0.439, 0.075, 0.322, 0.023);
      box(watch, shadow, 0.429, 1.942, x, 0.023, 0.322, 0.075);
    }
    towerRoof(watch, style, 2.421);
  }
  door(floor, 0, 0.006, 1.709, 0.897, 1.55);
  stairs(floor, 0, 1.71, 1.197, 0.179, 0.331, 3);
  if (style === 'alpine') fit(floor, recipe('mossy-stone-keep'), 0, -0.103, 2.185, 2.177, 4.167);
  else fit(floor, recipe(tower), 0, -0.133, 2.424, 2.435, 3.771);
  flag(floor, 0, 3.54, -0.133, 1.209);
  return g;
}

function shrine(style) {
  const { color } = styles[style];
  const g = court(3.964, 3.833, color);
  const base = group(g, 0, 0.18);
  const central = {
    alpine: 'stone-parish-chapel',
    lagoon: 'venetian-canal-palazzo',
    temple: 'mayan-stepped-pyramid',
    pagoda: 'kyoto-tiered-pagoda',
    oasis: 'turkish-domed-hammam',
  }[style];
  const baseY = 0.627;
  for (let i = 0; i < 4; i++) {
    box(base, i % 2 ? light : stone, 0, 0.086 + i * 0.156, 0, 3.71 - 0.18 * i, 0.176, 3.511 - 0.183 * i);
  }
  stairs(base, 0, 1.246, 1.069, baseY, 0.634, 6);
  fit(base, recipe(central), 0, -0.193, 2.72, 2.534, 3.353, baseY);
  if (style === 'alpine') {
    const belfry = group(base, 0.706, 0, 0.887);
    box(belfry, light, 0, 1.786, 0, 0.946, 3.572, 0.943);
    panel(belfry, 0, 2.913, 0.472, 0.337, 0.575);
    roof(belfry, 0, 3.563, 0, 1.325, 1.319, 0.917);
  }
  for (const x of [-1.324, 1.324]) {
    const front = group(base, x, baseY, 1.25);
    box(front, color, 0, 0.795, 0, 0.234, 1.59, 0.24);
    banner(front, 0, 1.437, 0.169, 0.314, 1.041);
    const spire = group(base, x, 0.207, -1.155);
    box(spire, cream, 0, 1.538, 0, 0.76, 3.074, 0.762);
    for (const y of [0.753, 1.938, 3.125]) box(spire, color, 0, y, 0, 0.842, 0.139, 0.842);
    towerRoof(spire, style, 3.25);
    flag(spire, 0, 3.217, 0, 1.322);
  }
  if (style === 'pagoda') fit(base, recipe('torii-shrine'), 0, 1.401, 2.128, 0.754, 1.533, 0.051);
  if (style === 'oasis') fit(base, recipe('desert-bazaar-caravanserai'), 0, 0.927, 1.939, 1.332, 1.471, baseY);
  return g;
}

const abbeys = {
  alpine: alpineAbbey,
  oasis: oasisAbbey,
  pagoda: pagodaAbbey,
  lagoon: lagoonAbbey,
  temple: templeAbbey,
};
const halls = { alpine: alpineHall, lagoon: lagoonHall, oasis: oasisHall, pagoda: pagodaHall, temple: templeHall };

const homes = {
  alpine: chalet,
  pagoda: hanok,
  lagoon: villa,
  oasis: (court) => adobe(court, false),
  temple: (court) => adobe(court, true),
};

export function regions() {
  const models = {};
  for (const name of Object.keys(styles)) {
    models[name + 'Hall'] = halls[name]();
    const home = homes[name];
    models[name + 'House'] = home(false);
    models[name + 'Court'] = home(true);
    models[name + 'Abbey'] = abbeys[name]();
    models[name + 'Keep'] = stronghold(name);
    models[name + 'Wonder'] = shrine(name);
  }
  return models;
}
