import { Buffer } from 'node:buffer';
import { readFile, writeFile } from 'node:fs/promises';

// Compare within one rasterizer. A different GPU can produce a valid
// alternative, so this check is local and never rewrites a preview.
export function previewOutput(check) {
  const stale = [];
  return {
    async file(path, bytes) {
      if (!check) return writeFile(path, bytes);
      try {
        const stored = await readFile(path);
        if (stored.equals(typeof bytes === 'string' ? Buffer.from(bytes) : bytes)) return;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      stale.push(path);
    },
    verify() {
      if (stale.length) throw Error('Missing or different previews on this renderer:\n' + stale.join('\n'));
    },
  };
}

export function validateTargets(names, maps) {
  const valid = new Set([...maps, 'portraits', 'facades']);
  for (const name of names) {
    if (!valid.has(name)) throw Error('Unknown preview target: ' + name);
  }
}
