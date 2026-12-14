// Bake in the consumer so the studio, Three's loader and authored meshes share
// one copy of three. The SDK itself never ships in the game.
import { mkdir, copyFile, readFile } from 'node:fs/promises';
import { readMesh } from './readMesh.mjs';
import { execFileSync } from 'node:child_process';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const dir = 'tmp/art-study';
await mkdir(dir, { recursive: true });
await copyFile('../3d-maker/dist/studio-sdk.js', dir + '/studio-sdk.mjs');
export const studio = await import(pathToFileURL(resolve(dir + '/studio-sdk.mjs')).href);
const inventory = JSON.parse(await readFile('../3d-maker/dataset/polyfork/free-assets.json', 'utf8'));
const loader = new GLTFLoader();
const pins = JSON.parse(await readFile('scripts/foundry/sources.json', 'utf8'));
export const selected = new Map();
export const originals = new Set();

export function recipe(id, edits = {}) {
  const spec = studio.catalog.find((entry) => entry.id === id);
  if (!spec) throw new Error('3d-maker catalog entry missing: ' + id);
  originals.add(id);
  return studio.createAsset({ ...spec.recipe, quality: 'standard', ...edits });
}

export async function freeModel(id) {
  const entry = inventory.find((e) => e.id === id);
  const url = 'https://polyfork.dev/cdn/' + id + '.glb';
  if (!entry?.free || entry.plan !== 'free' || entry.download.glb !== url) throw new Error('Unknown free mesh: ' + id);
  const path = dir + '/' + id + '.glb';
  const { data, sha256 } = await readMesh(
    path,
    pins[id],
    () =>
      execFileSync(
        'curl',
        ['-fsSL', '--retry', '2', '--max-time', '90', '-A', 'yanfengliu-aoe2/FormFoundry-art-build', url],
        { maxBuffer: 8 * 1024 * 1024 },
      ),
    process.argv.includes('--update-sources'),
  );
  selected.set(id, { name: entry.title, sha256 });
  const model = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  model.scene.animations = model.animations;
  return model.scene;
}
