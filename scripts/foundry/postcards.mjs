// Render the map illustrations and UI tiles from game art, outside the match.
// The lobby starts no simulation and never opens a WebGL context.
import { build } from 'vite';
import { chromium } from '@playwright/test';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import process from 'node:process';
import { previewOutput, validateTargets } from './previewOutput.mjs';
import { mkdir } from 'node:fs/promises';
import { captureRasteriserLaunch } from '../captureRasteriser.mjs';

const backend = ['darwin', 'win32'].includes(process.platform) ? 'gpu' : 'swiftshader';
const browser = await chromium.launch({ headless: true, args: captureRasteriserLaunch(backend, process.platform).args });
const args = process.argv.slice(2);
const check = args.includes('--check');
const out = previewOutput(check);
const picks = args.filter((name) => name !== '--check');
const wanted = (name) => !picks.length || picks.includes(name);
const checkOrder = args.length === 1 && args[0] === '--check-order';

async function stage(entry) {
  const built = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      write: false,
      minify: false,
      target: 'esnext',
      lib: { entry: 'scripts/foundry/' + entry + '.mjs', formats: ['iife'], name: 'studio' },
    },
  });
  const [module] = (Array.isArray(built) ? built[0] : built).output;
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) console.warn(m.text().slice(0, 500));
    });
    await page.addScriptTag({ content: module.code });
    return page;
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function save(name, data) {
  const packed = Buffer.from(data.split(',')[1], 'base64');
  if (!data.startsWith('data:image/webp;') || packed.length >= 512 * 1024) throw Error('Check illustration ' + name);
  await out.file('public/scenes/' + name + '.webp', packed);
  console.log(name, (packed.length / 1024).toFixed(1), 'KiB');
}

// npm run art:previews -- --check-order compares the same browser and GPU
// in two fresh contexts. It never writes images or depends on cross-GPU
// agreement. A shared lazy palette once changed pictures with draw order.
async function checkSceneOrder() {
  const forward = await stage('illustrate');
  const keys = await forward.evaluate(() => globalThis.studio.keys);
  if (keys.length < 2) throw new Error('Need at least two scenes to check the renderer');
  const draw = (page, key) => page.evaluate(name => globalThis.studio.render(name), key);
  const saved = new Map();
  for (const key of keys) saved.set(key, await draw(forward, key));
  await forward.context().close();
  const reverse = await stage('illustrate');
  for (const key of keys.reverse()) {
    if (saved.get(key) !== await draw(reverse, key)) throw new Error('Map changed with drawing order: ' + key);
  }
  await reverse.context().close();
  console.log(keys.length, 'scenes match in both export orders');
}

async function exportArt() {
  if (!check) await mkdir('public/scenes', { recursive: true });
  if (!picks.length || picks.some(name => !['portraits', 'facades'].includes(name))) {
    const page = await stage('illustrate');
    const keys = await page.evaluate(() => globalThis.studio.keys);
    validateTargets(picks, keys);
    for (const key of keys.filter(wanted)) {
      await save(key, await page.evaluate((name) => globalThis.studio.render(name), key));
    }
    await page.context().close();
  }
  for (const name of ['portraits', 'facades'].filter(wanted)) {
    const page = await stage('portraits');
    const { url, teams, types, rows, columns } = await page.evaluate(key => globalThis.studio[key](), name);
    await page.context().close();
    await save(name, url);
    for (const [seat, layer] of Object.entries(teams ?? {})) await save('team-' + seat, layer);
    const prefix = name === 'portraits' ? 'portrait' : 'facade';
    const lines = [
      '// Generated with the sprite sheet by npm run art:previews.',
      'export const ' + prefix + 'Columns = ' + columns + ';',
      'export const ' + prefix + 'Rows = ' + rows + ';',
      'export const ' + prefix + 'Types = [',
      ...types.map((t) => "  '" + t + "',"),
      '] as const;',
      '',
    ];
    await out.file('src/ui/hud/icons/' + prefix + 'Types.ts', lines.join('\n'));
  }
}

try {
  if (checkOrder) await checkSceneOrder();
  else {
    await exportArt();
    out.verify();
    if (check) console.log('All selected previews match on this renderer.');
  }
} finally {
  try {
    await Promise.allSettled(browser.contexts().map(context => context.close()));
  } finally {
    await browser.close();
  }
}
