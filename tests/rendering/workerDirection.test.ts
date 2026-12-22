import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { workTool } from '../../src/rendering/foundry/modelSelection';
import { AoeVoxelEntityPreparer } from '../../src/rendering/voxel/aoeVoxelEntityPrep';

const worker: ProjectedEntityView = {
  id: 12, generation: 1, kind: 'unit', layer: 'unit', entityType: 'villager', owner: 1,
  x: 8.25, y: 12.75, size: .72, tint: 0x4477ff, footprintWidth: 1, footprintHeight: 1,
  currentHp: 25, maxHp: 25, selected: true, visualVariant: 'default', isMemory: false,
  activeVerb: 'mining', workTarget: { id: 25, generation: 4 },
};
const gold: ProjectedEntityView = {
  ...worker, id: 25, generation: 4, kind: 'resource', layer: 'resource', entityType: 'gold-mine',
  owner: null, x: 8, y: 13, activeVerb: undefined, workTarget: undefined, selected: false,
};

function view() {
  const scene = createDisplayedPositionSmoother();
  const rig = new AoeVoxelEntityPreparer(true);
  return (all: ProjectedEntityView[], id: number, t = 10) => {
    const shown = scene.apply(all, Math.floor(t), t % 1);
    const posed = rig.prepare(shown, t * 100).entities.find(e => e.entity.id === id)!;
    const { x, y } = posed.entity;
    const { directionX: dx, directionZ: dy, workWeight: work, mode } = posed.animationState!;
    return { x, y, dx, dy, work, mode };
  };
}

describe('facing the visible work site', () => {
  it('reserves the basket for berries and holds a butcher in place while others arrive and leave', () => {
    expect(workTool('butchering')).toBe('sidearm');
    expect(workTool('foraging')).toBe('fruitBasket');
    expect(workTool('fishing')).toBeUndefined();
    expect(workTool('farming')).toBeUndefined();
    const render = view();
    const sheep = { ...gold, entityType: 'sheep' as const, wildlifeAlive: false };
    const butcher = { ...worker, activeVerb: 'butchering' as const };
    const neighbour = { ...butcher, id: 17, x: worker.x + 0.25 };
    const start = render([butcher, sheep], butcher.id);
    for (let i = 1; i < 70; i++) {
      const items = i < 40 ? [neighbour, butcher, sheep] : [butcher, sheep];
      const next = render(items, butcher.id, 10 + i / 6);
      expect([next.x, next.y]).toEqual([start.x, start.y]);
    }
  });

  it('restores a worker aiming at the actual house on a fresh load, independent of prior movement', () => {
    const live = createSimulationBridge('repair-fixture');
    const id = live.getEconomyState().units.find(u => u.unitType === 'villager')!.id;
    const target = live.getEconomyState().buildings.find(b => b.buildingType === 'house')!.id;
    expect(live.selectEntityById(id) && live.issueContextCommandAtEntity(target)).toBe(true);
    for (let i = 0; i < 65; i++) live.step(100);
    const game = createSimulationBridge('repair-fixture', { savedGame: live.saveGame() });
    const frame = game.getRenderState().entities;
    const house = frame.find(e => e.id === target)!;
    const ref = { id: target, generation: house.generation };
    expect(frame.find(e => e.id === id)?.workTarget).toEqual(ref);
    const seen = view()([...frame], id, 65);
    expect(seen.dy).toBeLessThan(-.8);
    expect(seen.work).toBe(1);
    expect(seen.mode).toBe('idle');
    expect(JSON.stringify(game.saveGame())).not.toContain('"workTarget"');
    for (let i = 0; i < 230; i++) game.step(100);
    expect(game.getRenderState().entities.find(e => e.id === id)?.workTarget).toBeUndefined();
  });

  it('puts the pick on the assigned vein, leaves foot room, and holds it on pause and rewind', () => {
    const render = view();
    const other = { ...gold, id: 16, x: 8.25, y: 12.25 };
    const items = [Object.freeze(worker), Object.freeze(other), Object.freeze(gold)];
    const first = render(items, worker.id);
    expect(first.dx).toBeLessThan(-.65);
    expect(first.dy).toBeGreaterThan(.65);
    expect(Math.hypot(first.x - gold.x, first.y - gold.y)).toBeGreaterThan(.71);
    expect(Math.max(Math.abs(first.x - worker.x), Math.abs(first.y - worker.y))).toBeLessThan(.5);
    expect(render([...items].reverse(), worker.id)).toEqual(first);
    render([{ ...worker, x: 4 }], worker.id, 20);
    expect(render(items, worker.id)).toEqual(first);
  });

  it.each([[8,13],[5,12],[6,12],[14,16]] as const)('leaves room for three heads and tools at (%i,%i)', (x, y) => {
    const crew = [0, 1, 2].map(i => ({ ...worker, id: i + 77, x: x + (i + 1) / 4, y: y - .25 }));
    const scene = createDisplayedPositionSmoother();
    const items = [{ ...gold, x, y }, ...crew];
    const shown = scene.apply(items, 18, 0).slice(1);
    expect(scene.apply([...items].reverse(), 18, 0).reverse().slice(1)).toEqual(shown);
    for (const [i, a] of shown.entries()) {
      expect(Math.hypot(a.x - x, a.y - y)).toBeGreaterThan(.58);
      expect(Math.max(Math.abs(a.x - crew[i]!.x), Math.abs(a.y - crew[i]!.y))).toBeLessThan(.5);
      for (const b of shown.slice(i + 1)) {
        const x = a.x - b.x, y = a.y - b.y;
        expect(32 * Math.hypot(x - y, (x + y) * .5)).toBeGreaterThan(19);
        expect(32 * Math.abs(x - y)).toBeGreaterThan(10);
      }
    }
  });

  // The disappearing shelf used to make the two inside workers change
  // sides. Endpoint spacing missed the collision during the first step.
  it.each([
    [11, 15, 'gold-mine', 3],
    [13, 15, 'stone-mine', 8],
    [17, 12, 'gold-mine', 8],
    [30, 3, 'stone-mine', 8],
  ] as const)('keeps clear through each cut at (%i,%i), %s with %i workers', (x, y, entityType, count) => {
    const scene = createDisplayedPositionSmoother();
    const ore = { ...gold, x, y, entityType };
    const row = count === 3 ? [[.25,-.25],[.5,-.25],[.75,-.25]]
      : [[.5,-1],[.75,-1],[0,-.75],[.25,-.75],[.5,-.75],[.75,-.75],[0,-.5],[.25,-.5]];
    const team = row.map(([dx, dy], i) => ({
      ...worker, id: (count === 3 ? 77 : 2162) + i, x: x + dx!, y: y + dy!,
    }));
    const stages = count === 3 ? [2, 3] as const : [undefined, 1, 2, 3] as const;
    if (count === 8) scene.apply([ore, team[0]!], 16, 0);
    let gap = Infinity, radius = 0;
    let tick = 17;
    for (const oreCut of stages) {
      const items = [{ ...ore, oreCut }, ...team];
      for (let frame = 0; frame < 30; frame++) {
        const shown = scene.apply(items, tick + Math.floor(frame / 6), (frame % 6) / 6).slice(1);
        for (const [index, a] of shown.entries()) {
          radius = Math.max(radius, Math.hypot(a.x - x, a.y - y));
          for (const b of shown.slice(index+1)) gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y));
        }
      }
      tick += 5;
    }
    expect(gap).toBeGreaterThan(.23);
    expect(radius).toBeLessThan(.96);
  });

  it('keeps gait on the incoming path, turns at rest, then eases off the site', () => {
    const rig = view();
    const at = (time: number, x: number, working = true) => rig([
      { ...worker, x, activeVerb: working ? 'mining' : undefined }, gold,
    ], worker.id, time);
    at(10, 8);
    at(11, 8.25);
    const moving = at(12, 8.25);
    expect(moving.mode).toBe('moving');
    expect(moving.dx).toBeGreaterThan(0);
    for (let t = 13; t < 26; t++) at(t, 8.25);
    const facing = at(26, 8.25);
    expect(facing.mode).toBe('idle');
    expect(facing.dx).toBeLessThan(-.65);
    expect(facing.dy).toBeGreaterThan(.65);
    const ending = at(26.25, 8.25, false);
    expect(ending.x).toBeLessThan(facing.x);
    expect(ending.x).toBeGreaterThan(8.25);
    const clear = at(30, 8.25, false);
    expect([clear.x, clear.y]).toEqual([8.25, worker.y]);
  });

  it('keeps feet planted through a one-tick delivery, without continuing the swing', () => {
    const rig = view();
    const stopped = { ...worker, activeVerb: undefined, workTarget: undefined };
    const at = (time: number, working: boolean) => rig([working ? worker : stopped, gold], worker.id, time);
    const start = at(10, true);
    for (const time of [10.5, 10.75]) at(time, true);
    for (const time of [11, 11.25, 11.5, 11.5, 11.75]) {
      expect(at(time, false)).toMatchObject({ x: start.x, y: start.y, work: 0 });
    }
    expect(at(12, true)).toMatchObject({ x: start.x, y: start.y, work: 1 });
    expect(at(13, false)).toMatchObject({ x: start.x, y: start.y, work: 0 });
    // The normal release limit is 0.32 in display space per tick. This
    // offset spans more than two ticks, so check each step and the endpoint.
    const easing = at(14, false);
    const closer = at(15, false);
    expect(easing.x).toBeCloseTo(start.x - .16);
    expect(closer.x).toBeCloseTo(easing.x - .16);
    expect(closer.x).toBeGreaterThan(worker.x);
    const finished = at(16, false);
    expect(finished.x).toBeCloseTo(worker.x);
    expect(finished.y).toBeCloseTo(worker.y);
    expect(at(11, false)).toMatchObject({ x: worker.x, y: worker.y, work: 0 });
  });

  it('drops the stance if the target moves, is hidden, is remembered or changes generation', () => {
    const stop = (target?: ProjectedEntityView) => {
      const rig = view();
      rig([worker, gold], worker.id, 10);
      const idle = { ...worker, activeVerb: undefined, workTarget: undefined };
      return rig(target ? [idle, target] : [idle], worker.id, 11);
    };
    const clear = stop();
    expect(stop(gold)).not.toEqual(clear);
    expect(stop({ ...gold, x: gold.x + 1 })).toEqual(clear);
    expect(stop({ ...gold, generation: 5 })).toEqual(clear);
    expect(stop({ ...gold, isMemory: true })).toEqual(clear);
  });

  it('does not aim at hidden, remembered, recycled or unrelated resources', () => {
    const noContact = view()([worker], worker.id);
    expect(noContact.x).toBe(worker.x);
    for (const target of [{ ...gold, isMemory: true }, { ...gold, generation: 5 }, { ...gold, id: 13 }]) {
      expect(view()([target, worker], worker.id)).toEqual(noContact);
    }
    const walking = { ...worker, activeVerb: undefined };
    expect(view()([gold, walking], worker.id)).toEqual(view()([walking], worker.id));
  });
});
