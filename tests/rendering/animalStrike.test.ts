import { type BatchedMesh, Matrix4, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { VILLAGER_MODELS } from '../../src/game/content/villagerAppearance';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { workTool } from '../../src/rendering/foundry/modelSelection';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { unit } from './helpers/voxelUnitAnimationFixtures';

function model(scene: Scene, name: string, index: number) {
  const mesh = scene.getObjectByName('Foundry ' + name) as BatchedMesh;
  return mesh.getMatrixAt(index, new Matrix4());
}

it.each(VILLAGER_MODELS)('shows a single high-to-low knife strike before a fall, including on a paused %s', key => {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const smoother = createDisplayedPositionSmoother();
  const sample = (tick: number) => {
    const animal = unit({
      id: 86, generation: 1, kind: 'resource', layer: 'resource', entityType: 'sheep', owner: null, x: 7, y: 9,
      wildlifeAlive: tick < 20, strikeTick: tick >= 20 ? 20 : undefined,
    });
    const actor = unit({
      id: 3 + VILLAGER_MODELS.indexOf(key), x: 7, y: 8.5,
      activeVerb: tick < 20 ? 'striking' : 'butchering', strikeTick: 20, workTarget: { id: 86, generation: 1 },
    });
    const shown = smoother.apply([actor, animal], Math.floor(tick), tick % 1);
    adapter.createSnapshot(shown, tick * 100);
    const frame = adapter.modelFrame()!;
    models.update(frame, false, 2);
    const body = model(scene, 'actors', frame.entities.findIndex(item => item.entity.id === animal.id));
    const knife = model(scene, 'rigid units', 0);
    const tool = scene.getObjectByName('Foundry rigid units') as BatchedMesh;
    const { vertexStart, vertexCount } = tool.getGeometryRangeAt(tool.getGeometryIdAt(0))!;
    const points = Array.from({ length: vertexCount }, (_, i) =>
      new Vector3().fromBufferAttribute(tool.geometry.getAttribute('position'), vertexStart + i).applyMatrix4(knife));
    const gap = Math.min(...points.map(p => Math.hypot(p.x - animal.x - .5, p.z - animal.y - .5)));
    return {
      gap,
      up: new Vector3(0, 1, 0).transformDirection(body).y,
      hand: new Vector3().setFromMatrixPosition(knife),
      feet: [shown[0]!.x, shown[0]!.y],
    };
  };
  try {
    expect(workTool('striking')).toBe('sidearm');
    const start = sample(12);
    const raised = sample(17.5);
    expect(sample(17.5)).toEqual(raised);
    const impact = sample(20);
    const falling = sample(21.5);
    const rest = sample(23);
    expect(impact.gap, 'blade missed the body').toBeLessThan(.12);
    expect(rest.gap).toBeLessThan(.12);
    expect(raised.hand.y).toBeGreaterThan(start.hand.y + .08);
    expect(raised.hand.y).toBeGreaterThan(impact.hand.y + .18);
    expect(impact.up).toBeCloseTo(1);
    expect(falling.up).toBeLessThan(.9);
    expect(falling.up).toBeGreaterThan(.25);
    expect(rest.up).toBeCloseTo(0, 1);
    expect(rest.feet).toEqual(start.feet);
  } finally { models.dispose(); }
});

it('finishes walking and raises the knife before the first hit in a real approach', () => {
  const game = createSimulationBridge('shared-gathering-sheep-fixture', { renderProjection: 'on-read' });
  const actor = game.getEconomyState().units.find(u => u.unitType === 'villager' && u.owner === 1)!;
  const animal = game.getEconomyState().resources.find(r => r.resourceType === 'sheep')!;
  game.selectUnitsByIds([actor.id]);
  expect(game.issueContextCommandAtEntity(animal.id)).toBe(true);
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const smoother = createDisplayedPositionSmoother();
  let raised = 0;
  let hit = false;
  try {
    for (let tick = 1; tick <= 100; tick++) {
      game.step(100);
      if (tick < 45) continue;
      const pair = game.getRenderState().entities.filter(e => e.id === actor.id || e.id === animal.id);
      for (let i = 0; i < 6; i++) {
        const shown = smoother.apply(pair, tick, i / 6);
        adapter.createSnapshot(shown, (tick + i / 6) * 100);
        const villager = shown.find(e => e.id === actor.id)!;
        if (villager.strikeTick === undefined) continue;
        const frame = adapter.modelFrame()!;
        models.update(frame, false, 2.4);
        const knife = model(scene, 'rigid units', 0);
        const hand = new Vector3().setFromMatrixPosition(knife);
        const sheep = shown.find(e => e.id === animal.id)!;
        const radius = Math.hypot(sheep.x - villager.x, sheep.y - villager.y);
        if (sheep.wildlifeAlive) {
          if (radius < .53) raised = Math.max(hand.y, raised);
        } else if (!hit) {
          expect(raised).toBeGreaterThan(hand.y + .13);
          expect(radius).toBeLessThan(.45);
          const pose = frame.entities.find(e => e.entity.id === actor.id)!.animationState!;
          expect(pose.locomotionWeight).toBeLessThan(.02);
          expect(pose.workWeight).toBe(1);
          hit = true;
        }
      }
    }
    expect(hit).toBe(true);
  } finally { models.dispose(); }
});
