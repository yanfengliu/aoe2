import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import { expect, it } from 'vitest';
import { Matrix4, Ray, Vector3 } from 'three';
import type { UnitType } from '../../src/game/simulation/types';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { mountModel, unitModel } from '../../src/rendering/foundry/modelSelection';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { fitSaddle } from '../../src/rendering/foundry/saddle';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

for (const id of ['horse', 'barded', 'camel', 'elephant'] as const) {
  it(id + ' keeps the headgear, leather, cloth and both stirrups in the moving mesh at both distances', () => {
    const source = artwork[id];
    expect(source.field).toBeDefined();
    const seat = source.saddle!;
    expect(seat).toBeDefined();
    let near: number[] = [];
    const count = (field: boolean) => {
      const { geometry, rig } = decodeArtwork(source, field ? 'field' : undefined, id);
      const finishes = geometry.getAttribute('finish').array;
      if (field) expect(Array.from(finishes)).toEqual(near.slice(0, finishes.length));
      else near = Array.from(finishes);
      const skin = geometry.getAttribute('joints');
      const faces = geometry.index!.array;
      const groups = new Set(Array.from(faces, (i) => finishes[i]));
      for (const finish of [
        id === 'elephant' ? Finish.skin : Finish.fur,
        Finish.leather,
        Finish.cloth,
        Finish.metal,
        Finish.gold,
      ])
        expect(groups.has(finish), id + ' finish ' + finish).toBe(true);
      expect(rig!.joints).toBeLessThanOrEqual(32);
      for (const joint of [seat.left[0], seat.right[0], seat.reins[0]]) {
        expect(joint).toBeLessThan(rig!.joints);
        expect(Array.from(faces).filter((i) => skin.getX(i) === joint).length).toBeGreaterThan(8);
      }
      geometry.dispose();
      return faces.length / 3;
    };
    const full = count(false);
    expect(full).toBeLessThan(12000);
    expect(count(true)).toBeLessThan(full * 0.53);
  });
}

// Sight along the front of each blanket where the cinch rises from
// the belly. Check the exposed leather below the hem too.
for (const id of ['horse', 'barded'] as const) {
  it(id + ' shows the cinch only below the hem of the saddle blanket', () => {
    const source = artwork[id];
    const [, y, z] = source.saddle!.center;
    const { geometry } = decodeArtwork(source, undefined, id);
    try {
      const pos = geometry.getAttribute('position'),
        finish = geometry.getAttribute('finish');
      const faces = geometry.index!.array;
      const a = new Vector3(),
        b = new Vector3(),
        c = new Vector3(),
        hit = new Vector3();
      const ray = new Ray();
      for (const side of [-1, 1]) {
        ray.direction.set(-side, 0, 0);
        for (const rise of [0.34, 0.37, 0.4, 0.43, 0.455, 0.53, 0.55, 0.58, 0.61, 0.643]) {
          ray.origin.set(side, y - rise, z + 0.135);
          let layer = -1,
            nearest = Infinity;
          for (let i = 0; i < faces.length; i += 3) {
            a.fromBufferAttribute(pos, faces[i]);
            b.fromBufferAttribute(pos, faces[i + 1]);
            c.fromBufferAttribute(pos, faces[i + 2]);
            if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
            const depth = hit.distanceTo(ray.origin);
            if (depth >= nearest) continue;
            nearest = depth;
            layer = finish.getX(faces[i]);
          }
          expect(layer, side + ' at ' + rise).toBe(rise < 0.5 ? Finish.cloth : Finish.leather);
        }
      }
    } finally {
      geometry.dispose();
    }
  });
}

// War wagons carry their own team. Every separately mounted rider should
// pass the same contact check, including regional and promoted variants.
const riders = (Object.keys(ALL_UNIT_TYPES) as UnitType[]).filter((type) => {
  const p = unitVisualProfile(type);
  return !!p && p.mount !== 'none' && p.signature !== 'wagon-plating';
});
it('checks standing and promoted riders as well as the mounted missionary', () => {
  expect(riders).toEqual(
    expect.arrayContaining([
      'missionary',
      'cavalry-archer',
      'elite-mangudai',
      'elite-war-elephant',
      'mameluke',
      'paladin',
    ]),
  );
});
for (const type of riders) {
  it('fits the seat, both treads and rein ends through each ' + type + ' gait and lean', () => {
    const profile = unitVisualProfile(type)!;
    const key = unitModel(type, profile);
    const body = artwork[key],
      mount = artwork[mountModel(profile)!];
    const fit = unitFit(key, profile);
    const seat = mount.saddle!,
      rider = body.rider!;
    const { rig, geometry } = decodeArtwork(mount);
    const atlas = new PoseAtlas(1);
    const base = new Vector3(),
      at = new Vector3(),
      frame = new Matrix4();
    let worst = 0,
      low = Infinity,
      high = -Infinity;
    for (let i = 0; i < 48; i++) {
      const cycle = i / 48;
      for (const weight of [0, 0.29, 1]) {
        for (const lean of [0, 1]) {
          atlas.write(0, rig!, cycle, cycle, weight, 0, 0, false);
          atlas.joint(0, seat.joint, frame);
          const m = fitSaddle(atlas, 0, seat, rider, fit, lean);
          base.fromArray(seat.center).applyMatrix4(frame);
          low = Math.min(low, base.y);
          high = Math.max(high, base.y);
          worst = Math.max(worst, base.distanceTo(at.fromArray(rider.center).applyMatrix4(m)));
          for (const part of ['left', 'right', 'reins'] as const) {
            const q = seat[part];
            base.fromArray(q, 1);
            atlas.deform(0, base, q[0], q[0], 0);
            worst = Math.max(worst, base.distanceTo(at.fromArray(rider[part]).applyMatrix4(m)));
          }
        }
      }
    }
    geometry.dispose();
    atlas.dispose();
    // The camel walks with a smaller vertical excursion (about 51 mm)
    // than the two running horse clips. Keep both limits on its gait.
    if (profile.mount === 'camel') {
      expect(high - low).toBeGreaterThan(0.045);
      expect(high - low).toBeLessThan(0.06);
    } else expect(high - low).toBeGreaterThan(0.055);
    expect(worst).toBeLessThan(0.0001);
  });
}
