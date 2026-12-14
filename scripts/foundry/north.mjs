import { tailored } from './cut.mjs';
import { belt } from './regaliaTrim.mjs';
import { armPattern, pants } from './regaliaLimbs.mjs';
import { complexion } from './portrait.mjs';
import { coat } from './northCoats.mjs';
import { trimCoat } from './northTrim.mjs';
import { team, slate, trim } from './joinery.mjs';
const tan = 0xb68a54,
  oak = 0x714329,
  flax = 0xdab796,
  iron = 0x6d7377;
const cuts = {
  swordsman: { scale: 1, shirt: 0x865333, breeches: 0x594535, boot: 390 },
  huskarl: { scale: 1.037, shirt: iron, breeches: 0x4e433e, boot: 409 },
  berserker: { scale: 1.061, shirt: 0x73422b, breeches: 0x49372c, boot: 354 },
  woad: { scale: 0.968, shirt: 0xdcc699, breeches: 0x4f462f, boot: 276 },
};
export function isNorthern(id) {
  return Object.hasOwn(cuts, id);
}

function arms(g, p, side, finish) {
  const { sleeve } = armPattern(g, p, side);
  const exposed = p.fur || p.sash;
  const c = exposed ? p.skin : p.mail ? team : flax;
  sleeve([
    [p.fur ? -0.44 : -0.27, 0, 0, c],
    [p.fur ? -0.32 : -0.173, 53, 58, c],
    [-0.09, 66, 69, c],
    [0.12, 74, 77, c],
    [0.37, 66, 72, c],
    [0.572, 62, 66, c],
    [0.788, 53, 58, c],
    [0.953, 48, 54, c],
    [1.02, 48, 51, c],
    [1.17, 53, 54, c],
    [1.44, 46, 49, c],
    [1.71, 37, 41, c],
    [1.921, 34, 36, c],
  ]);
  finish(exposed ? 'skin' : 'cloth');
  if (p.sash) {
    sleeve([
      [0.54, 66, 69, 0x285375],
      [0.59, 66, 69, 0x285375],
    ]);
    sleeve([
      [0.63, 65, 68, 0x285375],
      [0.665, 64, 67, 0x285375],
    ]);
    finish('skin');
  }
  if (!p.fur) {
    const shade = p.mail ? iron : team;
    const cuff = p.sash ? 0.28 : 0.59;
    sleeve([
      [-0.43, 0, 0, shade],
      [-0.29, 41, 52, shade],
      [-0.175, 57, 66, shade],
      [-0.05, 76, 79, shade],
      [0.084, 85, 88, shade],
      [cuff * 0.66, 84, 88, shade],
      [cuff, 79, 82, shade],
      [cuff + 0.034, 80, 83, p.mail ? tan : trim],
      [cuff + 0.065, 78, 79, shade],
      [cuff + 0.087, 61, 64, slate],
    ]);
    finish(p.mail ? 'metal' : 'cloth');
  }
  if (p.mail) {
    sleeve(
      [
        [-0.329, 0, 0, iron],
        [-0.246, 62, 73, iron],
        [-0.173, 83, 84, 0x8e9ca2],
        [-0.076, 91, 93, 0xc4cace],
        [0.041, 98, 102, 0xa6afb1],
        [0.113, 99, 103, 0x8f989e],
        [0.155, 99, 103, 0x494f56],
        [0.167, 98, 102, 0xe0ac66],
        [0.189, 98, 101, 0xe0ac66],
        [0.201, 90, 93, 0x424647],
        [0.271, 93, 98, 0x929ea1],
        [0.321, 93, 96, 0x727d84],
        [0.34, 89, 94, 0x414850],
        [0.408, 91, 94, 0x8f959a],
        [0.423, 81, 84, 0x45494e],
      ],
      14,
    );
    finish('metal');
  }
  const cover = p.mail ? 0x48535d : oak;
  sleeve([
    [1.235, 51, 52, oak],
    [1.25, 58, 58, tan],
    [1.281, 58, 59, cover],
    [1.367, 54, 56, cover],
    [1.645, 46, 49, cover],
    [1.759, 43, 44, tan],
    [1.795, 39, 41, oak],
  ]);
  finish(p.mail ? 'metal' : 'leather');
  sleeve([
    [1.339, 57, 59, slate],
    [1.36, 57, 59, team],
    [1.446, 54, 56, team],
    [1.47, 53, 55, slate],
  ]);
  finish('cloth');
}
export function northernDress(id, bones) {
  return tailored(
    id,
    bones,
    (g, cut, finish) => {
      const p = {
        ...cut,
        ...cuts[id],
        skin: complexion(id),
        mail: id === 'huskarl',
        fur: id === 'berserker',
        sash: id === 'woad',
      };
      for (const side of ['Left', 'Right']) {
        pants(g, p, side, finish);
        arms(g, p, side, finish);
      }
      coat(g, p, finish);
      belt(g, p, finish);
      trimCoat(g, p, finish);
    },
    3900,
  );
}
