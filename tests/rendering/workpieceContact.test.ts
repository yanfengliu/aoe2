import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { Scene } from 'three';
import { clearance, penetration, submitted } from './helpers/workSurface';
import { describe, expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { unitWorkDirection } from '../../src/rendering/displayedWork';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { VILLAGER_MODELS } from '../../src/game/content/villagerAppearance';
import { unit } from './helpers/voxelUnitAnimationFixtures';

type Supply = 'tree' | 'gold-mine' | 'stone-mine';
function crew(type: Supply, id: number, x = 8.5, y = 6.75) {
  const site = unit({
    id: 77, generation: 3, kind: 'resource', layer: 'resource', entityType: type, owner: null, x: 7, y: 8,
  });
  const worker = unit({
    id, x, y, activeVerb: type === 'tree' ? 'chopping' : 'mining', workTarget: { id: 77, generation: 3 },
  });
  return { worker, site };
}

describe.each(['tree', 'gold-mine', 'stone-mine'] as const)('working the assigned %s', type => {
  it.each(VILLAGER_MODELS)('brings the %s tool down on the original surface at both zooms', key => {
    const { worker, site } = crew(type, 3 + VILLAGER_MODELS.indexOf(key));
    const adapter = new AoeVoxelAdapter({ models: true });
    const scene = new Scene();
    const models = new WorldModels(scene);
    try {
      const shown = createDisplayedPositionSmoother().apply([site, worker], 16, 0);
      adapter.createSnapshot(shown, 0);
      const frame = adapter.modelFrame()!;
      const actor = frame.entities.find(e => e.entity.id === worker.id)!;
      const target = frame.entities.find(e => e.entity.id === site.id)!;
      for (const zoom of [1.2, 2.4]) {
        const view = { center: { x: worker.x, y: 0, z: worker.y }, width: 1440, height: 900, zoom };
        models.update({ ...frame, entities: [target] }, false, view);
        const original = submitted(scene, 'scenery');
        for (const phase of [0, .6, .98, .02]) {
          const animationState = { ...actor.animationState!, workPhase: type === 'tree' ? phase : phase / 2 };
          models.update({ ...frame, entities: [target, { ...actor, animationState }] }, false, view);
          // The tree or mine and the worker's contact shadow. No extra prop.
          expect(models.stats().scenery).toBe(2);
          expect(submitted(scene, 'scenery').matrix).toEqual(original.matrix);
          const gap = clearance(submitted(scene, 'rigid units').vertices, original.corners);
          if (phase === .6) expect(gap).toBeGreaterThan(.08);
          else expect(gap).toBeLessThan(.033);
          expect(models.surfaces.outlines(0)).toHaveLength(1);
          expect(models.surfaces.outlines(1)).toHaveLength(2);
          expect(models.surfaces.outlines(2)).toBeUndefined();
        }
      }
    } finally { models.dispose(); }
  });

  it('adds no props for a crew and keeps a place as others arrive, work and leave', () => {
    const { site, worker } = crew(type, 2162, 7.5, 7);
    const row = [[.75, -1], [0, -.75], [.25, -.75], [.5, -.75], [.75, -.75], [0, -.5], [.25, -.5]];
    const others = row.map(([x, y], i) => ({
      ...worker, id: worker.id + 1 + i, x: site.x + x!, y: site.y + y!,
    }));
    const models = new WorldModels(new Scene());
    const adapter = new AoeVoxelAdapter({ models: true });
    const smoother = createDisplayedPositionSmoother();
    const read = (tick: number, actors: ProjectedEntityView[]) => {
      const shown = smoother.apply([...actors, site], tick, 0).slice(0, actors.length);
      adapter.createSnapshot(shown, tick * 100);
      models.update(adapter.modelFrame()!);
      expect(models.stats().scenery).toBe(actors.length);
      for (const [i, a] of shown.entries()) {
        const [dx, dy] = unitWorkDirection(a)!;
        const x = site.x - a.x, y = site.y - a.y;
        expect(dx * x + dy * y).toBeGreaterThan(.84 * Math.hypot(x, y));
        expect(Math.hypot(x, y)).toBeLessThan(type === 'tree' ? .65 : .96);
        for (const b of shown.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(.23);
      }
      return shown.sort((a, b) => a.id - b.id);
    };
    try {
      const start = read(16, [worker])[0];
      const positions = read(17, [worker, ...others]);
      expect(positions[0]).toEqual(start);
      expect(read(18, [...others, worker].reverse())).toEqual(positions);
      expect(read(19, [worker])[0]).toEqual(start);
    } finally { models.dispose(); }
  });
});

it('ignores a mismatched, hidden, remembered or recycled resource', () => {
  const { worker, site } = crew('gold-mine', 6);
  const show = (target?: ProjectedEntityView) =>
    createDisplayedPositionSmoother().apply(target ? [worker, target] : [worker], 16, 0)[0]!;
  expect(unitWorkDirection(show(site))).toBeDefined();
  for (const target of [undefined, { ...site, generation: 4 }, { ...site, isMemory: true },
    { ...site, entityType: 'tree' as const }]) {
    expect(show(target)).toEqual(worker);
    expect(unitWorkDirection(show(target))).toBeUndefined();
  }
});

it('plants after the walk, strikes the tree twice and keeps its feet through the fall at 60 Hz', () => {
  const game = createSimulationBridge('shared-gathering-tree-fixture', { renderProjection: 'on-read' });
  const villager = game.getEconomyState().units.find(u => u.owner === 1 && u.unitType === 'villager')!;
  const tree = game.getEconomyState().resources.find(r => r.x === 14 && r.y === 16)!;
  game.selectEntityById(villager.id);
  expect(game.issueContextCommandAtEntity(tree.id)).toBe(true);
  const scene = new Scene();
  const models = new WorldModels(scene);
  const smoother = createDisplayedPositionSmoother();
  const adapter = new AoeVoxelAdapter({ models: true });
  let raised = 0;
  let feet: number[] | undefined;
  let previousPhase: number | undefined;
  let recovery = 0;
  try {
    for (let tick = 1; tick <= 110; tick++) {
      game.step(100);
      if (tick < 50) continue;
      const frame = game.getRenderState().entities;
      const actor = frame.find(e => e.id === villager.id)!;
      const site = frame.find(e => e.id === tree.id)!;
      for (let i = 0; i < 6; i++) {
        const shown = smoother.apply([site, actor], tick, i / 6);
        adapter.createSnapshot(shown, (tick + i / 6) * 100);
        const pose = adapter.modelFrame()!;
        if (tick < 67) continue;
        const foot = [shown[1]!.x, shown[1]!.y];
        if (feet) expect(foot).toEqual(feet);
        if (tick > 94) {
          const phase = pose.entities.find(e => e.entity.id === actor.id)!.animationState!.workPhase;
          if (previousPhase !== undefined) {
            const shift = (phase - previousPhase + 1) % 1;
            expect(shift, 'the axe jumped while recovering from impact').toBeLessThan(.03);
            recovery += shift;
          }
          previousPhase = phase;
          continue;
        }
        models.update(pose, false, 2.4);
        const tool = submitted(scene, 'rigid units').vertices;
        const edge = Math.min(...tool.map(p => p.y));
        if (!i && (tick === 74 || tick === 94)) {
          expect(raised - edge).toBeGreaterThan(.12);
          expect(clearance(tool, submitted(scene, 'scenery').corners)).toBeLessThan(.04);
          expect(site.treeFall?.tick).toBe(tick === 74 ? undefined : tick);
          feet = foot;
          raised = 0;
        } else raised = Math.max(raised, edge);
      }
    }
    expect(recovery).toBeGreaterThan(.6);
  } finally { models.dispose(); }
});

it.each(VILLAGER_MODELS)('keeps the %s pick in reach when a low stone bed recedes', key => {
  const scene = new Scene();
  const models = new WorldModels(scene);
  const adapter = new AoeVoxelAdapter({ models: true });
  try {
    const { worker, site } = crew('stone-mine', 3 + VILLAGER_MODELS.indexOf(key));
    const gaps: number[] = [];
    for (const [x, y] of [[0, 2], [2, 2], [0, 3], [14, 16]] as const) {
      const smoother = createDisplayedPositionSmoother();
      const miner = { ...worker, x: x + .5, y: y - 1 };
      for (const oreCut of [undefined, 1, 2, 3] as const) {
        const bed = { ...site, x, y, oreCut };
        const shown = smoother.apply([bed, miner], 20 + (oreCut ?? 0) * 6, 0);
        adapter.createSnapshot(shown, 0);
        const frame = adapter.modelFrame()!;
        const actor = frame.entities.find(e => e.entity.id === worker.id)!;
        const target = frame.entities.find(e => e.entity.id === site.id)!;
        const animationState = { ...actor.animationState!, workPhase: 0 };
        models.update({ ...frame, entities: [target, { ...actor, animationState }] }, false, 2.4);
        const tool = submitted(scene, 'rigid units').vertices;
        gaps.push(clearance(tool, submitted(scene, 'scenery').corners));
      }
    }
    expect(Math.max(...gaps)).toBeLessThan(.04);
  } finally { models.dispose(); }
});

it.each([[8,13], [5,12], [6,12], [14,16]] as const)('lets a row of three strike the outcrop at (%i,%i)', (x, y) => {
  const { worker, site } = crew('gold-mine', 77, x + .25, y - .25);
  const ore = { ...site, id: 25, generation: 4, x, y };
  const team = [0, 1, 2].map(i => ({
    ...worker, id: 77 + i, x: worker.x + i / 4, workTarget: { id: 25, generation: 4 },
  }));
  const views = createDisplayedPositionSmoother().apply([ore, ...team], 18, 0);
  const adapter = new AoeVoxelAdapter({ models: true });
  const scene = new Scene();
  const models = new WorldModels(scene);
  try {
    adapter.createSnapshot(views, 1800);
    const frame = adapter.modelFrame()!;
    const target = frame.entities.find(e => e.entity.id === ore.id)!;
    for (const member of team) {
      const actor = frame.entities.find(e => e.entity.id === member.id)!;
      expect(Math.abs(actor.entity.x - member.x)).toBeLessThan(.5);
      expect(Math.abs(actor.entity.y - member.y)).toBeLessThan(.5);
      for (const zoom of [1.2, 2.4]) {
        const animationState = { ...actor.animationState!, workPhase: 0 };
        models.update({ ...frame, entities: [target, { ...actor, animationState }] }, false, zoom);
        const surface = submitted(scene, 'scenery').corners;
        const tool = submitted(scene, 'rigid units').vertices;
        expect(clearance(tool, surface), member.id + ' at ' + zoom).toBeLessThan(.033);
        expect(penetration(tool, surface)).toBeLessThan(.03);
        // The point must have cleared the high ledge by mid-lift.
        animationState.workPhase = .33;
        models.update({ ...frame, entities: [target, { ...actor, animationState }] }, false, zoom);
        expect(penetration(submitted(scene, 'rigid units').vertices, surface)).toBeLessThan(.012);
      }
    }
  } finally { models.dispose(); }
});
