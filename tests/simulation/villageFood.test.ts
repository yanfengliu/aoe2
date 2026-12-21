import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { gathererOf, placeCampWithVillagers, stepUntil, villagerIdsOf, type Bridge } from './postConstructionAutoGatherTestKit';

function completeMill(b: Bridge, x: number, y: number) {
  const builders = villagerIdsOf(b, 1);
  placeCampWithVillagers(b, builders, { x, y }, 'mill');
  expect(stepUntil(b, () => b.getEconomyState().buildings.some(s =>
    s.x === x && s.y === y && s.buildingType === 'mill' && s.isComplete), 900)).toBe(true);
  return builders;
}

function reload(b: Bridge, seed: string) {
  return createSimulationBridge(seed, { savedGame: JSON.parse(JSON.stringify(b.saveGame())) });
}

describe('harvesting animals', () => {
  for (const [kind, seed] of [['sheep', 'shared-gathering-fixture'], ['deer', 'carry-on-deer-fixture']] as const) {
    it('keeps a ' + kind + ' fresh while alive and loses one food per four seconds after death across a save', () => {
      const b = createSimulationBridge(seed, { renderProjection: 'on-read' });
      const animal = b.getEconomyState().resources.find(r => r.resourceType === kind)!;
      const food = (game: Bridge) => game.getEconomyState().resources.find(r => r.id === animal.id)?.amount;
      for (let i = 0; i < 43; i++) b.step(100);
      expect(food(b)).toBe(animal.amount);
      const actor = villagerIdsOf(b, 1)[0]!;
      b.selectUnitsByIds([actor]);
      expect(b.issueContextCommandAtEntity(animal.id)).toBe(true);
      expect(stepUntil(b, () => gathererOf(b, actor).task === 'gathering', 400)).toBe(true);
      expect(b.issueMoveCommand(4, 8)).toBe(true);
      for (let i = 0; i < 23; i++) b.step(100);
      const saved = reload(b, seed);
      for (let i = 23; i < 39; i++) saved.step(100);
      expect(food(saved)).toBe(animal.amount);
      saved.step(100);
      expect(food(saved)).toBe(animal.amount - 1);
      if (kind === 'deer') {
        for (let i = 40; i < animal.amount * 40 - 1; i++) saved.step(100);
        expect(food(saved)).toBe(1);
        saved.step(100);
        expect(food(saved)).toBeUndefined();
        expect(gathererOf(saved, actor).carriedAmount).toBe(0);
      }
    });

    it('kills a ' + kind + ' at contact before collecting, and saves a stationary carcass', () => {
      const b = createSimulationBridge(seed);
      const animal = b.getEconomyState().resources.find(r => r.resourceType === kind)!;
      const actor = villagerIdsOf(b, 1)[0]!;
      b.selectUnitsByIds([actor]);
      expect(b.issueContextCommandAtEntity(animal.id)).toBe(true);
      expect(b.getRenderState().entities.find(e => e.id === animal.id)?.wildlifeAlive).not.toBe(false);
      expect(stepUntil(b, () => gathererOf(b, actor).task === 'gathering', 400)).toBe(true);
      const view = b.getRenderState().entities;
      const body = view.find(e => e.id === animal.id)!;
      expect(body.wildlifeAlive).toBe(false);
      expect(body.owner).toBeNull();
      expect(b.world.getComponent(body.id, 'visionSource')).toBeUndefined();
      expect(view.find(e => e.id === actor)?.activeVerb).toBe('butchering');
      expect(gathererOf(b, actor).carriedAmount).toBe(0);
      expect(b.getEconomyState().resources.find(r => r.id === body.id)?.amount).toBe(animal.amount);
      const saved = reload(b, seed);
      expect(stepUntil(saved, () => gathererOf(saved, actor).carriedAmount > 0, 80)).toBe(true);
      expect(saved.getRenderState().entities.find(e => e.id === body.id)).toMatchObject({
        x: body.x, y: body.y, wildlifeAlive: false, owner: null,
      });
    });
  }

  it('charges decay once to a working carcass, independently of crew size', () => {
    const b = createSimulationBridge('shared-gathering-fixture');
    const crew = villagerIdsOf(b, 1);
    const sheep = b.getEconomyState().resources.find(r => r.x === 7 && r.y === 10)!;
    b.selectUnitsByIds(crew);
    expect(b.issueContextCommandAtEntity(sheep.id)).toBe(true);
    expect(stepUntil(b, () => crew.some(id => gathererOf(b, id).task === 'gathering'), 150)).toBe(true);
    for (let i = 0; i < 80; i++) b.step(100);
    const carried = crew.reduce((sum, id) => sum + gathererOf(b, id).carriedAmount, 0);
    expect(carried).toBeGreaterThan(0);
    expect(b.getEconomyState().resources.find(r => r.id === sheep.id)?.amount).toBeCloseTo(sheep.amount - carried - 2);
  });

  it('uses multiple approaches for six shepherds and holds them through a load', () => {
    const b = createSimulationBridge('shared-gathering-fixture');
    const crew = villagerIdsOf(b, 1);
    b.selectUnitsByIds(crew);
    expect(b.issueContextCommand(7, 10)).toBe(true);
    expect(stepUntil(b, () => crew.every(id => gathererOf(b, id).task === 'gathering'), 150)).toBe(true);
    const positions = () => crew.map(id => JSON.stringify(b.world.getComponent(id, 'position')));
    const starts = positions();
    expect(new Set(starts).size).toBeGreaterThan(1);
    for (let i = 0; i < 100; i++) {
      b.step(100);
      expect(positions()).toEqual(starts);
    }
  });
});

describe('a completed Mill', () => {
  for (const [seed, x, y, food, verb] of [
    ['shared-gathering-berry-bush-fixture', 11, 16, 'berry-bush', 'foraging'],
    ['shore-fishing-fixture', 17, 14, 'fish', 'fishing'],
  ] as const) {
    it('sends the crew to reachable ' + food + ' even on reload', () => {
      const b = createSimulationBridge(seed);
      const builders = completeMill(b, x, y);
      const restored = reload(b, seed);
      const target = restored.getEconomyState().resources.find(r => r.resourceType === food)!;
      restored.step(100);
      for (const id of builders) expect(gathererOf(restored, id).targetResourceId).toBe(target.id);
      expect(stepUntil(restored, () => restored.getRenderState().entities.some(e => e.activeVerb === verb), 180)).toBe(true);
    });
  }
  it('sends the entire crew for berries when a later House is cancelled', () => {
    const seed = 'shared-gathering-berry-bush-fixture';
    const b = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const crew = villagerIdsOf(b, 1);
    // At this site the second builder finishes the roof. The first
    // builder has already taken a turn and still holds both sites.
    placeCampWithVillagers(b, crew, { x: 10, y: 16 }, 'mill');
    b.step(100);
    expect(b.beginBuildingPlacement('house')).toBe(true);
    expect(b.confirmBuildingPlacement(8, 14, { queue: true })).toBe(true);
    b.step(100);
    expect(b.selectEntityAtCell(8, 14)).toBe(true);
    expect(b.deleteSelectedEntity()).toBe(true);
    expect(stepUntil(b, () => b.getEconomyState().buildings.some(s =>
      s.buildingType === 'mill' && s.isComplete), 600)).toBe(true);

    const bush = b.getEconomyState().resources.find(r => r.resourceType === 'berry-bush')!;
    for (const game of [b, reload(b, seed)]) {
      game.step(100);
      expect(crew.map(id => gathererOf(game, id).targetResourceId)).toEqual(crew.map(() => bush.id));
      expect(stepUntil(game, () => crew.every(id => gathererOf(game, id).task === 'gathering'), 240)).toBe(true);
    }
  });

  it('reserves a different farm for each farmer and leaves excess builders free', () => {
    const b = createSimulationBridge('shared-gathering-farm-fixture');
    const builders = completeMill(b, 11, 16);
    b.step(100);
    const farms = b.getEconomyState().resources.filter(r => r.resourceType === 'farm');
    expect(builders.map(id => gathererOf(b, id).targetResourceId).sort()).toEqual([...farms.map(r => r.id), null].sort());
  });
  for (const killed of [false, true]) {
    it('chooses a carcass and spares living sheep, killed = ' + killed, () => {
      const b = createSimulationBridge('shared-gathering-fixture');
      const actor = villagerIdsOf(b, 1)[0]!;
      if (killed) {
        b.selectUnitsByIds([actor]);
        expect(b.issueContextCommand(7, 10)).toBe(true);
        expect(stepUntil(b, () => gathererOf(b, actor).task === 'gathering', 200)).toBe(true);
      }
      const animal = b.getEconomyState().resources.find(r => r.x === 7 && r.y === 10)!;
      const builders = completeMill(b, 5, 14);
      b.step(100);
      for (const id of builders) expect(gathererOf(b, id).targetResourceId).toBe(killed ? animal.id : null);
    });
  }
});
