import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { GathererComponent } from '../../src/game/simulation/types';
import { researchedTechnologiesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { gathererOf, stepUntil, villagerIdsOf, type Bridge } from './postConstructionAutoGatherTestKit';
import { worldStateOf } from './saveBlobTestUtils';

const seed = 'shared-gathering-tree-fixture';
const view = (b: Bridge, id: number) => b.getRenderState().entities.find(e => e.id === id)!;

function approach(workers = 1, sappers = false) {
  const save = createSimulationBridge(seed).saveGame();
  if (sappers) {
    const state = worldStateOf(save);
    const tech = researchedTechnologiesCodec;
    const learned = tech.deserialize(state[tech.slot] as Parameters<typeof tech.deserialize>[0]);
    learned.set(1, new Set(['sappers']));
    state[tech.slot] = tech.serialize(learned);
  }
  const game = createSimulationBridge(seed, { savedGame: save });
  const tree = game.getEconomyState().resources.find(r => r.x === 14 && r.y === 16)!;
  const ids = villagerIdsOf(game, 1).slice(0, workers);
  game.selectUnitsByIds(ids);
  expect(game.issueContextCommandAtEntity(tree.id)).toBe(true);
  expect(stepUntil(game, () => ids.some(id => view(game, id).activeVerb === 'chopping'), 150)).toBe(true);
  const first = ids.find(id => view(game, id).activeVerb === 'chopping')!;
  const intact = (b: Bridge) => {
    expect(b.getEconomyState().resources.find(r => r.id === tree.id)?.amount).toBe(tree.amount);
    for (const id of ids) expect(gathererOf(b, id).carriedAmount).toBe(0);
  };
  return { game, id: tree.id, first, ids, intact };
}

describe('felling a tree before collecting wood', () => {
  it.each([false, true])('lands two chops, or one with Sappers (%s), before crediting any wood', sappers => {
    const { game, id, first, intact } = approach(1, sappers);
    const hit = game.world.tick + 10;
    const last = hit + (sappers ? 0 : 20);
    expect(game.getSelectionState().activity).toEqual({ verb: 'felling', target: { kind: 'resource', type: 'tree' } });
    while (game.world.tick < last) {
      intact(game);
      expect(view(game, id).woodPile).toBeUndefined();
      expect(view(game, first).strikeTick).toBe(game.world.tick < hit ? hit : last);
      game.step(100);
    }
    intact(game);
    expect(view(game, id)).toMatchObject({ treeFall: { tick: last }, woodPile: 3 });
    expect(view(game, first).workTarget?.id).toBe(id);
    for (let t = 0; t < 9; t++) {
      expect(game.getSelectionState().activity?.verb).toBe('felling');
      game.step(100);
      intact(game);
    }
    expect(game.getSelectionState().activity?.verb).toBe('gathering');
    expect(stepUntil(game, () => gathererOf(game, first).carriedAmount > 0, 30)).toBe(true);
    expect(view(game, id).treeFall?.tick).toBe(last);
  });

  it.each([5.4, 10, 11, 18, 20.4, 25])('resumes an old first wood cycle at %s without skipping a swing', progress => {
    const { game, id, first, intact } = approach();
    const savedGame = game.saveGame();
    const rows = savedGame.worldSnapshot.components.gatherer!;
    const job = rows.find(([worker]) => worker === first)![1] as GathererComponent;
    job.gatherProgressTicks = progress;
    const loaded = createSimulationBridge(seed, { savedGame });
    const hit = loaded.world.tick + 11 - (progress > 10 ? 0 : Math.floor(progress));
    expect(view(loaded, first).strikeTick).toBe(hit);
    while (loaded.world.tick < hit) {
      expect(loaded.world.getComponent(id, 'resource')).not.toHaveProperty('notched');
      loaded.step(100);
    }
    expect(loaded.world.getComponent(id, 'resource')).toHaveProperty('notched', true);
    const resumed = createSimulationBridge(seed, { savedGame: loaded.saveGame() });
    while (resumed.world.tick < hit + 20) {
      intact(resumed);
      expect(view(resumed, id).treeFall).toBeUndefined();
      expect(view(resumed, first).strikeTick).toBe(hit + 20);
      resumed.step(100);
    }
    expect(view(resumed, id).treeFall?.tick).toBe(hit + 20);
    intact(resumed);
  });

  it('keeps the first cut through a stop and reload but cancels the next swing', () => {
    const { game, id, first, intact } = approach();
    for (let tick = 0; tick < 29; tick++) game.step(100);
    expect(game.issueMoveCommand(8, 14)).toBe(true);
    for (let tick = 0; tick < 35; tick++) game.step(100);
    expect(view(game, id).woodPile).toBeUndefined();
    intact(game);
    const loaded = createSimulationBridge(seed, { savedGame: game.saveGame() });
    for (const b of [loaded, game]) {
      const second = villagerIdsOf(b, 1).find(i => i !== first)!;
      b.selectEntityById(second);
      expect(b.issueContextCommandAtEntity(id)).toBe(true);
      expect(stepUntil(b, () => view(b, second).activeVerb === 'chopping', 150)).toBe(true);
      const end = b.world.tick + 10;
      for (let tick = 0; tick < 10; tick++) b.step(100);
      expect(view(b, id).treeFall?.tick).toBe(end);
    }
    expect(loaded.getEconomyState()).toEqual(game.getEconomyState());
  });

  it('counts the crew’s two earliest contacts once on the original tree', () => {
    const { game, ids, id, intact } = approach(8);
    const hits: number[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++, game.step(100)) {
      intact(game);
      for (const actor of ids) {
        const w = view(game, actor);
        if (seen.has(actor) || w.activeVerb !== 'chopping') continue;
        hits.push(game.world.tick + 10);
        seen.add(actor);
      }
      if (view(game, id).treeFall) break;
    }
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(view(game, id).treeFall?.tick).toBe(hits[1]);
    for (let i = 0; i < 60; i++) game.step(100);
    expect(view(game, id).treeFall?.tick).toBe(hits[1]);
    const wood = ids.reduce((total, actor) => total + gathererOf(game, actor).carriedAmount, 0);
    expect(wood).toBeGreaterThan(0);
    expect(game.getEconomyState().resources.find(r => r.id === id)?.amount).toBe(100 - wood);
  });
});

it('starts on the side the player approached and stays there through both hits', () => {
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const id = villagerIdsOf(game, 1)[0]!;
  const tree = game.getEconomyState().resources.find(r => r.x === 14 && r.y === 16)!;
  game.selectEntityById(id);
  expect(game.issueMoveCommand(11, 16)).toBe(true);
  const position = () => game.world.getComponent(id, 'position');
  expect(stepUntil(game, () => position()?.x === 11 && position()?.y === tree.y, 150)).toBe(true);
  expect(game.issueContextCommandAtEntity(tree.id)).toBe(true);
  expect(stepUntil(game, () => view(game, id).activeVerb === 'chopping', 80)).toBe(true);
  for (let i = 0; i < 40; i++) {
    expect(position()).toEqual({ x: tree.x - 1, y: tree.y });
    game.step(100);
  }
});
