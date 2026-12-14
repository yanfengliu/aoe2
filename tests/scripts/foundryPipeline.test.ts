import { previewOutput, validateTargets } from '../../scripts/foundry/previewOutput.mjs';
import { Color } from 'three';
import { Anatomy } from '../../scripts/foundry/anatomy.mjs';
import { paint } from '../../scripts/foundry/colors.mjs';
import { slate, team, trim } from '../../scripts/foundry/joinery.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readMesh } from '../../scripts/foundry/readMesh.mjs';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { artwork } from '../../src/rendering/foundry/artwork';
import { MAX_PLAYERS } from '../../src/game/simulation/playerColors';
import { PLAYABLE_MAPS } from '../../src/game/simulation/mapGeneration/playableMaps';
import { portraitColumns, portraitRows, portraitTypes } from '../../src/ui/hud/icons/portraitTypes';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import { buildingModels, resourceModels, modelFor } from '../../src/rendering/foundry/modelSelection';

const read = (path: string) => readFileSync(path, 'utf8');

describe('art delivery', () => {
  it('pins every attributed source and ships each baked model in just one pack', () => {
    const pins = JSON.parse(read('scripts/foundry/sources.json'));
    const credits = read('public/world-art.txt');
    const credited = [...credits.matchAll(/https:\/\/polyfork\.dev\/asset\/([^\s]+)/g)].map((m) => m[1]);
    expect(credited.length).toBeGreaterThan(0);
    expect(credited.sort()).toEqual(Object.keys(pins).sort());
    for (const id of credited) expect(pins[id]).toMatch(/^[0-9a-f]{64}$/);
    expect(credits).toContain('creativecommons.org/licenses/by/4.0/');
    const dir = 'src/rendering/foundry/baked';
    const packs = readdirSync(dir).filter((name) => name.endsWith('.json'));
    const names = packs.flatMap((name) => Object.keys(JSON.parse(read(join(dir, name)))));
    expect(names.sort()).toEqual(Object.keys(artwork).sort());
    expect(packs.sort()).toEqual(
      [...read('src/rendering/foundry/artwork.ts').matchAll(/from '\.\/baked\/([^']+)'/g)]
        .map((match) => match[1])
        .sort(),
    );
  });

  it('keeps the hot core and the cooler tongues distinct above the roof line', () => {
    const { geometry } = decodeArtwork(artwork.flame);
    const xyz = geometry.getAttribute('position');
    const rgb = geometry.getAttribute('color');
    const y = artwork.flame.size[1];
    const hot = [],
      cool = [];
    for (let i = 0; i < xyz.count; i++) {
      const height = xyz.getY(i) / y;
      if (height < 0.31 || height > 0.8 || rgb.getX(i) < 0.8) continue;
      if (rgb.getY(i) > 0.58) hot.push(height);
      if (rgb.getY(i) < 0.24) cool.push(height);
    }
    expect(Math.max(...hot) - Math.min(...hot)).toBeGreaterThan(0.12);
    expect(Math.max(...cool) - Math.min(...cool)).toBeGreaterThan(0.12);
    expect(read('public/world-art.txt')).toContain('  stone-campfire-clearing\n');
    geometry.dispose();
  });

  it('delivers a valid card for every map and the full selection and command atlas', () => {
    const villagers = [9, 10, 11].map((id) =>
      modelFor({
        id,
        entityType: 'villager',
        kind: 'unit',
        layer: 'unit',
        generation: 1,
        owner: 1,
        x: 0,
        y: 0,
        size: 1,
        footprintWidth: 1,
        footprintHeight: 1,
        currentHp: 25,
        maxHp: 25,
        tint: 0x468bef,
        visualVariant: 'complete',
        selected: false,
        isMemory: false,
      }),
    );
    expect(new Set(villagers).size).toBe(3);
    const expected = [
      ...new Set([
        ...Object.keys(ALL_UNIT_TYPES),
        ...Object.keys(buildingModels),
        ...Object.keys(resourceModels),
        ...villagers,
      ]),
    ];
    expect(portraitTypes).toEqual(expected);
    expect(portraitRows).toBe(Math.ceil(expected.length / portraitColumns));
    const scenes = 'public/scenes';
    const seats = Array.from({ length: MAX_PLAYERS + 1 }, (_, i) => i).filter((i) => i !== 1);
    const keys = [...PLAYABLE_MAPS.map((m) => m.seed), 'portraits', 'facades', ...seats.map((i) => 'team-' + i)];
    expect(
      readdirSync(scenes)
        .filter((n) => n.endsWith('.webp'))
        .sort(),
    ).toEqual(keys.map((n) => n + '.webp').sort());
    for (const key of keys) {
      const data = readFileSync(join(scenes, key + '.webp'));
      expect(data.toString('ascii', 0, 4), key).toBe('RIFF');
      expect(data.toString('ascii', 8, 12), key).toBe('WEBP');
      expect(data.readUInt32LE(4), key).toBe(data.length - 8);
      expect(data.length, key).toBeLessThanOrEqual(512 * 1024);
    }
  });

  it('refuses unpinned and mismatched bytes before any mesh can be cached or returned for parsing', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'foundry-source-'));
    try {
      const path = join(folder, 'test.glb');
      const bytes = Buffer.alloc(20);
      bytes.write('glTF');
      bytes.writeUInt32LE(2, 4);
      bytes.writeUInt32LE(bytes.length, 8);
      const pin = createHash('sha256').update(bytes).digest('hex');
      const fetch = vi.fn(() => bytes);
      await expect(readMesh(path, undefined, fetch)).rejects.toThrow('missing from');
      expect(fetch).not.toHaveBeenCalled();
      await expect(readMesh(path, '0'.repeat(64), fetch)).rejects.toThrow('not cached');
      expect(existsSync(path)).toBe(false);
      expect((await readMesh(path, pin, fetch)).data).toEqual(bytes);
      expect((await readMesh(path, pin, fetch)).sha256).toBe(pin);
      expect(fetch).toHaveBeenCalledTimes(2);
      writeFileSync(path, 'damaged copy');
      await expect(readMesh(path, pin, fetch)).rejects.toThrow('cached mesh');
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

it('keeps all three player dye keys through sculpted folds without flattening ordinary fabric', () => {
  const sculpt = new Anatomy([{ name: 'Head' }]);
  const swatches = [slate, team, trim, 0x38593d];
  for (const key of swatches) for (const light of [0.72, 1, 1.145]) sculpt.point(0, 0, 0, key, 'Head', light);
  const mesh = sculpt.geometry();
  const dye = paint('archer');
  try {
    for (const [n, key] of swatches.entries()) {
      for (const [i, light] of [0.72, 1, 1.145].entries()) {
        const rgb = new Color().fromBufferAttribute(mesh.attributes.color, n * 3 + i).getHex();
        if (key === 0x38593d) expect(rgb).toBe(new Color(key).multiplyScalar(light).getHex());
        else expect(dye(rgb, 0.5, 0.5, 0.5)).toEqual(dye(key, 0.5, 0.5, 0.5));
        expect(dye(rgb, 0.5, 0.5, 0.5)[1] > 0).toBe(key !== 0x38593d);
      }
    }
  } finally {
    mesh.dispose();
  }
});

describe('preview export on one renderer',()=>{
 it('reports every missing or outdated preview without touching disk in check mode', async()=>{
   const dir=mkdtempSync(join(tmpdir(),'preview-check-'));
   try{
     const image=join(dir,'sheet.webp'),types=join(dir,'types.ts'),overlay=join(dir,'layer.webp');
     const fresh=previewOutput(false);
     await fresh.file(image,Buffer.from([2,3,4]));
     await fresh.file(types,'atlas');
     const verify=previewOutput(true);
     await verify.file(image,Buffer.from([2,3,4]));
     await verify.file(types,'atlas');
     expect(()=>verify.verify()).not.toThrow();
     await verify.file(image,Buffer.from([2,5,4]));
     await verify.file(types,'updated');
     await verify.file(overlay,Buffer.from([9]));
     expect(()=>verify.verify()).toThrow(/sheet\.webp[\s\S]*types\.ts[\s\S]*layer\.webp/);
     expect(readFileSync(image)).toEqual(Buffer.from([2,3,4]));
     expect(readFileSync(types,'utf8')).toBe('atlas');
     expect(existsSync(overlay)).toBe(false);
   }finally{rmSync(dir,{recursive:true,force:true});}
 });
 it('refuses an unknown target even alongside a valid map',()=>{
   const valid=['nomad','arabia'];
   expect(()=>validateTargets(['nomad','portraits','facades'],valid)).not.toThrow();
   expect(()=>validateTargets(['nomad','_arabia'],valid)).toThrow(/_arabia/);
 });
});
