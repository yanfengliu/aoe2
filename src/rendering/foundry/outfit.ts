import { Matrix4 } from 'three';
import type { EconomyResourceKind, UnitActiveVerb } from '../../game/simulation/types';
import type { UnitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import { artwork, type ArtworkId } from './artwork';
import type { AnimationFrames, Socket } from './decodeArtwork';
import type { ModelBatch } from './ModelBatch';
import { supportRelic } from './reliquary';
import { workTool } from './modelSelection';
import type { PoseAtlas } from './poseAtlas';

const transform = new Matrix4();
const extra = new Matrix4();

interface Piece {
  model: ArtworkId;
  joint: Socket;
  x?: number;
  y: number;
  z: number;
  pitch?: number;
  roll?: number;
  scale?: number;
  shaft?: number;
}

// The socket is the wrist in the idle frame. Place the shaft through the
// curled fingers. Its axis runs up local Y, offset in Z on asymmetric tools.
function carried(model: 'mallet' | 'hatchet' | 'pick', left: boolean, low = false): Piece {
  const { origin, size } = artwork[model];
  const offset = origin[2] + size[2] / 2;
  // Both wrists must bring the pick down to the last shelf of stone.
  const pitch = left ? 1.308 : low ? 1.565 : 1.247;
  const sin = Math.sin(pitch),
    cos = Math.cos(pitch);
  // Give a woodcutter an axe and a miner a long-handled pick, preserving
  // the grip and head width for both hands.
  const shaft = model === 'pick' ? 1.75 : model === 'hatchet' ? 1.26 : 1;
  const length = 0.171 * shaft;
  return {
    model, shaft,
    joint: left ? 'left' : 'hand',
    x: left ? -0.012 : 0.007,
    y: (left ? -0.058 : -0.064) - cos * length - sin * offset,
    z: (left ? 0.025 : 0.039) - sin * length + cos * offset,
    pitch,
  };
}
// These pieces are modeled about their own socket. Undo static mesh centering.
function worn(model: ArtworkId, joint: Socket = 'head'): Piece {
  const { origin, size } = artwork[model];
  return { model, joint, x: origin[0] + size[0] / 2, y: origin[1], z: origin[2] + size[2] / 2 };
}
function equipment(left: boolean): Partial<Record<ArtworkId, Piece>> {
  return {
    // A short blade in the reaching hand, with the grip at the wrist.
    // The right wrist stops higher. Angle its point farther down.
    sidearm: {
      model: 'sidearm', joint: left ? 'left' : 'hand', y: -0.08, z: 0.12,
      pitch: left ? 1.85 : 2.18, scale: left ? .48 : .565,
    },
    fruitBasket: {
      model: 'fruitBasket',
      joint: 'hand',
      x: left ? 0.003 : 0.006,
      y: left ? -0.535 : -0.541,
      z: left ? 0.031 : 0.039,
    },
    mallet: carried('mallet', left),
    hatchet: carried('hatchet', left),
    pick: carried('pick', left),
  };
}
// The load rests against the spine, clear of both swinging arms. The
// shorter villager has a lower back socket and a deeper tunic.
const cargo: Record<EconomyResourceKind, ArtworkId> = {
  wood: 'woodLoad', food: 'foodLoad', stone: 'stoneLoad', gold: 'goldLoad',
};
const lowStonePick = carried('pick', false, true);
const tools = equipment(false);
const leftTools = equipment(true);

const crosses: Partial<Record<ArtworkId, Piece>> = {
  friar: { model: 'rank', joint: 'back', y: -0.027, z: 0.188 },
  monk: { model: 'rank', joint: 'back', y: -0.071, z: 0.151 },
  templar: { model: 'rank', joint: 'back', y: -0.115, z: 0.126 },
};
const pennant: Piece = { model: 'pennant', joint: 'back', y: -0.152, z: -0.381, pitch: -0.236 };
// Socket coordinates use the bind frame. The plume's center is behind
// the base because the decoder centers the complete swept silhouette.
const crests: Partial<Record<ArtworkId, Piece>> = {
  champion: { model: 'plume', joint: 'head', y: 0.219, z: -0.061, scale: 0.76 },
  arbalest: { model: 'plume', joint: 'head', y: 0.202, z: -0.058, scale: 0.76 },
  samurai: { model: 'plume', joint: 'head', y: 0.226, z: -0.017, scale: 0.69 },
  archer: { model: 'plume', joint: 'head', y: 0.196, z: -0.076, scale: 0.78 },
  pike: { model: 'plume', joint: 'head', y: 0.213, z: -0.056, scale: 0.78 },
};
const shoulderFlag: Piece = { ...pennant, x: 0.092, z: -0.361, pitch: -0.38, roll: -0.196 };
const eagle: Piece = { model: 'featherFan', joint: 'head', y: 0.125, z: -0.068 };
const archer: Piece = { model: 'featherFan', joint: 'head', y: 0.197, z: -0.111 };
const wings: Piece = { model: 'wings', joint: 'back', y: -0.217, z: -0.391 };
const bundle: Piece = { model: 'bundle', joint: 'back', y: -0.213, z: -0.318 };
const quiver: Piece = { model: 'quiver', joint: 'back', y: -0.103, z: -0.242, pitch: 0.078, scale: 0.76 };
// Lower and cant this case under the wide woven brim, including
// the forward lean. Other carriers have separate fittings.
const wovenCase: Piece = { ...quiver, x: -0.071, y: -0.226, z: -0.197, pitch: -0.119, roll: -0.393, scale: 0.714 };
const beltCase: Piece = { model: 'beltCase', joint: 'back', x: 0.164, y: -0.288, z: 0.102, roll: -0.134 };
const shoulderCase: Piece = { ...quiver, x: -0.051, z: -0.239, y: -0.143, roll: -0.298, pitch: 0.061, scale: 0.732 };
const ridingCase: Piece = { ...quiver, x: -0.039, z: -0.225, y: -0.083, roll: -0.343, pitch: -0.013, scale: 0.691 };
const shield = worn('roundel', 'left');
// A promotion adds a standard to the existing costume. It must not
// erase the silhouette that tells a player which company this is.
const costume: Partial<Record<UnitVisualProfile['signature'], Piece>> = {
  'royal-bracer': { model: 'crown', joint: 'head', y: 0.172, z: 0.006 },
  'lamellar-skirt': { model: 'armet', joint: 'head', y: 0.205, z: -0.124 },
  'raider-torch': { model: 'lamp', joint: 'back', y: -0.087, z: -0.376 },
  'hide-vest': worn('hideCap'),
  'camel-blanket': worn('desertWrap'),
  'axe-bundle': worn('northernCap'),
  'shield-boss': worn('northernCap'),
  'woad-paint': worn('headband'),
  'wolf-pelt': worn('wolfHood'),
  'jaguar-pelt': worn('jaguarHood'),
  'thrown-scimitar': worn('desertWrap'),
  'powder-horn': worn('courtCap'),
};

function badge(p: UnitVisualProfile, key: ArtworkId): Piece | undefined {
  if (p.elite) {
    if (p.signature === 'sashimono-banner') return crests[key];
    return p.signature === 'feather-headdress' || p.signature === 'feather-plume' ? shoulderFlag : pennant;
  }
  switch (p.signature) {
    case 'feather-plume':
    case 'feather-headdress':
      return key === 'archer' ? archer : eagle;
    case 'golden-cross':
    case 'teuton-cross':
      return crosses[key];
    case 'powder-keg':
      return bundle;
    case 'wing':
      return wings;
    case 'horse-crest':
    case 'windlass':
    case 'halberd-tassel':
    case 'horsehair-tassel':
      return crests[key];
    case 'pike-brace':
    case 'plate-barding':
      return pennant;
    default:
      return undefined;
  }
}

/** Extra equipment shares the rigid unit draw. The character frame must already
 * have been written to the atlas. Never reuse the legacy box animation here. */
export function addOutfit(
  batch: ModelBatch,
  atlas: PoseAtlas,
  slot: number,
  body: Matrix4,
  rig: AnimationFrames,
  profile: UnitVisualProfile,
  key: ArtworkId,
  tint: number,
  verb?: UnitActiveVerb,
  field = false,
  haul?: EconomyResourceKind | 'relic',
  lowered = false,
): void {
  function attach(piece: Piece, joint = piece.joint): void {
    atlas.socket(slot, rig, joint, transform);
    transform.premultiply(body).multiply(extra.makeTranslation(piece.x ?? 0, piece.y, piece.z));
    if (piece.pitch) transform.multiply(extra.makeRotationX(piece.pitch));
    if (piece.roll) transform.multiply(extra.makeRotationZ(piece.roll));
    if (piece.shaft) transform.multiply(extra.makeScale(1, piece.shaft, 1));
    if (piece.scale) transform.multiply(extra.makeScale(piece.scale, piece.scale, piece.scale));
    batch.put(piece.model, transform, tint, 1, field && artwork[piece.model].field ? 'field' : undefined);
  }

  // Use the sculpted right palm in bind space. The idle wrist basis differs
  // between skeletons, especially for the veteran and the northern cast.
  function carry(model: ArtworkId): void {
    const hand = rig.sockets!.hand;
    const { origin, size } = artwork[model];
    const scale = key === 'veteran' ? 1.074 : key === 'templar' ? 1.175 : 1;
    const height = model === 'hatchet' ? 0.165 : 0.128;
    const dz = origin[2] + size[2] / 2;
    extra.makeRotationX(Math.PI / 2);
    extra.setPosition(hand[13] - 0.081 * scale, hand[14] - 0.026 * scale - dz, hand[15] - height);
    atlas.joint(slot, hand[0], transform).premultiply(body).multiply(extra);
    batch.put(model, transform, tint, 1, field && artwork[model].field ? 'field' : undefined);
  }

  if (profile.role === 'villager') {
    const item = workTool(verb);
    const tool = lowered && item === 'pick' && key !== 'matron' ? lowStonePick
      : item && (key === 'matron' ? leftTools : tools)[item];
    if (tool) attach(tool);
    else if (haul && haul !== 'relic') {
      const short = key === 'matron';
      attach({ model: cargo[haul], joint: 'back', y: short ? -.17 : -.23, z: short ? -.305 : -.282 });
    }
    return;
  }
  if (haul === 'relic' && (key === 'friar' || key === 'monk')) {
    supportRelic(atlas, slot, rig, key === 'monk', transform);
    batch.put('relic', transform.premultiply(body), tint, 1, 'inHand');
  }
  const outfit = costume[profile.signature];
  if (outfit) attach(outfit);
  if (profile.elite && (profile.signature === 'feather-headdress' || profile.signature === 'feather-plume'))
    attach(key === 'archer' ? archer : eagle);
  const insignia = badge(profile, key);
  if (insignia) attach(insignia);
  if (key === 'archer' || key === 'longbow') attach(profile.mount === 'none' ? shoulderCase : ridingCase);
  if (profile.signature === 'javelin-bundle') attach(quiver);
  if (profile.signature === 'bolt-magazine') attach(wovenCase);
  if (key === 'marksman' || key === 'arbalest' || key === 'conquistador') attach(beltCase);
  const northern = key === 'swordsman' || key === 'huskarl' || key === 'woad' || key === 'berserker';
  if ((northern || key === 'lancer') && profile.shield === 'round') attach(shield);
  if (profile.signature === 'axe-bundle') carry('hatchet');
  else if (key === 'samurai') carry('lacquer');
  else if (key === 'templar' || key === 'veteran') carry('courtSteel');
  else if (key === 'warrior' && profile.weapon === 'sword') carry('jade');
  else if (northern || ((key === 'guard' || key === 'knight') && profile.weapon === 'sword')) carry('sidearm');
}
