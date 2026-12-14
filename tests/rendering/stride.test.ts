import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { unitFit } from '../../src/rendering/foundry/modelShape';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { resolveUnitAnimationState } from '../../src/rendering/voxel/aoeVoxelUnitAnimation';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import { forwardRadians, unit } from './helpers/voxelUnitAnimationFixtures';

const walkers = [
  'villager',
  'villager',
  'villager',
  'militia',
  'man-at-arms',
  'long-swordsman',
  'two-handed-swordsman',
  'champion',
  'archer',
  'longbowman',
  'crossbowman',
  'arbalest',
  'chu-ko-nu',
  'spearman',
  'skirmisher',
  'samurai',
  'elite-teutonic-knight',
  'monk',
  'hand-cannoneer',
  'jaguar-warrior',
  'janissary',
  'huskarl',
  'berserk',
  'woad-raider',
] as const;
describe('Distance walked by a planted foot', () => {
  it.each(walkers.map((type, i) => [type, i + 3] as const))('limits forward slip on %s #%s', (entityType, id) => {
    const view = unit({ entityType, id });
    const key = modelFor(view)!;
    const { sz } = unitFit(key, unitVisualProfile(entityType)!);
    const { geometry, rig } = decodeArtwork(artwork[key]);
    const atlas = new PoseAtlas();
    const { position, joints } = geometry.attributes;
    const foot = [...new Set(geometry.index!.array)].filter(
      (i) =>
        position.getY(i) < 0.026 &&
        position.getX(i) > 0.01 &&
        position.getX(i) < 0.245 &&
        Math.abs(position.getZ(i)) < 0.274,
    );
    const start = resolveUnitAnimationState(view, 'test', undefined, 0);
    const end = resolveUnitAnimationState({ ...view, y: 0.1 }, 'test', start.history, 120);
    const phase = forwardRadians(start.state.gaitPhaseRadians, end.state.gaitPhaseRadians);
    const cycleDistance = (0.1 * (2 * Math.PI)) / phase;
    const p = new Vector3();
    // In the veteran's clip the left heel lands a quarter cycle later.
    const heel = key === 'veteran' ? 13 / 48 : 0;
    const path = Array.from({ length: 25 }, (_, i) => {
      const t = i / 48;
      atlas.write(0, rig!, 0, t + heel, 1, 0, 0, false);
      let z = 0;
      for (const v of foot) {
        p.fromBufferAttribute(position, v);
        atlas.deform(0, p, joints.getX(v), joints.getY(v), joints.getZ(v));
        z += p.z;
      }
      return t * cycleDistance + (sz * z) / foot.length;
    });
    expect(Math.abs(path[24] - path[0])).toBeLessThan(0.035);
    expect(Math.max(...path) - Math.min(...path)).toBeLessThan(0.055);
    atlas.dispose();
    geometry.dispose();
  });
});

describe('Distance travelled over a planted foot or hoof', () => {
  it.each([
    'scout',
    'cavalry-archer',
    'cavalier',
    'paladin',
    'elite-mangudai',
    'heavy-camel',
    'camel',
    'elite-mameluke',
    'war-elephant',
    'elite-war-elephant',
  ] as const)('keeps all four supports grounded for %s', (entityType) => {
    const view = unit({ entityType, id: 8 });
    const { mount, saddle } = unitFit(modelFor(view)!, unitVisualProfile(entityType)!);
    const start = resolveUnitAnimationState(view, 'ride', undefined, 0);
    const end = resolveUnitAnimationState({ ...view, y: 0.1 }, 'ride', start.history, 120);
    const advance = (0.1 * 2 * Math.PI) / forwardRadians(start.state.gaitPhaseRadians, end.state.gaitPhaseRadians);
    const atlas = new PoseAtlas(),
      p = new Vector3();
    for (const detail of [undefined, 'field'] as const) {
      const { geometry, rig } = decodeArtwork(artwork[mount!], detail);
      const { position, joints } = geometry.attributes;
      const feet = Array.from({ length: 4 }, (): number[] => []);
      for (const i of new Set(geometry.index!.array)) {
        if (position.getY(i) > 0.016) continue;
        const hoof = (position.getX(i) < 0 ? 2 : 0) + (position.getZ(i) < -0.28 ? 1 : 0);
        feet[hoof].push(i);
      }
      for (const vertices of feet) {
        expect(vertices.length).toBeGreaterThan(1);
        let run: number[] = [],
          planted: number[] = [];
        // Include the support interval which spans the loop boundary.
        for (let i = 0; i <= 192; i++) {
          const phase = i / 96;
          atlas.write(0, rig!, 0, phase % 1, 1, 0, 0, false);
          let height = Infinity,
            travel = 0;
          for (const j of vertices) {
            p.fromBufferAttribute(position, j);
            atlas.deform(0, p, joints.getX(j), joints.getY(j), joints.getZ(j));
            height = Math.min(height, p.y);
            travel += p.z;
          }
          if (height < 0.004) {
            run.push(phase * advance + (saddle * travel) / vertices.length);
            if (run.length > planted.length) planted = run;
          } else run = [];
        }
        expect(planted.length).toBeGreaterThan(15);
        expect(Math.max(...planted) - Math.min(...planted)).toBeLessThan(0.035);
      }
      geometry.dispose();
    }
    atlas.dispose();
  });
});
