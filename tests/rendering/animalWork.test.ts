import { Scene } from 'three';
import { describe, expect, it } from 'vitest';

import { VILLAGER_MODELS } from '../../src/game/content/villagerAppearance';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { clearance, submitted } from './helpers/workSurface';
import { unit } from './helpers/voxelUnitAnimationFixtures';

// Read a fresh frame of a fallen animal as on a load or replay seek.
// Check the low and high points of the repeated cutting stroke against
// the actual body from each side. A clean first hit is not enough.
describe.each(['sheep', 'deer', 'boar'] as const)('working a fallen %s', type => {
  it.each(VILLAGER_MODELS)('reaches the body with the %s knife', key => {
    const scene = new Scene();
    const models = new WorldModels(scene);
    const adapter = new AoeVoxelAdapter({ models: true });
    try {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const site = unit({
          id: 86, generation: 1, kind: 'resource', layer: 'resource', entityType: type, owner: null,
          x: 7, y: 9, wildlifeAlive: false,
        });
        const worker = unit({
          id: 3 + VILLAGER_MODELS.indexOf(key), x: 7 + .8 * Math.sin(angle), y: 9 + .8 * Math.cos(angle),
          activeVerb: 'butchering', workTarget: { id: 86, generation: 1 },
        });
        const shown = createDisplayedPositionSmoother().apply([worker, site], 40, 0);
        adapter.createSnapshot(shown, 4000);
        const frame = adapter.modelFrame()!;
        const target = frame.entities.find(e => e.entity.id === site.id)!;
        const actor = frame.entities.find(e => e.entity.id === worker.id)!;
        for (const phase of [0, .5]) {
          const animationState = { ...actor.animationState!, workPhase: phase };
          models.update({ ...frame, entities: [target, { ...actor, animationState }] }, false, i % 2 ? 1.2 : 2.4);
          const gap = clearance(submitted(scene, 'rigid units').vertices, submitted(scene, 'actors').corners);
          if (phase === 0) expect(gap, 'impact from side ' + i).toBeLessThan(.04);
          else expect(gap, 'lifting the knife').toBeGreaterThan(.035);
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
