import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bakePick } from './miningPick.mjs';
import { bakeGold } from './bakeGold.mjs';

// Reuse the shipping pack locations so a mineral pass need not reimport
// the entire source library. Validate all destinations before writing.
const dir = 'src/rendering/foundry/baked';
const pending = new Map(Object.entries({ ...bakeGold(), pick: bakePick() }));
const changes = [];
const seen = new Set();
for (const file of await readdir(dir)) {
  if (!/^landscape\d+\.json$/.test(file)) continue;
  const path = join(dir, file);
  const source = await readFile(path, 'utf8');
  const pack = JSON.parse(source);
  let touched = false;
  for (const key of Object.keys(pack)) {
    if (!pending.has(key)) continue;
    if (seen.has(key)) throw Error('Duplicate mining model ' + key);
    seen.add(key);
    pack[key] = pending.get(key);
    touched = true;
  }
  if (!touched) continue;
  const next = JSON.stringify(pack, null, 2) + '\n';
  if (next.length > 512 * 1024) throw Error('Oversize landscape pack ' + path);
  if (next !== source.replaceAll('\r\n', '\n')) changes.push({ path, next });
}
for (const key of pending.keys()) if (!seen.has(key)) throw Error('No destination for ' + key);
if (process.argv.includes('--check') && changes.length)
  throw Error('Rebuild the mining models with npm run art:ore');
for (const { path, next } of changes) await writeFile(path, next);
console.log(seen.size + ' mining models checked, ' + changes.length + ' landscape packs updated');
