import { artwork, type ArtworkId } from './artwork';
import { breakBuilding } from './breakBuilding';
import type { ConstructionStage } from './constructionStage';
import { decodeArtwork, type Artwork, type ArtworkDetail } from './decodeArtwork';
import { dressBuilding } from './dressedBuilding';
import { raiseSite } from './raiseSite';

type Building = Artwork & { fire?: number[][] };

function prepare(key: ArtworkId, detail?: ArtworkDetail): Building {
  const model: Building = decodeArtwork(artwork[key], detail, key);
  dressBuilding(key, model.geometry);
  if (typeof detail === 'object' && 'course' in detail) {
    if (detail.course < 1) raiseSite(model.geometry, key, detail.course, detail.damage);
    else if (detail.damage) model.fire = breakBuilding(model.geometry, key, detail);
  }
  return model;
}

// Use the same eight horizontal sections as the packed silhouettes.
// The original vertices can survive in the buffer after a collapse, so
// measure only the edges that are still referenced by triangles.
function measure({ geometry }: Building): number[][] {
  const indices = geometry.index!.array;
  const positions = geometry.getAttribute('position');
  const rows = Array.from({ length: 8 }, () => ({ x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }));
  let top = 0;
  for (const v of indices) top = Math.max(top, positions.getY(v));
  if (!top) return [];
  const step = top / rows.length;
  function include(index: number, x: number, z: number) {
    const row = rows[index];
    row.x0 = Math.min(row.x0, x);
    row.z0 = Math.min(row.z0, z);
    row.x1 = Math.max(row.x1, x);
    row.z1 = Math.max(row.z1, z);
  }
  const layer = (y: number) => Math.max(0, Math.min(rows.length - 1, Math.floor(y / step)));
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i],
      b = indices[i % 3 === 2 ? i - 2 : i + 1];
    const x = positions.getX(a),
      y = positions.getY(a),
      z = positions.getZ(a);
    const start = layer(y);
    include(start, x, z);
    const endY = positions.getY(b);
    const end = layer(endY);
    // Long rafters cross multiple sections. Their intersection with a
    // boundary contributes to the silhouettes on both sides.
    for (let j = Math.min(start, end) + 1; j <= Math.max(start, end); j++) {
      const t = (j * step - y) / (endY - y);
      const u = x + (positions.getX(b) - x) * t;
      const v = z + (positions.getZ(b) - z) * t;
      include(j - 1, u, v);
      include(j, u, v);
    }
  }
  const slabs: number[][] = [];
  rows.forEach(({ x0, z0, x1, z1 }, i) => {
    if (x1 >= x0)
      slabs.push([(x0 + x1) / 2, (i + 0.5) * step, (z0 + z1) / 2, x1 - x0 + 0.0001, step, z1 - z0 + 0.0001]);
  });
  return slabs;
}

// The adapter asks for the shadow before the draw batch asks for the mesh.
// Share that first bake once. Keep only the small profile between frames.
// Different batches change the geometry in place and must never share it.
interface Profile {
  slabs: number[][];
  pending?: WeakRef<Building>;
}
const profiles = new WeakMap<ConstructionStage, Map<ArtworkId, Profile>>();

export function brokenSlabs(key: ArtworkId, stage: ConstructionStage) {
  let models = profiles.get(stage);
  if (!models) profiles.set(stage, (models = new Map()));
  const previous = models.get(key);
  if (previous) return previous.slabs;
  const building = prepare(key, stage);
  const slabs = measure(building);
  models.set(key, { slabs, pending: new WeakRef(building) });
  return slabs;
}

export function prepareBuilding(key: ArtworkId, detail?: ArtworkDetail): Building {
  if (typeof detail === 'object' && 'course' in detail && detail.damage) {
    const cached = profiles.get(detail)?.get(key);
    if (cached?.pending) {
      const ready = cached.pending.deref();
      delete cached.pending;
      if (ready) return ready;
    }
  }
  return prepare(key, detail);
}
