import { expect, it } from 'vitest';
import { type BatchedMesh, Matrix4, Scene, Vector3 } from 'three';
import { projectVoxelPointToIso, voxelPartMaxY } from '../../src/rendering/voxel/aoeVoxelGeometry';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { unitFit, mobileCrown, modelHull } from '../../src/rendering/foundry/modelShape';
import { footStride } from '../../src/rendering/foundry/stride';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { unit } from './helpers/voxelUnitAnimationFixtures';

const trader = unit({ entityType: 'trade-cart', selected: true });
const scale = () => unitFit('cart', unitVisualProfile('trade-cart')!).sx;

it.each([
  ['trade-cart', 'cart'],
  ['war-wagon', 'warWagon'],
  ['elite-war-wagon', 'warWagon'],
] as const)('hitches a dray and %s to one selection in every direction', (entityType, key) => {
  const team = unit({ entityType, selected: true });
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.createSnapshot([team], 0);
  const frame = adapter.modelFrame()!;
  const item = frame.entities[0];
  const scene = new Scene(),
    models = new WorldModels(scene);
  const [front, rear] = artwork[key].axles!;
  try {
    for (let step = 0; step < 12; step++) {
      const phase = (step * Math.PI) / 6;
      const animationState = {
        ...item.animationState!,
        directionX: Math.sin(phase),
        directionZ: Math.cos(phase),
        gaitPhaseRadians: phase,
        locomotionWeight: 1,
      };
      const parts = modelHull(team, item.identity, item.ground, undefined, animationState, undefined, false)!;
      const visualTop = mobileCrown(team, parts, Math.max(...parts.map(voxelPartMaxY)));
      models.update({ ...frame, entities: [{ ...item, animationState, parts, visualTop }], covered: new Set([team.id]) });
      const outlines = models.surfaces.outlines(0)!;
      // The promoted carriage also carries a separate standard.
      expect(outlines).toHaveLength(entityType === 'elite-war-wagon' ? 5 : 4);
      expect(models.surfaces.outlines(1)).toBeUndefined();
      for (const row of outlines.slice(0, 2)) {
        const x = row.reduce((a, b) => a + b.x, 0) / row.length;
        const y = row.reduce((a, b) => a + b.y, 0) / row.length;
        expect(models.surfaces.height(0, team, x, y)).not.toBeNull();
      }
      const get = (name: string) =>
        (scene.getObjectByName('Foundry ' + name) as BatchedMesh).getMatrixAt(0, new Matrix4());
      const body = get('rigid units'),
        horse = get('actors');
      expect(models.inspectMatrix(item.identity, 'model-body')).toEqual(body.elements);
      if (entityType === 'elite-war-wagon') {
        const standard = (scene.getObjectByName('Foundry rigid units') as BatchedMesh).getMatrixAt(3, new Matrix4());
        const inverse = body.clone().invert();
        // The free end of the cloth trails behind the mast. Measure the
        // actual pole, which is offset in this pennant's packed frame.
        const heel = new Vector3(0, 0, 0.2475).applyMatrix4(standard).applyMatrix4(inverse);
        expect(Math.abs(heel.x - front.x)).toBeLessThan(0.02);
        const fromCenter = heel.z - (front.z + rear.z) / 2;
        expect(fromCenter).toBeGreaterThan(0.215);
        expect(fromCenter).toBeLessThan(0.55);
        expect(heel.y).toBeGreaterThan(1.5);
        expect(heel.y).toBeLessThan(1.8);
        const finial = new Vector3(0, 1.18, 0.2475).applyMatrix4(standard);
        const anchor = { x: team.x + 0.5, y: visualTop, z: team.y + 0.5 };
        const cap = projectVoxelPointToIso(anchor).y;
        expect(cap).toBeLessThanOrEqual(projectVoxelPointToIso(finial).y + 0.01);
        expect(cap).toBeLessThanOrEqual(Math.min(...outlines.flat().map(p => p.y)) + 0.01);
      }
      const size = new Vector3().setFromMatrixScale(horse);
      expect(size.y).toBeCloseTo(size.z, 5);
      expect(footStride(team, 0)).toBeCloseTo(Math.PI * artwork.cartAxle.size[1] * size.x, 5);
      // The straps end in the bands near the forward tips of the shafts.
      for (const side of [-1, 1]) {
        const loop = new Vector3(side * 0.395, 0.882, -0.085).applyMatrix4(horse);
        const shaft = new Vector3(front.x + side * 0.396, 0.887, (front.z + rear.z) / 2 + 2.028).applyMatrix4(body);
        expect(loop.distanceTo(shaft)).toBeLessThan(0.009);
      }
    }
  } finally {
    models.dispose();
  }
});

it.each(['close', 'field'] as const)(
  'keeps the brass loops coupled and hooves planted through the %s walk',
  (level) => {
    const source = artwork.dray;
    expect(source).toBeDefined();
    expect(source.saddle).toBeUndefined();
    const { geometry: g, rig } = decodeArtwork(source, level === 'field' ? level : undefined);
    const atlas = new PoseAtlas(1);
    try {
      const p = g.getAttribute('position'),
        skin = g.getAttribute('joints');
      const active = [...new Set(g.index!.array)];
      const point = (i: number) => {
        const pos = new Vector3().fromBufferAttribute(p, i);
        atlas.deform(0, pos, skin.getX(i), skin.getY(i), skin.getZ(i));
        return pos;
      };
      const loops = [-1, 1].map((side) =>
        active.filter(
          (i) => side * p.getX(i) > 0.391 && Math.abs(p.getY(i) - 0.882) < 0.026 && Math.abs(p.getZ(i) + 0.085) < 0.027,
        ),
      );
      const feet = [-1, 1].flatMap((side) =>
        [-1, 1].map((pair) => active.filter((i) => p.getY(i) < 0.02 && p.getX(i) * side > 0 && p.getZ(i) * pair > 0)),
      );
      for (const ids of [...loops, ...feet]) expect(ids.length).toBeGreaterThan(1);
      const stride = footStride(trader, 0) / 2;
      let worst = 0;
      const drift = feet.map(() => ({ start: 0, n: 0, longest: 0 }));
      for (let i = 0; i <= 192; i++) {
        const phase = i / 96;
        atlas.write(0, rig!, phase * 0.27, phase, 1, 0, 0, false);
        for (const ids of loops) {
          for (const j of ids)
            expect(point(j).distanceTo(new Vector3().fromBufferAttribute(p, j)) * scale()).toBeLessThan(0.004);
        }
        for (let j = 0; j < 4; j++) {
          const sole = feet[j].map(point);
          const low = Math.min(...sole.map((v) => v.y));
          const run = drift[j];
          if (low > 0.004) {
            run.n = 0;
            continue;
          }
          const z = (sole.reduce((a, b) => a + b.z, 0) / sole.length) * scale() + phase * stride;
          if (!run.n) run.start = z;
          run.longest = Math.max(run.longest, ++run.n);
          worst = Math.max(worst, Math.abs(z - run.start));
        }
      }
      expect(Math.min(...drift.map((r) => r.longest))).toBeGreaterThan(32);
      expect(worst).toBeLessThan(0.022);
    } finally {
      g.dispose();
      atlas.dispose();
    }
  },
);
