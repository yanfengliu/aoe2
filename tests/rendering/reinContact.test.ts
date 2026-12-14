import { expect, it } from 'vitest';
import { Vector3, type BufferGeometry } from 'three';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import type { UnitType } from '../../src/game/simulation/types';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { mountModel, unitModel } from '../../src/rendering/foundry/modelSelection';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { fitSaddle } from '../../src/rendering/foundry/saddle';

// Read the terminal ring directly from the tube. The ring below it
// moves with the same joint, so only use the highest section on each side.
function tip(geometry: BufferGeometry, joint: number, side: number) {
  const p = geometry.getAttribute('position'),
    skin = geometry.getAttribute('joints');
  const points = [...new Set(geometry.index!.array)].filter((i) => skin.getX(i) === joint && side * p.getX(i) > 0);
  const top = Math.max(...points.map((i) => p.getY(i)));
  const ring = points.filter((i) => p.getY(i) > top - 0.038);
  expect(ring.length).toBeGreaterThanOrEqual(4);
  const center = new Vector3();
  for (const i of ring) center.add(new Vector3().fromBufferAttribute(p, i));
  return center.divideScalar(ring.length);
}

const riders = (Object.keys(ALL_UNIT_TYPES) as UnitType[]).filter((type) => {
  const p = unitVisualProfile(type);
  return p && p.mount !== 'none' && p.signature !== 'wagon-plating';
});
it.each(riders)('keeps both visible rein ends inside the hands throughout the %s ride', (type) => {
  const profile = unitVisualProfile(type)!;
  const key = unitModel(type, profile);
  const horse = artwork[mountModel(profile)!],
    rider = artwork[key],
    seat = horse.saddle!;
  const fit = unitFit(key, profile);
  const body = decodeArtwork(rider);
  const atlas = new PoseAtlas(2);
  const pos = new Vector3(),
    palm = new Vector3();
  try {
    for (const level of ['close', 'field'] as const) {
      const mount = decodeArtwork(horse, level === 'field' ? 'field' : undefined);
      try {
        const joint = seat.reins[0];
        const ends = [-1, 1].map((side) => tip(mount.geometry, joint, side));
        let worst = 0;
        for (let i = -3; i < 48; i++) {
          const step = i / 48;
          for (const lean of [0, 1]) {
            atlas.write(0, mount.rig!, 0, step, i % 3 === 0 ? 0 : 1, 0, 0, false);
            const carrier = fitSaddle(atlas, 0, seat, rider.rider!, fit, lean, step);
            atlas.write(1, body.rig!, 0, step, 1, 0, 0, true);
            for (let j = 0; j < 2; j++) {
              const hand = body.rig!.sockets![j ? 'left' : 'hand'];
              // The bind-pose palm lies between the thumb and curled fingers.
              palm.fromArray(hand, 13);
              palm.x += j ? 0.077 : -0.077;
              palm.y -= 0.018;
              palm.z += 0.004;
              atlas.deform(1, palm, hand[0], hand[0], 0);
              atlas.deform(0, pos.copy(ends[j]), joint, joint, 0);
              worst = Math.max(worst, pos.distanceTo(palm.applyMatrix4(carrier)) * fit.saddle);
            }
          }
        }
        expect(worst, level).toBeLessThan(0.003);
      } finally {
        mount.geometry.dispose();
      }
    }
  } finally {
    body.geometry.dispose();
    atlas.dispose();
  }
});

it.each(['horse', 'barded', 'camel', 'elephant'] as const)(
  'keeps the %s reins smoothly curved as the head moves',
  (id) => {
    const source = artwork[id],
      joint = source.saddle!.reins[0];
    const { geometry, rig } = decodeArtwork(source);
    const atlas = new PoseAtlas(1);
    try {
      const p = geometry.getAttribute('position'),
        skin = geometry.getAttribute('joints');
      for (const side of [-1, 1]) {
        const rings = new Map<number, number[]>();
        for (let i = 0; i < p.count; i++) {
          if (p.getX(i) * side <= 0 || skin.getY(i) !== joint || skin.getX(i) === joint) continue;
          const w = skin.getZ(i);
          const row = rings.get(w) ?? [];
          row.push(i);
          rings.set(w, row);
        }
        const order = Array.from(rings).sort(([a], [b]) => a - b);
        expect(order.length).toBeGreaterThan(7);
        for (let k = 0; k < 12; k++) {
          atlas.write(0, rig!, 0, k / 12, 1, 0, 0, false);
          const pts = order.map(([w, row]) => {
            const result = new Vector3(),
              v = new Vector3();
            for (const i of row) {
              v.fromBufferAttribute(p, i);
              atlas.deform(0, v, skin.getX(i), joint, w);
              result.add(v);
            }
            return result.divideScalar(row.length);
          });
          const segments = pts.slice(1).map((b, i) => b.clone().sub(pts[i]));
          for (let i = 1; i < segments.length; i++) {
            expect(segments[i].angleTo(segments[i - 1])).toBeLessThan(0.24);
          }
        }
      }
    } finally {
      geometry.dispose();
      atlas.dispose();
    }
  },
);

// Search the actual triangles submitted at each distance. A rig can
// still contain every vertex of a rein that lost a whole segment.
function checkStrap(geometry: BufferGeometry, joint: number, side: number) {
  const p = geometry.getAttribute('position');
  const skin = geometry.getAttribute('joints');
  const faces = geometry.index!.array;
  const edges = new Map<number, Set<number>>();
  const leather = (i: number) => skin.getX(i) === joint || skin.getY(i) === joint;
  for (let i = 0; i < faces.length; i += 3) {
    const row = [faces[i], faces[i + 1], faces[i + 2]];
    if (!row.some(leather) || side * p.getX(row[0]) <= 0) continue;
    for (const a of row) {
      const next = edges.get(a) ?? new Set<number>();
      for (const b of row) next.add(b);
      edges.set(a, next);
    }
  }
  const points = [...edges.keys()];
  const hand = points.find((i) => skin.getX(i) === joint);
  expect(hand, 'hand').toBeDefined();
  const connected = new Set([hand!]);
  for (const i of connected) {
    for (const j of edges.get(i)!) connected.add(j);
  }
  expect(connected.size, 'connected from the grip').toBe(edges.size);
  expect(
    points.some((i) => !leather(i)),
    'attached at the muzzle',
  ).toBe(true);
}

it.each(['horse', 'barded', 'camel', 'elephant'] as const)(
  'keeps both %s straps connected from the hand to the muzzle at either distance',
  (key) => {
    const source = artwork[key];
    for (const level of ['close', 'field'] as const) {
      const { geometry } = decodeArtwork(source, level === 'field' ? 'field' : undefined);
      try {
        for (const side of [-1, 1]) checkStrap(geometry, source.saddle!.reins[0], side);
      } finally {
        geometry.dispose();
      }
    }
  },
);
