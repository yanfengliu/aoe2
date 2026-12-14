import { lengthenStep } from './draftWalk.mjs';
import { easternDress, wearsScales } from './easternDress.mjs';
import { company } from './company.mjs';
import { procession } from './pilgrimWalk.mjs';
import { vestments } from './vestments.mjs';
import { ranger } from './ranger.mjs';
import { northernDress, isNorthern } from './north.mjs';
import { fieldDress } from './fieldDress.mjs';
import { elephant } from './elephant.mjs';
import { ridingFit } from './riding.mjs';
import { closedHelm } from './helms.mjs';
import { regalia } from './regalia.mjs';
import { tailorBones, drape } from './apronMotion.mjs';
import { dress } from './wardrobe.mjs';
import { civilian } from './tailor.mjs';
import { ridingCoat, ridingProfile } from './ridingCoat.mjs';
import { Buffer } from 'node:buffer';
import * as T from 'three';
import { characterSilhouette } from './silhouette.mjs';
import { freeModel } from './studio.mjs';
import { fieldTriangles } from './actorDetail.mjs';
import { packGeometry, compress } from './packing.mjs';
import { paint } from './colors.mjs';
import { wolf } from './wolf.mjs';
import { stag } from './deer.mjs';
import { sheep, sheepWalk } from './flock.mjs';
import { wildBoar } from './boar.mjs';
import { camel } from './camel.mjs';

import { horse, paddockHorse } from './courser.mjs';
const creatures = new Map([
  ['camel', camel],
  ['elephant', elephant],
  ['horse', horse],
  ['paddockHorse', paddockHorse],
  ['dray', (bones) => horse(bones, 'harness')],
  ['barded', (bones) => horse(bones, 'barding')],
  ['boar', wildBoar],
  ['sheep', sheep],
  ['deer', stag],
  ['wolf', wolf],
]);

const people = {
  villager: 'villager-40255c',
  farmer: 'farmer-304a43',
  guard: 'village-guard-5f0f6f',
  knight: 'armoured-knight-hero-07121f',
  champion: 'human-knight-base',
  monk: 'human-priest-base',
  archer: 'horse-archer-44924e',
  longbow: 'horse-archer-44924e',
  pike: 'spear-soldier-base',
  warrior: 'ashigaru-foot-soldier-806707',
  janissary: 'ashigaru-foot-soldier-806707',
  matron: 'older-woman-with-a-basket-base',
  swordsman: 'human-warrior-base',
  huskarl: 'human-warrior-base',
  berserker: 'human-warrior-base',
  woad: 'human-warrior-base',
  marksman: 'crossbowman-base',
  arbalest: 'crossbowman-base',
  chuKoNu: 'crossbowman-base',
  conquistador: 'crossbowman-base',
  samurai: 'samurai-warrior-f2ebbe',
  lancer: 'young-lancer-104dc9',
  horseman: 'young-lancer-104dc9',
  rider: 'lancer-rider-12d854',
  camelRider: 'lancer-rider-12d854',
  veteran: 'slim-knight-base',
  templar: 'broad-knight-base',
  friar: 'buddhist-monk-39f498',
};
const beasts = {
  horse: 'saddled-horse-da86d3',
  dray: 'saddled-horse-da86d3',
  barded: 'barded-war-horse-6e921e',
  sheep: 'sheep-base',
  deer: 'deer-base',
  boar: 'pig-base',
  wolf: 'wolf-base',
  camel: 'camel-base',
  elephant: 'elephant-base',
  paddockHorse: 'horse-base',
};

function combine(id, root, bones) {
  if (ridingProfile(id)) return dress(id, ridingCoat(id, root, bones), bones);
  if (wearsScales(id)) return dress(id, easternDress(id, root, bones), bones);
  if (id === 'guard' || id === 'pike' || id === 'champion') return dress(id, company(id, root, bones), bones);
  if (id === 'archer' || id === 'longbow') return dress('archer', ranger(id, root, bones), bones);
  if (id === 'monk' || id === 'friar') return dress(id, vestments(id, bones), bones);
  if (isNorthern(id)) return dress(id, northernDress(id, bones), bones);
  if (id === 'warrior' || id === 'janissary') return dress(id, fieldDress(id, bones), bones);
  if (closedHelm(id)) return dress(id, regalia(id, bones), bones);
  return dress(id, civilian(id, root, bones), bones);
}

const axisX = new T.Vector3(1, 0, 0),
  axisY = new T.Vector3(0, 1, 0),
  axisZ = new T.Vector3(0, 0, 1);
function rotate(root, name, axis, angle) {
  const bone = root.getObjectByName(name);
  const localAxis = axis.clone().applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
  bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(localAxis, angle));
}
// Take longer to raise the tool than to bring it down. Leave the other
// hand near the hip. The older villager carries a basket in her right hand.
function workPose(root, phase, id, strength = 1) {
  const leftHanded = id === 'matron';
  const angle = phase * 2 * Math.PI;
  const lift = strength * (0.5 - 0.5 * Math.cos(angle - 0.49 * (1 - Math.cos(angle))));
  const lean = 0.09 + (1 - lift) * 0.32;
  const side = leftHanded ? 'Left' : 'Right';
  rotate(root, 'Spine', axisX, lean);
  rotate(root, 'Spine1', axisY, (leftHanded ? -1 : 1) * (0.16 - 0.26 * lift));
  rotate(root, 'Head', axisX, -lean * 0.43);
  rotate(root, side + 'Arm', axisX, -(leftHanded ? 0.45 : 0.68) - 1.01 * lift);
  rotate(root, side + 'ForeArm', axisX, -0.37 - 0.46 * lift);
  rotate(root, side + 'Hand', axisX, (leftHanded ? 0.69 : 0.94) + 0.29 * lift);
  rotate(root, leftHanded ? 'RightArm' : 'LeftArm', axisX, -lean);
}

// Pick with the left hand and carry with the right. Counter-rotate the
// wrist so the basket stays level while the body leans toward the crop.
function harvestPose(root, phase, id) {
  const reach = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI);
  const lean = 0.18 + 0.35 * reach;
  rotate(root, 'Spine', axisX, lean);
  rotate(root, 'Spine1', axisY, 0.05 - 0.23 * reach);
  rotate(root, 'Head', axisX, 0.03 - lean * 0.29);
  rotate(root, 'RightArm', axisX, -lean - 0.25);
  rotate(root, 'RightForeArm', axisX, -0.39);
  rotate(root, 'RightHand', axisX, 0.64);
  // Leave room for the rim beside the hem, even at full reach.
  const spread = id === 'villager' ? 0.516 + 0.111 * reach : id === 'farmer' ? 0.22 : 0.56 + 0.219 * reach;
  if (spread) {
    rotate(root, 'RightArm', axisZ, -spread);
    rotate(root, 'RightHand', axisZ, spread);
  }
  rotate(root, 'LeftArm', axisX, -lean - 0.84 * reach);
  rotate(root, 'LeftForeArm', axisX, -0.4 + 0.32 * reach);
  rotate(root, 'LeftArm', axisY, -0.52 * (1 - reach));
}

function poseAction(root, phase, id) {
  const archer = id === 'archer' || id === 'longbow' || (id !== 'samurai' && wearsScales(id));
  const swing = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI);
  const reach = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI + 0.67);
  rotate(root, 'Spine', axisX, 0.04 + reach * 0.186);
  rotate(root, 'Spine1', axisY, (swing - 0.4) * (archer ? 0.63 : 0.43));
  for (const side of ['Left', 'Right']) {
    const main = side === 'Right';
    const extension = archer ? 1.35 : main ? 1.78 : 0.85;
    rotate(root, side + 'Arm', axisX, -swing * extension);
    rotate(root, side + 'ForeArm', axisX, -(0.34 + reach * (archer && main ? 1.18 : 0.61)));
    rotate(root, side + 'Arm', axisY, (main ? 1 : -1) * reach * (archer ? 0.56 : 0.33));
  }
}

function sample(id, root, bones, bind, clip, steps, pose) {
  if (!clip) throw Error('No clip for ' + id);
  const mix = new T.AnimationMixer(root);
  mix.clipAction(clip).play();
  const data = Buffer.alloc(steps * bones.length * 24);
  const mat = new T.Matrix4();
  // Three only writes tracks when their value changes. Keep our procedural
  // offsets out of the mixer so constant tracks never accumulate a rotation.
  const original = pose ? bones.map((bone) => bone.quaternion.clone()) : null;
  let p = 0;
  for (let frame = 0; frame < steps; frame++) {
    const t = frame / steps;
    mix.setTime(clip.duration * t);
    if (original) {
      bones.forEach((bone, i) => original[i].copy(bone.quaternion));
      pose(root, t, id);
    }
    root.updateMatrixWorld(true);
    drape(bones, t, clip.name === 'Walk');
    if (id === 'dray' && clip.name === 'Walk') lengthenStep(bones);
    for (let i = 0; i < bones.length; i++) {
      mat.multiplyMatrices(bones[i].matrixWorld, bind[i]);
      for (const j of [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14]) {
        data.writeInt16LE(Math.round(mat.elements[j] * 4096), p);
        p += 2;
      }
    }
    if (original) bones.forEach((bone, i) => bone.quaternion.copy(original[i]));
  }
  mix.stopAllAction();
  mix.uncacheRoot(root);
  return compress(data);
}

// A socket uses the same skin rows as its vertex. A rest-space frame that
// is upright on the first idle sample follows the hand or head in every clip.
function attachments(root, bones, bind, clip) {
  const mix = new T.AnimationMixer(root);
  mix.clipAction(clip).play();
  mix.setTime(0);
  root.updateMatrixWorld(true);
  const joints = {};
  for (const [name, key] of [
    ['head', 'Head'],
    ['hand', 'RightHand'],
    ['left', 'LeftHand'],
    ['back', 'Spine1'],
  ]) {
    const n = bones.indexOf(root.getObjectByName(key));
    if (n < 0) throw Error('Missing socket ' + key);
    const basis = bones[n].matrixWorld;
    const pivot = new T.Matrix4().copyPosition(basis);
    const anchor = new T.Matrix4().multiplyMatrices(basis, bind[n]).invert().multiply(pivot);
    joints[name] = [n, ...anchor.toArray().map((v) => Number(v.toFixed(5)))];
  }
  mix.stopAllAction();
  mix.uncacheRoot(root);
  return joints;
}

export async function actors() {
  const catalog = {};
  const rider = await freeModel(people.archer);
  const ride = rider.animations.find((c) => c.name === 'Ride');
  for (const [id, source] of Object.entries({ ...people, ...beasts })) {
    const root = await freeModel(source);
    root.updateMatrixWorld(true);
    const bones = tailorBones(
      id,
      (root.getObjectByName('body') ?? root.getObjectByProperty('isSkinnedMesh', true)).skeleton.bones,
    );
    const geometry = id in people ? combine(id, root, bones) : creatures.get(id)(bones);
    const ground = geometry.boundingBox.min.y;
    // The decoder lifts packed vertices by -minY. Cancel that lift before
    // skinning when a prop extends below the feet in the bind pose.
    const bind = bones.map((b) =>
      b.matrixWorld
        .clone()
        .invert()
        .multiply(new T.Matrix4().makeTranslation(0, ground, 0)),
    );
    const get = (name) => root.animations.find((c) => c.name === name);
    const walk = get(id === 'horse' || id === 'barded' ? 'Run' : 'Walk');
    const pilgrim = id === 'friar' ? procession(geometry, bones, bind) : null;
    const rig = {
      joints: bones.length,
      idle: sample(id, root, bones, bind, get('Idle'), 8, pilgrim?.idle),
      walk: sample(
        id,
        root,
        bones,
        bind,
        id === 'sheep' ? sheepWalk(walk) : walk,
        pilgrim || id === 'dray' ? 24 : 12,
        pilgrim?.walk,
      ),
    };
    if (id in people) {
      const action = (pose) => sample(id, root, bones, bind, get('Idle'), 10, pose);
      if (id === 'villager' || id === 'farmer' || id === 'matron') {
        rig.action = action(workPose);
        rig.mine = action((actor, t, key) => workPose(actor, t, key, 0.67));
        rig.harvest = action(harvestPose);
      } else rig.action = action(pilgrim?.blessing ?? poseAction);
      rig.sockets = attachments(root, bones, bind, get('Idle'));
      if (
        [
          'guard',
          'knight',
          'champion',
          'archer',
          'pike',
          'monk',
          'horseman',
          'camelRider',
          'rider',
          'conquistador',
          'swordsman',
        ].includes(id)
      ) {
        rig.ride = sample(id, root, bones, bind, get('Ride') ?? ride, 8);
      }
    }
    const field = fieldTriangles(geometry, rig);
    catalog[id] = packGeometry(geometry, paint(id), rig, undefined, field);
    const { detailStart, finishes, saddle } = geometry.userData;
    if (detailStart !== undefined) catalog[id].detailStart = detailStart;
    if (finishes) catalog[id].finishes = finishes;
    if (saddle) catalog[id].saddle = saddle;
    catalog[id].hull = characterSilhouette(geometry, rig.idle);
    if (rig.ride) {
      catalog[id].seated = characterSilhouette(geometry, rig.ride);
      catalog[id].rider = ridingFit(geometry, bones, rig);
    }
  }
  return catalog;
}
