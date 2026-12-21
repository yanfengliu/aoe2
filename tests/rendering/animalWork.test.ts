import { Scene } from 'three';
import { describe, expect, it } from 'vitest';

import { VILLAGER_MODELS } from '../../src/game/content/villagerAppearance';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { clearance, submitted } from './helpers/workSurface';
import { unit } from './helpers/voxelUnitAnimationFixtures';

// Eight separate approaches can choose the same spot. Fill every place
// with the same model to test each wrist at every angle on a fresh draw.
describe.each(['sheep', 'deer', 'boar'] as const)('working a fallen %s', type => {
  it.each(VILLAGER_MODELS)('reaches the body with the %s knife', key => {
    const scene = new Scene();
    const models = new WorldModels(scene);
    try {
      const workTarget = { id: 86, generation: 1 };
      const site = unit({
        ...workTarget, kind: 'resource', layer: 'resource', entityType: type, owner: null,
        x: 7, y: 9, wildlifeAlive: false,
      });
      const workers = Array.from({ length: 8 }, (_, i) => {
        const angle = i * Math.PI / 4;
        return unit({
          id: (i + 1) * VILLAGER_MODELS.length + VILLAGER_MODELS.indexOf(key),
          x: 7 + .8 * Math.sin(angle), y: 9 + .8 * Math.cos(angle),
          activeVerb: 'butchering', workTarget,
        });
      });
      for (const group of [...workers.map(worker => [worker]), workers]) {
        const adapter = new AoeVoxelAdapter({ models: true });
        const shown = createDisplayedPositionSmoother().apply([...group, site], 40, 0);
        adapter.createSnapshot(shown, 4000);
        const frame = adapter.modelFrame()!;
        const target = frame.entities.find(e => e.entity.id === site.id)!;
        const actors = frame.entities.filter(e => e.entity.kind === 'unit');
        expect(actors).toHaveLength(group.length);
        for (const [i, actor] of actors.entries()) {
          expect(modelFor(actor.entity)).toBe(key);
          for (const { entity } of actors.slice(0, i)) {
            expect(Math.hypot(actor.entity.x - entity.x, actor.entity.y - entity.y)).toBeGreaterThan(.24);
          }
        }
        for (const zoom of [1.2, 2.4]) for (const workPhase of [0, .5]) {
          const crew = actors.map(actor => ({ ...actor, animationState: { ...actor.animationState!, workPhase } }));
          models.update({ ...frame, entities: [target, ...crew] }, false, zoom);
          const body = submitted(scene, 'actors').corners;
          for (const [i, person] of crew.entries()) {
            const label = `worker ${person.entity.id} of ${group.length} at zoom ${zoom}`;
            const gap = clearance(submitted(scene, 'rigid units', i).vertices, body);
            if (workPhase === 0) expect.soft(gap, 'impact for ' + label).toBeLessThan(.04);
            else expect.soft(gap, 'lifting for ' + label).toBeGreaterThan(.035);
          }
        }
      }
    } finally { models.dispose(); }
  });
});

it('plants a full crew around the sheep and keeps every knife in reach', () => {
  const game = createSimulationBridge('shared-gathering-sheep-fixture', { renderProjection: 'on-read' });
  const { units, resources } = game.getEconomyState();
  const ids = units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id);
  const sheep = resources.find(r => r.resourceType === 'sheep')!;
  game.selectUnitsByIds(ids);
  expect(game.issueContextCommandAtEntity(sheep.id)).toBe(true);
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  const smoother = createDisplayedPositionSmoother();
  const feet = new Map<number, number[]>();
  try {
    for (let tick = 1; tick <= 100; tick++) {
      game.step(100);
      const crew = game.getRenderState().entities.filter(e => ids.includes(e.id) || e.id === sheep.id);
      const shown = smoother.apply(crew, tick, 0);
      adapter.createSnapshot(shown, tick * 100);
      if (tick < 82) continue;
      const frame = adapter.modelFrame()!;
      const target = frame.entities.find(e => e.entity.id === sheep.id)!;
      for (const actor of frame.entities.filter(e => ids.includes(e.entity.id))) {
        const { x, y, id, activeVerb } = actor.entity;
        expect(activeVerb).toBe('butchering');
        if (feet.has(id)) {
          expect([x, y]).toEqual(feet.get(id));
          continue;
        }
        for (const [px, py] of feet.values()) expect(Math.hypot(x - px!, y - py!)).toBeGreaterThan(.24);
        // The isometric camera looks along the diagonal. Leave a window
        // for the player to see and click the body behind the front row.
        const dx = x - target.entity.x, dy = y - target.entity.y;
        if (dx + dy > 0) expect(Math.abs(dx - dy)).toBeGreaterThan(.30);
        feet.set(id, [x, y]);
        const animationState = { ...actor.animationState!, workPhase: 0 };
        models.update({ ...frame, entities: [target, { ...actor, animationState }] }, false, 2.4);
        const gap = clearance(submitted(scene, 'rigid units').vertices, submitted(scene, 'actors').corners);
        expect(gap, 'worker ' + id).toBeLessThan(.04);
      }
    }
    expect(feet.size).toBe(8);
  } finally { models.dispose(); }
});

it('keeps the same side of the sheep at impact in live play and a fresh draw', () => {
  const game = createSimulationBridge('shared-gathering-sheep-fixture', { renderProjection: 'on-read' });
  const { units, resources } = game.getEconomyState();
  const worker = units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  const sheep = resources.find(r => r.resourceType === 'sheep')!;
  game.selectUnitsByIds([worker.id]);
  expect(game.issueContextCommandAtEntity(sheep.id)).toBe(true);
  const smoother = createDisplayedPositionSmoother();
  let witnessed = false;
  let planted: number[] | undefined;
  for (let tick = 1; tick <= 100; tick++) {
    game.step(100);
    const pair = game.getRenderState().entities.filter(e => e.id === worker.id || e.id === sheep.id);
    const shown = smoother.apply(pair, tick, 0).find(e => e.id === worker.id)!;
    if (shown.activeVerb === 'striking' && shown.strikeTick === tick + 1) planted = [shown.x, shown.y];
    if (shown.activeVerb !== 'butchering') continue;
    const fresh = createDisplayedPositionSmoother().apply(pair, tick, 0).find(e => e.id === worker.id)!;
    expect([shown.x, shown.y]).toEqual(planted);
    expect([fresh.x, fresh.y]).toEqual(planted);
    witnessed = true;
  }
  expect(witnessed).toBe(true);
});

it('walks the last steps to join a crew before starting a cutting stroke', () => {
  const game = createSimulationBridge('shared-gathering-sheep-fixture', { renderProjection: 'on-read' });
  const { units, resources } = game.getEconomyState();
  const ids = units.filter(u => u.owner === 1 && u.unitType === 'villager').map(u => u.id).reverse().slice(0, 3);
  const sheep = resources.find(r => r.resourceType === 'sheep')!;
  const smoother = createDisplayedPositionSmoother();
  const adapter = new AoeVoxelAdapter({ models: true });
  let previous: { x: number; y: number; gait: number } | undefined;
  let killed: number | undefined, planted: number | undefined;
  let stride = 0, slide = 0;
  for (let tick = 1; tick <= 102; tick++) {
    // The third worker comes in after the sheep has fallen. The two
    // already cutting have the nearer spots on this side.
    const next = ids[(tick - 1) / 22];
    if (next !== undefined) {
      game.selectEntityById(next);
      expect(game.issueContextCommandAtEntity(sheep.id)).toBe(true);
    }
    game.step(100);
    const crew = game.getRenderState().entities.filter(e => ids.includes(e.id) || e.id === sheep.id);
    for (let frame = 0; frame < 6; frame++) {
      const t = tick + frame / 6;
      const shown = smoother.apply(crew, tick, frame / 6);
      adapter.createSnapshot(shown, t * 100);
      const { entities } = adapter.modelFrame()!;
      if (entities.find(e => e.entity.id === sheep.id)!.entity.wildlifeAlive === false) killed ??= tick;
      const late = entities.find(e => e.entity.id === ids[2])!;
      if (late.entity.activeVerb !== 'butchering') continue;
      const { x, y } = late.entity;
      const pose = late.animationState!;
      if (previous) {
        const step = Math.hypot(x - previous.x, y - previous.y);
        if (step > .00001) {
          if (pose.workWeight || pose.mode !== 'moving' || pose.gaitPhaseRadians === previous.gait) slide += step;
          else stride += step;
        }
      }
      if (pose.workWeight && pose.locomotionWeight < .01) {
        planted ??= t;
        expect([x, y]).toEqual([previous!.x, previous!.y]);
      }
      if (tick === 90 && frame === 0) {
        adapter.createSnapshot(shown, t * 100);
        expect(adapter.modelFrame()!.entities.find(e => e.entity.id === ids[2])!.animationState).toEqual(pose);
      }
      previous = { x, y, gait: pose.gaitPhaseRadians };
    }
  }
  expect(killed).toBe(47);
  expect(slide).toBeLessThan(.001);
  expect(stride).toBeGreaterThan(1);
  expect(planted).toBeLessThan(100);
});
