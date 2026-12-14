import { expect, it } from 'vitest';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';

const animal = (): ProjectedEntityView => ({
  id: 22,
  generation: 1,
  kind: 'resource',
  layer: 'resource',
  entityType: 'boar',
  owner: null,
  x: 3,
  y: 4,
  footprintWidth: 1,
  footprintHeight: 1,
  visualVariant: 'default',
  tint: 0x903922,
  size: 0.7,
  selected: false,
  currentHp: null,
  maxHp: null,
  isMemory: false,
  wildlifeAlive: true,
});

function prepare(sun: boolean) {
  const adapter = new AoeVoxelAdapter({ models: true });
  adapter.useSunMap(sun);
  return (e: ProjectedEntityView, ms: number) => {
    const snapshot = adapter.createSnapshot([e], ms);
    const { revision, entities } = adapter.latestHitState()!;
    expect(revision).toBe(snapshot.revision);
    return { hit: entities[0]!, model: adapter.modelFrame()!.entities[0]! };
  };
}

it.each([false, true])('updates a moving boar in the same input object with sun map %s', (sun) => {
  const draw = prepare(sun),
    view = animal();
  draw(view, 0);
  view.x += 0.15;
  const live = draw(view, 100);
  view.x += 0.15;
  const step = draw(view, 200);
  expect(step.hit.entity.x).toBe(view.x);
  expect(step.model.parts[0]!.centerX - live.model.parts[0]!.centerX).toBeCloseTo(0.15);
  expect(live.hit.entity.x).toBeCloseTo(3.15);
});

it.each([false, true])('updates the height and hits when a stationary boar falls with sun map %s', (sun) => {
  const draw = prepare(sun),
    view = animal();
  const step = draw(view, 200);
  view.wildlifeAlive = false;
  const fallen = draw(view, 300);
  expect(fallen.hit.entity.wildlifeAlive).toBe(false);
  expect(step.hit.entity.wildlifeAlive).toBe(true);
  expect(fallen.model.visualTop).toBeLessThan(step.model.visualTop);
  expect(fallen.hit.parts).not.toEqual(step.hit.parts);
  expect(draw(view, 350).model.parts).toBe(fallen.model.parts);
});

it('preserves old hits when the owner updates nested cue and work fields in place', () => {
  const draw = prepare(true);
  const e: ProjectedEntityView = {
    ...animal(),
    kind: 'unit',
    layer: 'unit',
    entityType: 'villager',
    owner: 1,
    wildlifeAlive: undefined,
    activeVerb: 'mining',
    workTarget: { id: 73, generation: 1 },
    attackAnimation: { tick: 1, sourceX: 3, sourceY: 4, targetX: 4, targetY: 4 },
  };
  const first = draw(e, 120);
  e.workTarget!.generation = 2;
  e.attackAnimation!.targetX = 5;
  const second = draw(e, 130);
  expect(first.hit.entity.workTarget?.generation).toBe(1);
  expect(first.hit.entity.attackAnimation?.targetX).toBe(4);
  expect(second.hit.entity).toEqual(e);
  expect(second.hit).not.toBe(first.hit);
});

it('moves a reused static resource to its new cell and honors its new selection state', () => {
  const e: ProjectedEntityView = { ...animal(), entityType: 'tree', wildlifeAlive: undefined };
  const draw = prepare(true);
  const a = draw(e, 0);
  e.x += 2;
  e.selected = true;
  const b = draw(e, 100);
  expect(b.hit.entity).toEqual(e);
  // A tree's rotation and variety also depend on the new cell.
  const fresh = prepare(true)(e, 100);
  expect(b.model.parts).toEqual(fresh.model.parts);
  expect(b.hit.parts).toEqual(fresh.hit.parts);
  expect(b.model.parts).not.toEqual(a.model.parts);
  expect(a.hit.entity.selected).toBe(false);
});
