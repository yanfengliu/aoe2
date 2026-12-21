import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { gathererOf, stepUntil, villagerIdsOf, type Bridge } from './postConstructionAutoGatherTestKit';

function view(b: Bridge, id: number) {
  return b.getRenderState().entities.find(e => e.id === id)!;
}

function approach(kind: 'sheep' | 'deer', count = 1) {
  const seed = kind === 'sheep' ? 'shared-gathering-sheep-fixture' : 'carry-on-deer-fixture';
  const b = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const animal = b.getEconomyState().resources.find(r => r.resourceType === kind)!;
  const ids = villagerIdsOf(b, 1).slice(0, count);
  b.selectUnitsByIds(ids);
  expect(b.issueContextCommandAtEntity(animal.id)).toBe(true);
  expect(stepUntil(b, () => ids.some(id => view(b, id)?.activeVerb), 160)).toBe(true);
  const lead = ids.find(id => view(b, id)?.activeVerb)!;
  expect(view(b, animal.id).wildlifeAlive, 'first frame of work must still show a live animal').toBe(true);
  expect(view(b, lead).activeVerb).toBe('striking');
  return { b, seed, animal, ids, lead };
}

describe('the first stroke on a live animal', () => {
  for (const kind of ['sheep', 'deer'] as const) {
    it('shows a full stroke before the ' + kind + ' falls, then harvests in place across a mid-stroke save', () => {
      const { b, seed, animal, lead } = approach(kind);
      expect(b.getSelectionState().activity).toEqual({
        verb: kind === 'sheep' ? 'slaughtering' : 'hunting', target: { kind: 'resource', type: kind },
      });
      const first = b.world.tick;
      const hit = view(b, lead).strikeTick!;
      expect(hit - first).toBeGreaterThanOrEqual(6);
      expect(hit - first).toBeLessThanOrEqual(12);
      const owner = view(b, animal.id).owner;
      for (let i = 0; i < 3; i++) b.step(100);
      const loaded = createSimulationBridge(seed, { savedGame: JSON.parse(JSON.stringify(b.saveGame())) });
      for (const game of [b, loaded]) {
        while (game.world.tick < hit) {
          expect(view(game, lead)).toMatchObject({ activeVerb: 'striking', strikeTick: hit, workTarget: { id: animal.id } });
          expect(view(game, animal.id)).toMatchObject({ wildlifeAlive: true, owner });
          expect(game.getEconomyState().resources.find(r => r.id === animal.id)?.amount).toBe(animal.amount);
          expect(gathererOf(game, lead).carriedAmount).toBe(0);
          game.step(100);
        }
        expect(view(game, animal.id)).toMatchObject({ wildlifeAlive: false, owner: null, strikeTick: hit });
        expect(view(game, lead)).toMatchObject({ activeVerb: 'butchering', strikeTick: hit });
        expect(gathererOf(game, lead).carriedAmount).toBe(0);
        expect(stepUntil(game, () => gathererOf(game, lead).carriedAmount > 0, 70)).toBe(true);
        expect(view(game, lead).strikeTick).toBeUndefined();
        expect(view(game, animal.id).strikeTick).toBeUndefined();
      }
      expect(loaded.world.tick).toBe(b.world.tick);
      expect(gathererOf(loaded, lead)).toEqual(gathererOf(b, lead));
    });
  }

  it('cancels a swing on a move order, leaving the sheep alive and a later attempt a fresh swing', () => {
    const { b, animal, lead } = approach('sheep');
    const first = b.world.tick;
    const hit = view(b, lead).strikeTick!;
    while (b.world.tick < hit - 1) b.step(100);
    expect(b.issueMoveCommand(4, 8)).toBe(true);
    for (let i = 0; i < 15; i++) b.step(100);
    expect(view(b, animal.id).wildlifeAlive).toBe(true);
    expect(gathererOf(b, lead).carriedAmount).toBe(0);
    expect(b.issueContextCommandAtEntity(animal.id)).toBe(true);
    expect(stepUntil(b, () => view(b, lead).activeVerb === 'striking', 120)).toBe(true);
    expect(view(b, lead).strikeTick! - b.world.tick).toBe(hit - first);
  });

  it.each(['sheep', 'deer'] as const)('Stop before impact spares the %s and erases queued hunts without a step', kind => {
    const { b, animal, lead } = approach(kind);
    const hit = view(b, lead).strikeTick!;
    while (b.world.tick < hit - 1) b.step(100);
    const at = { ...b.world.getComponent(lead, 'position')! };
    expect(b.issueMoveCommand(4, 8, { queue: true })).toBe(true);
    expect(b.issueContextCommandAtEntity(animal.id, { queue: true })).toBe(true);
    expect(b.issueStop()).toBe(true);
    const savedGame = b.saveGame();
    for (const game of [b, createSimulationBridge(savedGame.seed, { savedGame, renderProjection: 'on-read' })]) {
      for (let t = 0; t < 90; t++) game.step(100);
      expect(view(game, animal.id).wildlifeAlive).toBe(true);
      expect(game.world.getComponent(lead, 'position')).toEqual(at);
      expect(gathererOf(game, lead)).toMatchObject({ task: 'idle', carriedAmount: 0, targetResourceId: null });
      game.selectUnitsByIds([lead]);
      expect(game.issueContextCommandAtEntity(animal.id)).toBe(true);
      expect(stepUntil(game, () => view(game, animal.id).wildlifeAlive === false, 150)).toBe(true);
    }
  });

  it('drops the fallen sheep from a mixed selection without losing commands or inspections', () => {
    const b = createSimulationBridge('shared-gathering-sheep-fixture');
    b.step(100);
    const crew = villagerIdsOf(b, 1);
    const sheep = b.getEconomyState().resources.filter(r => r.resourceType === 'sheep' && r.owner === 1);
    const [target, other] = sheep;
    expect(sheep.length).toBeGreaterThanOrEqual(2);
    expect(b.selectUnitsByIds([...crew, target!.id, other!.id])).toBe(true);
    expect(b.issueContextCommandAtEntity(target!.id)).toBe(true);
    expect(stepUntil(b, () => view(b, target!.id).wildlifeAlive === false, 150)).toBe(true);
    const keep = [...crew, other!.id];
    expect(b.getSelectedEntityRefs().map(ref => ref.id)).toEqual(keep);
    expect(b.getSelectionState().selectedEntityIds).toEqual(keep);
    expect(b.getSelectionState().buildOptions).toContain('house');
    expect(view(b, target!.id).selected).toBe(false);
    expect(b.selectEntityById(target!.id)).toBe(true);
    expect(b.getSelectionState().resourceAmount).toBe(target!.amount);
    expect(b.getSelectionState().buildOptions).toEqual([]);
  });

  it('keeps one impact and one decay timer when a crew arrives in waves', () => {
    const { b, animal, lead, ids } = approach('sheep', 8);
    const hit = view(b, lead).strikeTick!;
    for (; b.world.tick < hit; b.step(100)) {
      expect(view(b, animal.id).wildlifeAlive).toBe(true);
      for (const id of ids) expect(gathererOf(b, id).carriedAmount).toBe(0);
    }
    for (let i = 0; i < 48; i++, b.step(100)) {
      const target = view(b, animal.id);
      expect(target.wildlifeAlive).toBe(false);
      expect(target.strikeTick === undefined || target.strikeTick === hit).toBe(true);
      const carried = ids.reduce((n, id) => n + gathererOf(b, id).carriedAmount, 0);
      expect(b.getEconomyState().resources.find(r => r.id === animal.id)?.amount)
        .toBeCloseTo(animal.amount - carried - Math.floor(i / 40));
    }
  });
});
