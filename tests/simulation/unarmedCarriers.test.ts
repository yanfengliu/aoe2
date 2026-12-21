import { describe, expect, it } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { gaiaSpawn, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createNavalFixture } from '../../src/game/simulation/fixtures/naval';
import { unitAttackValidator } from '../../src/game/simulation/handlers/unit/unitAttackValidator';
import type { GathererComponent } from '../../src/game/simulation/types';
import { asSchema2Blob, codecSlotValue, worldStateOf } from './saveBlobTestUtils';

const carriers = ['fishing-ship', 'trade-cart', 'trade-cog', 'transport-ship'] as const;
function encounter(type: typeof carriers[number]) {
  const seed = 'naval-fixture';
  const naval = createNavalFixture(seed);
  const visibility = new LayeredVisibilityMap(naval.width, naval.height);
  const x = type === 'trade-cart' ? 9 : 16;
  const scenario = {
    ...naval,
    spawns: [
      ownedSpawn('town-center', 1, 3, 9, { vision: 7 }),
      ownedSpawn('dock', 1, 11, 8, { vision: 8 }),
      ownedSpawn(type, 1, x, 10, { vision: 6 }),
      ownedSpawn(type, 2, x + 1, 10, { vision: 6 }),
      gaiaSpawn('fish', 16, 11, { amount: 150 }),
      ownedSpawn('town-center', 2, 30, 24, { vision: 7 }),
    ],
  };
  const savedGame = createWorld(seed, visibility, undefined, 'live', { scenario }).saveGame();
  const game = createSimulationBridge(seed, { renderProjection: 'on-read', savedGame });
  const { units, resources } = game.getEconomyState();
  const id = units.find(u => u.owner === 1)!.id;
  const other = units.find(u => u.owner === 2)!.id;
  const fish = resources.find(r => r.resourceType === 'fish')!.id;
  game.selectEntityById(id);
  return { game, id, other, fish };
}

describe('unarmed units keep their jobs', () => {
  it.each(carriers)('cannot order a %s to fight or make it start a fight by proximity', type => {
    const { game, id, other } = encounter(type);
    const target = () => game.getRenderState().entities.find(e => e.id === other)!;
    const start = target().currentHp;
    expect(start).toBeGreaterThan(0);
    for (let i = 0; i < 50; ++i) {
      if (i === 20) game.issueContextCommandAtEntity(other, { forceAttack: true });
      game.step(100);
      expect(game.getSelectionState().activity?.verb).not.toBe('attacking');
      expect(target().currentHp).toBe(start);
    }
    expect(unitAttackValidator({ unitId: id, targetEntityId: other, targetEntityKind: 'unit' }, game.world))
      .toMatchObject({ code: 'unit_cannot_attack' });
    expect(game.getSelectionState().attack).toBeNull();
  });

  it('keeps ship formations but leaves unusable stances off a lone Transport Ship', () => {
    const { game } = encounter('transport-ship');
    const state = game.getSelectionState();
    expect(state.formationOptions).toContain('line');
    expect(state.stanceOptions).toEqual([]);
  });

  it('retires an obsolete attack on load and leaves old recordings reproducible', () => {
    const { game, id, other } = encounter('fishing-ship');
    const savedGame = game.saveGame();
    worldStateOf(savedGame)[unitCommandsCodec.slot] = [[id, {
      type: 'attack', target: { x: 17, y: 10 }, targetEntityKind: 'unit',
      targetEntityRef: game.world.getEntityRef(other)!,
    }]];
    const seed = 'naval-fixture';
    const { width, height } = createNavalFixture(seed);
    const replay = createWorld(seed, new LayeredVisibilityMap(width, height), asSchema2Blob(savedGame), 'replay');
    replay.world.step();
    expect(new Map(codecSlotValue(replay.saveGame(), unitCommandsCodec)).get(id)?.type).toBe('attack');
    const current = createSimulationBridge(seed, { renderProjection: 'on-read', savedGame });
    current.step(100);
    expect(new Map(codecSlotValue(current.saveGame(), unitCommandsCodec)).has(id)).toBe(false);
    expect(current.getRenderState().entities.find(e => e.id === other)!.currentHp).toBe(60);
  });

  it('lets opposing boats fish alongside each other without a change to a melee order', () => {
    const { game, id, other, fish } = encounter('fishing-ship');
    expect(game.issueContextCommandAtEntity(fish)).toBe(true);
    const worker = () => game.world.getComponent<GathererComponent>(id, 'gatherer')!;
    for (let t = 0; t < 200 && worker().carriedAmount < 2; t++) {
      game.step(100);
      expect(worker().targetResourceId).toBe(fish);
    }
    expect(worker().carriedAmount).toBeGreaterThanOrEqual(2);
    expect(game.getRenderState().entities.find(e => e.id === other)!.currentHp).toBe(60);
  });
});
