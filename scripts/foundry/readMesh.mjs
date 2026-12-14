// Check bytes before they reach either the GLTFLoader or the local cache.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

export async function readMesh(path, expected, download, updating = false) {
  if (!updating && !expected) throw new Error('Mesh missing from the source manifest: ' + path);
  let cached = true;
  let data;
  try {
    data = await readFile(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    cached = false;
    data = await download();
  }
  const sha256 = createHash('sha256').update(data).digest('hex');
  if (!updating && sha256 !== expected) {
    const hint = cached ? ' Remove this cached mesh to download a fresh copy.' : ' Download was not cached.';
    throw new Error('Unexpected content for ' + path + '.' + hint);
  }
  if (
    data.length < 20 ||
    data.toString('ascii', 0, 4) !== 'glTF' ||
    data.readUInt32LE(4) !== 2 ||
    data.readUInt32LE(8) !== data.length
  ) {
    throw new Error('Invalid GLB header for ' + path);
  }
  if (!cached) await writeFile(path, data, { flag: 'wx' });
  return { data, sha256 };
}
