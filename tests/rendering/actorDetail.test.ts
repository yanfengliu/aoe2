import { expect, it } from 'vitest';
import { Box3, Scene, Vector3, type BufferGeometry } from 'three';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork, type PackedArtwork } from '../../src/rendering/foundry/decodeArtwork';

it.each([undefined, 'field'] as const)('carries the owner dye all around the farmer’s hat (%s)', (detail) => {
  const { geometry: g } = decodeArtwork(artwork.farmer, detail);
  try {
    const { position: p, heraldry: m } = g.attributes;
    const bins = new Set<number>();
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 1.55 || !m.getX(i)) continue;
      bins.add(Math.floor((Math.atan2(p.getX(i), p.getZ(i)) * 6) / Math.PI));
    }
    // A plain straw face just above the band must not sample the player dye.
    const faces = g.index!.array;
    let bleed = 0;
    for (let i = 0; i < faces.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = faces[i + j],
          b = faces[i + ((j + 1) % 3)];
        if (p.getY(a) > 1.55 && Boolean(m.getX(a)) !== Boolean(m.getX(b)))
          bleed = Math.max(bleed, Math.abs(p.getY(a) - p.getY(b)));
      }
    }
    expect(bleed).toBeLessThan(0.009);
    expect(bins.size).toBeGreaterThanOrEqual(12);
  } finally {
    g.dispose();
  }
});

function extent(g: BufferGeometry, pose: Float32Array) {
  const { position: p, joints: j } = g.attributes;
  const box = new Box3();
  const a = new Vector3(),
    b = new Vector3();
  function transform(q: Vector3, index: number, k: number) {
    const x = p.getX(index),
      y = p.getY(index),
      z = p.getZ(index);
    const at = (i: number) =>
      pose[k * 12 + i] * x + pose[k * 12 + i + 1] * y + pose[k * 12 + i + 2] * z + pose[k * 12 + i + 3];
    return q.set(at(0), at(4), at(8));
  }
  for (let i = 0; i < p.count; i++)
    box.expandByPoint(transform(a, i, j.getX(i)).lerp(transform(b, i, j.getY(i)), j.getZ(i)));
  return box;
}
it.each([
  'villager',
  'farmer',
  'guard',
  'champion',
  'pike',
  'samurai',
  'marksman',
  'arbalest',
  'chuKoNu',
  'conquistador',
  'rider',
  'lancer',
  'camelRider',
  'horseman',
  'matron',
  'archer',
  'longbow',
  'monk',
  'friar',
  'sheep',
  'boar',
  'wolf',
  'deer',
] as const)('reduces the %s at a distance while retaining its pose, markings and extremities', (key) => {
  const model: PackedArtwork = artwork[key];
  const full = decodeArtwork(model, undefined, key);
  const field = decodeArtwork(model, 'field', key);
  const f = full.geometry,
    g = field.geometry;
  try {
    const body = model.detailStart ?? 0;
    const fi = f.index!.array,
      gi = g.index!.array;
    expect(gi.length - body).toBeLessThan(0.47 * (fi.length - body));
    expect(gi.subarray(0, body)).toEqual(fi.subarray(0, body));
    const count = new Set(gi).size;
    expect(count).toBeLessThan(f.attributes.position.count);
    expect(gi.every((i) => i < count)).toBe(true);
    for (const [key, attribute] of Object.entries(f.attributes)) {
      const part = g.getAttribute(key);
      expect(part.count).toBe(count);
      expect(part.itemSize).toBe(attribute.itemSize);
      expect(part.normalized).toBe(attribute.normalized);
    }
    expect(new Set(g.attributes.heraldry.array)).toEqual(new Set(f.attributes.heraldry.array));
    const rig = full.rig!;
    let delta = 0;
    for (const clip of [rig.idle, rig.walk, rig.ride, rig.action]) {
      if (!clip) continue;
      for (let offset = 0; offset < clip.length; offset += rig.joints * 12) {
        const pose = clip.subarray(offset);
        const a = extent(g, pose),
          b = extent(f, pose);
        delta = Math.max(delta, a.min.distanceTo(b.min), a.max.distanceTo(b.max));
      }
    }
    expect(delta).toBeLessThan(0.045);
  } finally {
    f.dispose();
    g.dispose();
  }
});
function entity(
  id: number,
  type: ProjectedEntityView['entityType'],
  layer: 'unit' | 'resource' | 'building',
): ProjectedEntityView {
  return {
    id,
    entityType: type,
    layer,
    kind: layer,
    x: id,
    y: 2,
    owner: layer === 'resource' ? null : 1,
    tint: 0x5482c6,
    generation: 0,
    footprintHeight: layer === 'building' ? 2 : 1,
    footprintWidth: layer === 'building' ? 2 : 1,
    size: 0.5,
    currentHp: 40,
    maxHp: 40,
    visualVariant: 'complete',
    isMemory: false,
    selected: false,
  };
}

it('switches a paused unit and its occlusion silhouette together without moving the head', () => {
  const adapter = new AoeVoxelAdapter({ models: true });
  const world = new WorldModels(new Scene());
  try {
    adapter.createSnapshot([{ ...entity(1, 'villager', 'unit'), selected: true }], 0);
    const frame = { ...adapter.modelFrame()!, covered: new Set([1]) };
    const draw = (zoom: number) => {
      world.update(frame, false, { center: { x: 1, y: 0, z: 2 }, width: 1024, height: 768, zoom });
      return world.stats();
    };
    const close = draw(2.4);
    const head = () => world.inspectMatrix(frame.entities[0].identity, 'model-head');
    const near = head();
    expect(near).not.toBeNull();
    const far = draw(1.2);
    expect(far.triangles).toBeLessThan(close.triangles * 0.76);
    expect(far.actors).toBe(1);
    expect(far.silhouettes).toBe(1);
    expect(far.silhouettes).toBe(close.silhouettes);
    expect(head()).toEqual(near);
    expect(draw(2.4).triangles).toBe(close.triangles);
  } finally {
    world.dispose();
  }
});
