export function hash01(x: number, z: number, salt = 0): number {
  let hash = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)
    + Math.imul(salt | 0, -2048144789)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}
