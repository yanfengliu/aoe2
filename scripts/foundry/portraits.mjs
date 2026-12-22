// One still from the real renderer per command / selection. The UI has
// no imports from Three or the simulation outside this offline bake.
import * as T from 'three';
import { MAX_PLAYERS } from '../../src/game/simulation/playerColors.ts';
import { resourceTint } from '../../src/game/simulation/prototypeEconomyRules.ts';
import { AUTHORITATIVE_BUILDING_FOOTPRINTS } from '../../src/game/content/buildingFootprints.ts';
import { buildingAppearance, regional, streets } from '../../src/game/content/buildingAppearance.ts';
import { VILLAGER_MODELS } from '../../src/game/content/villagerAppearance.ts';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap.ts';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles.ts';
import { buildingModels, resourceModels, modelFor, mountModel } from '../../src/rendering/foundry/modelSelection.ts';
import { humanScale } from '../../src/rendering/foundry/stride.ts';
import { WorldModels } from '../../src/rendering/foundry/WorldModels.ts';
import { portraitCrop, portraitYaw } from './portraitFraming.mjs';

const sprite = 120;
const resolution = 528;
const columns = 12;
const canvas = (w, h) => Object.assign(globalThis.document.createElement('canvas'), { width: w, height: h });

// Track the true silhouette. A pennant and a sail fit in the frame, a
// villager gets a close-up, and the horse stays in a rider's picture.
function frame(context, head, mounted, worker) {
  const w = resolution;
  let x1 = w,
    y1 = w,
    x2 = 0,
    y2 = 0;
  const data = context.getImageData(0, 0, w, w).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 64) continue;
    const x = (i >> 2) % w,
      y = Math.floor((i >> 2) / w);
    x1 = Math.min(x1, x);
    x2 = Math.max(x2, x);
    y1 = Math.min(y1, y);
    y2 = Math.max(y2, y);
  }
  const joint = head && {
    x: ((head.x + 1) * w) / 2, y: ((1 - head.y) * w) / 2, mounted, worker,
  };
  return portraitCrop([x1, y1, x2, y2], joint, w);
}

function drawSheet(seat, columns, examples) {
  const types = examples ? [...examples.keys()] : [
    ...new Set([...Object.keys(ALL_UNIT_TYPES), ...Object.keys(buildingModels), ...Object.keys(resourceModels), ...VILLAGER_MODELS]),
  ];
  const rows = Math.ceil(types.length / columns);
  const sheet = canvas(columns * sprite, rows * sprite);
  const dest = sheet.getContext('2d');
  dest.imageSmoothingQuality = 'high';
  const work = canvas(resolution, resolution);
  const context = work.getContext('2d', { willReadFrequently: true });
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(resolution, resolution);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.02, 60);
  const scene = new T.Scene();
  const world = new WorldModels(scene);
  const sun = new T.DirectionalLight(0xffecd1, 3.4);
  sun.position.set(6, 9, 5);
  const fill = new T.DirectionalLight(0xb4e5ff, 1.74);
  fill.position.set(-4, 5, -6);
  scene.add(sun, fill, new T.HemisphereLight(0xd3ecff, 0xffce8f, 1.71));

  const backLight = new T.DirectionalLight(0xffedbd, 3.6);
  backLight.position.set(3, 3, -8);
  if (!examples) scene.add(backLight);

  types.forEach((tile, i) => {
    const appearance = VILLAGER_MODELS.indexOf(tile);
    const lot = examples?.get(tile);
    const type = lot?.type ?? (appearance >= 0 ? 'villager' : tile);
    const unit = Object.hasOwn(ALL_UNIT_TYPES, type);
    const building = Object.hasOwn(buildingModels, type);
    const profile = unit && unitVisualProfile(type);
    const { width = 1, height = 1 } = AUTHORITATIVE_BUILDING_FOOTPRINTS[type] ?? {};
    const entity = {
      entityType: type,
      layer: unit ? 'unit' : building ? 'building' : 'resource',
      x: lot?.x ?? -width / 2,
      y: lot?.y ?? -height / 2,
      architecture: lot?.architecture,
      owner: seat || (type === 'sheep' ? null : 1),
      tint: type === 'sheep' ? resourceTint('sheep', seat || null) : 0xffffff,
      id: appearance >= 0 ? appearance : 2,
      footprintWidth: width,
      footprintHeight: height,
    };
    const key = modelFor(entity);
    if ((lot || appearance >= 0) && key !== tile) throw Error('Wrong model for ' + tile);
    const human = unit && !['ship', 'siege'].includes(profile.role) && key !== 'warWagon';
    const mounted = human && Boolean(mountModel(profile));
    const bust = human && !mounted;
    const animal = ['wolf', 'sheep', 'boar', 'deer'].includes(type);
    // Keep the bust framing in model metres when the world's scale changes.
    const size = human ? humanScale(profile) : 0;
    const elephant = human && profile.mount === 'elephant';
    const scale = human ? (elephant ? 1.94 : (bust ? 2.1 : 3.36) * size)
      : building ? 3.55 : animal ? 1.04 : unit ? 2 : 2.65;
    const focus = elephant ? 0.64 : building ? 1.98 : human ? 1.12 * size : animal ? 0.31 : 0.75;
    // Keep eyes visible below the brim and match the scale of the other
    // two faces in a small group portrait.
    const worker = appearance >= 0;
    // Face the horse into the open corner. The hotkey sits at bottom right.
    const yaw = portraitYaw(type, worker ? -0.35 : building ? 0.643 : bust ? -0.48 : mounted ? -0.78 : -1.053);
    const tilt = worker ? (tile === 'farmer' ? -0.72 : 0.15) : building ? 5 : human ? 0.55 : 4.1;
    // A low warm key reaches under a helmet. A backlight separates
    // the ear, hair and reins from the dark navy command tile.
    const subject = unit || animal;
    if (subject) {
      sun.position.set(-7.7, human ? 4.9 : 8, 4.8);
      fill.position.set(6.5, 1, 4.8);
    } else {
      sun.position.set(6, 9, 5);
      fill.position.set(-4, 5, -6);
    }
    sun.intensity = human ? 4.35 : subject ? 3.84 : 3.4;
    fill.intensity = human ? 1.92 : 1.74;
    backLight.intensity = human ? 3.6 : subject ? 2.56 : 0;
    camera.zoom = 1 / scale;
    const x = entity.x + width / 2, z = entity.y + height / 2;
    camera.position.set(x + 10 * Math.sin(yaw), focus + tilt, z + 10 * Math.cos(yaw));
    camera.lookAt(x, focus, z);
    camera.updateProjectionMatrix();
    // A constant facing gives each herd animal a different, repeatable view.
    world.update({
      epoch: 'portrait-' + type,
      entities: [{ entity, identity: type, ground: 0 }],
      covered: new Set(),
      sampleTimeMs: animal ? 1534 : 43,
      preview: null,
    });
    renderer.render(scene, camera);
    context.clearRect(0, 0, resolution, resolution);
    context.drawImage(renderer.domElement, 0, 0);
    const target = [(i % columns) * sprite, Math.floor(i / columns) * sprite, sprite, sprite];
    const head = human && !elephant
      ? new T.Vector3()
          .setFromMatrixPosition(new T.Matrix4().fromArray(world.inspectMatrix(type, 'model-head')))
          .project(camera)
      : null;
    const box = frame(context, head, mounted, worker);
    dest.drawImage(work, ...box, ...target);
  });
  world.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return { sheet, types, rows };
}

// The blue sheet already contains the faces, masonry, timber and wool.
// Keep only the team-coloured areas above it. Both layers use the exact
// same tile grid. A neutral resource uses the unclaimed sheep marking.
function markings(sheet, original) {
  const context = sheet.getContext('2d');
  const image = context.getImageData(0, 0, sheet.width, sheet.height);
  const pixels = image.data;
  let changed = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] !== original[i + 3]) throw Error('Team colour changed a portrait silhouette');
    if (!pixels[i + 3]) continue;
    const delta = Math.max(
      Math.abs(pixels[i] - original[i]),
      Math.abs(pixels[i + 1] - original[i + 1]),
      Math.abs(pixels[i + 2] - original[i + 2]),
    );
    if (delta <= 3) pixels[i + 3] = 0;
    else changed++;
  }
  if (!changed) throw Error('Empty portrait markings');
  context.putImageData(image, 0, 0);
  return sheet;
}

// Keep the 120px command sheet and its colour masks below 512 KiB.
const encode = (sheet, quality = 0.845) => sheet.toDataURL('image/webp', quality);

export function portraits() {
  const { sheet, types, rows } = drawSheet(1, columns);
  const url = encode(sheet);
  const original = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data;
  const teams = {};
  for (let seat = 0; seat <= MAX_PLAYERS; seat++) {
    if (seat !== 1) teams[seat] = encode(markings(drawSheet(seat, columns).sheet, original));
  }
  return { url, teams, types, rows, columns };
}

// Choose real lots for each house, so the renderer applies exactly the same
// variation rule here as it does in a match. Other buildings use the origin.
function facadeLots() {
  const examples = new Map();
  for (const [architecture, set] of Object.entries(regional)) {
    for (const [type, model] of Object.entries(set)) {
      if (type !== 'house') examples.set(model, { architecture, type });
    }
  }
  for (const [architecture, houses] of Object.entries(streets)) {
    for (const model of new Set(houses)) {
      let x = 0;
      while (x < 64 && buildingAppearance('house', architecture, x, 0) !== model) x++;
      if (x === 64) throw Error('Missing house example for ' + model);
      examples.set(model, { architecture, type: 'house', x, y: 0 });
    }
  }
  return examples;
}

// One atlas for the less common portraits. First the blue buildings, then
// just the parts that change colour for each of the other players.
export function facades() {
  const examples = facadeLots();
  const columns = 11;
  const draw = (seat) => drawSheet(seat, columns, examples);
  const { sheet, types, rows } = draw(1);
  const atlas = canvas(sheet.width, sheet.height * MAX_PLAYERS);
  const dest = atlas.getContext('2d');
  dest.drawImage(sheet, 0, 0);
  const original = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data;
  for (let seat = 2; seat <= MAX_PLAYERS; seat++) {
    dest.drawImage(markings(draw(seat).sheet, original), 0, (seat - 1) * sheet.height);
  }
  return { url: encode(atlas, 0.895), types, rows, columns };
}
