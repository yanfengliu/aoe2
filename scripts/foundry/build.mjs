// Optional offline art compiler. The checked-in packs need neither the SDK
// nor a network connection when playing, building or running the tests.
import console from 'node:console';
import process from 'node:process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { studio, originals, selected } from './studio.mjs';
import { applyFinishes } from './finishes.mjs';
import { packGeometry } from './packing.mjs';
import { paint } from './colors.mjs';
import { regions } from './regions.mjs';
import { workSites } from './workSites.mjs';
import { village } from './village.mjs';
import { millFrame } from './windmill.mjs';
import { basketDetail, fieldTriangles } from './actorDetail.mjs';
import { actors } from './actors.mjs';
import { insignia } from './insignia.mjs';
import { props } from './props.mjs';
import { dapple } from './dapple.mjs';
import { silhouette } from './silhouette.mjs';
import { closeModels } from './pieces.mjs';
import { Box3, Vector3 } from 'three';
import { wheelSets } from './axles.mjs';
import { landscape } from './landscape.mjs';
import { bakePick } from './miningPick.mjs';
import { bakeGold } from './bakeGold.mjs';
import { meadow } from './meadow.mjs';
import { haulLoads } from './haulLoads.mjs';
import { woodlots } from './woodlots.mjs';
import { cattails } from './cattails.mjs';
import { rams } from './rams.mjs';

const dir = 'src/rendering/foundry/baked';
await mkdir(dir, { recursive: true });
await mkdir('public', { recursive: true });
const groups = [];
function bake(objects, buildings = false, shadows = true) {
  const result = {};
  for (const [id, root] of Object.entries(objects)) {
    root.updateMatrixWorld(true);
    const { opaque } = studio.bakeObjectToUnifiedGeometry(root, { rootRelative: false, collapseAllToOpaque: true });
    if (buildings) applyFinishes(root, opaque);
    const detailed = closeModels.get(root);
    let frame;
    const axles = wheelSets.get(root);
    if (axles) {
      opaque.computeBoundingBox();
      frame = opaque.boundingBox;
      const box = new Box3(),
        point = new Vector3();
      // A side flag or long handle can move the center on either axis.
      const center = frame.getCenter(new Vector3());
      const centers = axles.map((a) => {
        box.setFromObject(a, true).getCenter(point).sub(center);
        return { x: +point.x.toFixed(6), z: +point.z.toFixed(6) };
      });
      root.remove(...axles);
      const { opaque: body } = studio.bakeObjectToUnifiedGeometry(root, {
        rootRelative: false,
        collapseAllToOpaque: true,
      });
      result[id] = packGeometry(body, paint(id), undefined, frame);
      result[id].axles = centers;
      body.dispose();
      root.add(...axles);
    } else if (detailed) {
      const { model, pivot } = detailed;
      model.updateMatrixWorld(true);
      const { opaque: close } = studio.bakeObjectToUnifiedGeometry(model, {
        rootRelative: false,
        collapseAllToOpaque: true,
      });
      opaque.computeBoundingBox();
      close.computeBoundingBox();
      frame = opaque.boundingBox.clone().union(close.boundingBox);
      // Rotate around the leader where present. A long outer twig
      // shouldn't pull the trunk off the center of the tile.
      if (pivot)
        for (const axis of ['x', 'z']) {
          const radius = Math.max(pivot[axis] - frame.min[axis], frame.max[axis] - pivot[axis]);
          frame.min[axis] = pivot[axis] - radius;
          frame.max[axis] = pivot[axis] + radius;
        }
      result[id] = packGeometry(opaque, paint(id), undefined, frame);
      const { points, faces } = packGeometry(close, paint(id), undefined, frame);
      result[id].close = { points, faces };
      if (model.userData.furrows) result[id].close.furrows = model.userData.furrows;
      if (model.userData.berryCutoffs) result[id].close.berryCutoffs = model.userData.berryCutoffs;
      close.dispose();
    } else if (
      [
        'roundel',
        'sidearm',
        'jade',
        'courtSteel',
        'lacquer',
        'quiver',
        'beltCase',
        'hideCap',
        'headband',
        'desertWrap',
        'northernCap',
        'courtCap',
        'wolfHood',
        'jaguarHood',
        'fruitBasket',
        'fish',
        'plume',
        'armet',
        'wings',
        'featherFan',
      ].includes(id)
    ) {
      const field = id === 'fruitBasket' ? basketDetail(opaque) : fieldTriangles(opaque);
      result[id] = packGeometry(opaque, paint(id), undefined, undefined, field);
    } else if (id === 'mill' || id === 'sails') {
      frame = millFrame(id, opaque, objects.sails);
      result[id] = packGeometry(opaque, paint(id), undefined, frame);
    } else result[id] = packGeometry(opaque, paint(id));
    if (root.userData.canopy) result[id].canopy = root.userData.canopy;
    if (root.userData.furrows) result[id].furrows = root.userData.furrows;
    if (root.userData.berryCutoffs) result[id].berryCutoffs = root.userData.berryCutoffs;
    if (shadows && id !== 'sails') result[id].hull = silhouette(opaque, buildings, false, frame);
    if (detailed && result[id].hull) result[id].shade = dapple(id, opaque, frame);
    opaque.dispose();
  }
  return result;
}
function split(name, models) {
  let part = {},
    size = 0,
    i = 1;
  for (const [key, value] of Object.entries(models)) {
    const added = JSON.stringify(value).length + key.length + 6;
    if (size + added > 425 * 1024) {
      groups.push([name + i++, part]);
      size = 0;
      part = {};
    }
    part[key] = value;
    size += added;
  }
  groups.push([name + i, part]);
}
split('village', { ...bake(await village(), true), ...bake(workSites()) });
split('regions', bake(regions(), true));
const { resources, models } = await landscape();
const { flame, smoke, mallet, hatchet, ...kit } = props();
split('landscape', {
  ...bake(resources),
  ...bakeGold(),
  ...bake(models),
  ...bake({ flame, smoke, mallet, hatchet }, false, false),
  pick: bakePick(),
  ...bake({ ...kit, ...insignia(), ...meadow() }, false, false),
});
split('actors', await actors());
split('hauling', haulLoads());
split('woodlots', woodlots());
split('shore', cattails());
split('rams', rams());

const pins = Object.fromEntries(Array.from(selected, ([id, src]) => [id, src.sha256]).sort());
const lock = 'scripts/foundry/sources.json';
if (process.argv.includes('--update-sources')) {
  await writeFile(lock, JSON.stringify(pins, null, 2) + '\n');
} else if (JSON.stringify(pins) !== JSON.stringify(JSON.parse(await readFile(lock, 'utf8')))) {
  throw Error('Art source set changed. Review the free asset list and hashes before --update-sources.');
}

const imports = [
  '// Generated by npm run art:build. Edit scripts/foundry instead.',
  "import type { PackedArtwork } from './decodeArtwork';",
];
let count = 0;
for (const [key, assets] of groups) {
  const data = JSON.stringify(assets, null, 2) + '\n';
  await writeFile(dir + '/' + key + '.json', data);
  console.log(key, Object.keys(assets).length, Math.round(data.length / 1024) + ' KiB');
  count += Object.keys(assets).length;
  imports.push('import ' + key + " from './baked/" + key + ".json';");
}
imports.push(
  '',
  'const models = { ' + groups.map(([key]) => '...' + key).join(', ') + ' };',
  'export type ArtworkId = keyof typeof models;',
  'export const artwork: Readonly<Record<ArtworkId, PackedArtwork>> = models;',
  '',
);
await writeFile('src/rendering/foundry/artwork.ts', imports.join('\n'));
const credits = [
  'World art and animation',
  '=======================',
  '',
  'Original buildings, scenes, character animation, materials and model adaptation by the game project.',
  'The three quartz and native gold outcrops are original geometry and materials by the game project.',
  'Meshes compiled with Form Foundry (3d-maker), https://github.com/yanfengliu/3d-maker',
  '3d-maker recipes used in this game',
  ...Array.from(originals)
    .sort()
    .map((id) => '  ' + id),
  '',
  'Polyfork artwork',
  '----------------',
  '',
  'Each of the following models is by Polyfork, https://polyfork.dev/',
  'Creative Commons Attribution 4.0 International (CC BY 4.0)',
  'https://creativecommons.org/licenses/by/4.0/',
  'https://polyfork.dev/licensing',
  '',
  'Changes include rescaling, combining scenes, repainting, surface shading,',
  'team colors, mesh indexing and quantization, reducing skin weights,',
  'retargeting and sampling poses and blending new actions.',
  '',
  ...Array.from(selected, ([id, src]) => src.name + ' — https://polyfork.dev/asset/' + id).sort(),
  '',
  'Motion sources include Quaternius Universal Animation Library (CC0).',
  'https://quaternius.com/packs/universalanimationlibrary.html',
  '',
  'Form Foundry',
  '------------',
  await readFile('../3d-maker/LICENSE', 'utf8'),
];
await writeFile('public/world-art.txt', credits.join('\n'));
console.log(count, 'models from', originals.size, '3d-maker recipes and', selected.size, 'free Polyfork meshes.');
