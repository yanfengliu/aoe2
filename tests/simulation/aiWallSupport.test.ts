import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import type { BuildingType, UnitType } from '../../src/game/simulation/types';
import { asSchema2Blob, codecSlotValue, worldStateOf } from './saveBlobTestUtils';

// The ram has made it inside. An ordinary order from an earlier encounter
// still has its escort working on the outside face of the wall.
function ring({
  barrier = 'stone-wall' as BuildingType,
  objective = 'town-center' as BuildingType,
  soldier = 'pikeman' as UnitType,
  leader = 'own' as 'own' | 'none' | 'ally',
  sealed = false, observed = undefined as boolean | undefined, ready = true, visible = true, wallX = 20,
  imperial = false, distant = false, approaching = false, busy = false,
  mark = { x: 34, y: 10, owner: 1 },
} = {}) {
  const seed = 'ring-support';
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain: createGrassFixtureTerrain(),
    starts: [
      { owner: 1, townCenter: { x: 22, y: 11 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 8, y: 24 }, team: 2, startingAge: imperial ? 'imperial-age' : 'castle-age',
        startingResources: { food: 0, wood: 0, gold: 0, stone: 0 } },
      { owner: 3, townCenter: { x: 4, y: 6 }, team: 2, disableAi: true },
    ],
    spawns: [
      // A commander can rule out a breach only after seeing the full wall.
      ownedSpawn('town-center', 2, 8, 24, (observed ?? sealed) ? { vision: 31 } : {}),
      ownedSpawn('town-center', 3, 4, 6),
      ownedSpawn('villager', mark.owner, mark.x, mark.y),
      // Keep the enemy defended when the close-by worker is an ally.
      ...(mark.owner !== 1 ? [ownedSpawn('villager', 1, 36, 10)] : []),
      ownedSpawn(objective, 1, distant ? 26 : 22, 11),
      ownedSpawn(barrier, 1, wallX, 12),
      ...(sealed ? Array.from({ length: MAP_HEIGHT }, (_, y) => y)
        .filter(y => y !== 12).map(y => ownedSpawn('stone-wall', 1, 20, y)) : []),
      ownedSpawn(soldier, 2, 19, 12, { vision: visible ? 8 : 1 }),
      ownedSpawn('battering-ram', leader === 'ally' ? 3 : 2, visible && !approaching ? 21 : 12, 12, { vision: 1 }),
      ...(ready ? Array.from({ length: 6 }, (_, i) => ownedSpawn('militia', 2, 3 + i, 28)) : []),
    ],
  };
  const map = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const before = createSimulationBridge(seed, {
    savedGame: createWorld(seed, map, undefined, 'live', { scenario }).saveGame(), renderProjection: 'on-read',
  });
  const { units, buildings } = before.getEconomyState();
  const unit = units.find(u => u.x === 19)!.id;
  const ram = units.find(u => u.unitType === 'battering-ram' && u.id !== unit)!.id;
  const victim = units.find(u => u.unitType === 'villager')!.id;
  const wall = buildings.find(b => b.x === wallX && b.y === 12)!.id;
  const goal = buildings.find(b => b.x === (distant ? 26 : 22))!.id;
  const snapshot = before.saveGame();
  const orders = codecSlotValue(snapshot, unitCommandsCodec);
  const attack = (id: number, target: number, x: number, y: number) => orders.push([id, {
    type: 'attack', target: { x, y }, targetEntityKind: 'building', targetEntityRef: before.world.getEntityRef(target)!,
  }]);
  const helper = units.find(u => u.x === 3 && u.y === 28)?.id;
  if (busy) orders.push([helper!, { type: 'move', target: { x: 7, y: 29 } }]);
  attack(unit, wall, wallX, 12);
  if (leader !== 'none') attack(ram, goal, 22, 11);
  worldStateOf(snapshot)[unitCommandsCodec.slot] = orders;
  const game = createSimulationBridge(seed, { savedGame: snapshot, renderProjection: 'on-read' });
  const live = () => new Map(codecSlotValue(game.saveGame(), unitCommandsCodec)).get(unit)?.targetEntityRef?.id;
  expect(live()).toBe(wall);
  const attacks = (source = game.pendingCommands) => source.filter(c =>
    c.type === 'unit.attack' && (c.data as { unitId: number }).unitId === unit,
  ).map(c => (c.data as { targetEntityId: number }).targetEntityId);
  const support = (source = game.pendingCommands) => source.filter(c =>
    c.type === 'unit.attack' && (c.data as { unitId: number }).unitId === helper,
  ).map(c => (c.data as { targetEntityId: number }).targetEntityId);
  return { seed, snapshot, game, live, attacks, wall, goal, victim, unit, support, helper };
}

describe('an Imperial assault reduced below its original nine soldiers', () => {
  it.each(['castle', 'town-center', 'wonder'] as const)('reinforces contact with a %s from home', objective => {
    const { game, goal, support, helper } = ring({ imperial: true, objective });
    const hp = game.getEntityHealth(goal)!.currentHp;
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 22, 11)).toBe(true);
    expect(game.getEntityHealth(goal)!.currentHp).toBeLessThan(hp);
    expect(support()).toEqual([goal]);
    game.step(100);
    expect(new Map(codecSlotValue(game.saveGame(), unitCommandsCodec)).get(helper!)?.targetEntityRef?.id).toBe(goal);
    expect(support()).toEqual([]);
  });

  it.each([
    { leader: 'none' }, { leader: 'ally' }, { approaching: true }, { sealed: true },
    { objective: 'house' }, { objective: 'watch-tower' }, { busy: true }, { visible: false },
  ] as const)('does not abandon home or an existing job without reachable contact %j', options => {
    const { game, support } = ring({ imperial: true, objective: 'castle', ...options });
    game.step(100);
    expect(support()).toEqual([]);
  });

  it('does not learn whether the far end of a wall is sealed through fog', () => {
    for (const sealed of [true, false]) {
      const { game, support, goal } = ring({ imperial: true, objective: 'castle', sealed, observed: false });
      game.step(100);
      expect(game.isCellVisibleForOwner(2, 20, MAP_HEIGHT - 1)).toBe(false);
      expect(support()).toEqual([goal]);
    }
  });

  it('answers a local raid before the request from the front', () => {
    const { game, victim, support } = ring({ imperial: true, mark: { x: 4, y: 27, owner: 1 } });
    game.step(100);
    expect(support()).toEqual([victim]);
  });
});

describe('ranged troops caught on a wall', () => {
  it.each(['stone-wall', 'palisade-wall', 'stone-gate', 'palisade-gate'] as const)(
    'fires across a closed %s at a visible worker in reach without starting another walk', barrier => {
      const { game, attacks, live, victim, unit } = ring({
        soldier: 'archer', leader: 'none', sealed: true, ready: false, barrier,
        mark: { x: 21, y: 14, owner: 1 },
      });
      const initial = { ...game.world.getComponent(unit, 'position')! };
      game.step(100);
      expect(attacks()).toEqual([victim]);
      game.step(100);
      expect(live()).toBe(victim);
      expect(attacks()).toEqual([]);
      expect(game.world.getComponent(unit, 'position')).toEqual(initial);
    },
  );

  it.each([
    { visible: false }, { mark: { x: 21, y: 15, owner: 1 } }, { mark: { x: 21, y: 14, owner: 3 } },
    { barrier: 'watch-tower' }, { soldier: 'militia' }, { soldier: 'trebuchet', wallX: 14 }, { soldier: 'battering-ram' },
  ] as const)('keeps a useful order without a suitable shot %o', options => {
    const { game, attacks, wall, live } = ring({
      soldier: 'archer', leader: 'none', ready: false, mark: { x: 21, y: 14, owner: 1 }, ...options,
    });
    game.step(100);
    expect(attacks()).toEqual([]);
    expect(live()).toBe(wall);
  });

  it('keeps firing across an intact wall when a visible building is already in bow range', () => {
    const { game, attacks, goal } = ring({ soldier: 'archer', leader: 'none', sealed: true });
    game.step(100);
    expect(attacks()).toEqual([goal]);
  });

  it('brings archers past a broken perimeter, but keeps a known closed one under fire', () => {
    for (const sealed of [false, true]) {
      const { game, goal, attacks } = ring({ soldier: 'archer', leader: 'none', wallX: 20, sealed, distant: true });
      game.step(100);
      expect(attacks()).toEqual(sealed ? [] : [goal]);
    }
  });

  it('keeps opening a breach while an unseen gap would be its only route', () => {
    const { game, attacks, wall, live } = ring({
      soldier: 'archer', leader: 'none', sealed: true, observed: false, distant: true,
    });
    const before = game.getEntityHealth(wall)!.currentHp;
    for (let i = 0; i < 62; i++) {
      game.step(100);
      expect(attacks()).toEqual([]);
    }
    expect(live()).toBe(wall);
    expect(game.getEntityHealth(wall)!.currentHp).toBeLessThan(before);
  });

  it('keeps a reachable group objective ahead of an incidental shot', () => {
    const { game, attacks, goal } = ring({ soldier: 'archer', mark: { x: 21, y: 14, owner: 1 } });
    game.step(100);
    expect(attacks()).toEqual([goal]);
  });

  it('preserves the recorded wall order in an older game', () => {
    const { seed, snapshot, attacks } = ring({
      soldier: 'archer', leader: 'none', ready: false, mark: { x: 21, y: 14, owner: 1 },
    });
    const old = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), asSchema2Blob(snapshot), 'replay');
    old.world.step();
    expect(attacks(old.pendingCommands)).toEqual([]);
  });
});

describe('a push through an open wall', () => {
  it.each([
    ['stone-wall', 'town-center'], ['stone-gate', 'watch-tower'], ['palisade-wall', 'castle'],
    ['palisade-gate', 'bombard-tower'], ['stone-wall', 'wonder'],
  ] as const)('leaves a %s to support an attack on a %s once', (barrier, objective) => {
    const { game, goal, live, attacks } = ring({ barrier, objective });
    game.step(100);
    expect(attacks()).toEqual([goal]);
    for (let i = 0; i < 31; i++) {
      game.step(100);
      expect(attacks()).toEqual([]);
    }
    expect(live()).toBe(goal);
  });

  it.each([
    { sealed: true }, { ready: false }, { visible: false },
    { soldier: 'bombard-cannon', wallX: 14 }, // Goal is inside its minimum range.
    { soldier: 'trebuchet', wallX: 14 },
    { leader: 'none' }, { leader: 'ally' }, { objective: 'house' }, { barrier: 'watch-tower' },
  ] as const)('keeps useful work and requires an active, visible and reachable objective %j', options => {
    const { game, wall, attacks, live } = ring(options);
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 22, 11)).toBe(!('visible' in options));
    expect(attacks()).toEqual([]);
    expect(live()).toBe(wall);
  });

  it('uses the range of the helper when a wall still closes the route', () => {
    const { game, goal, attacks } = ring({ soldier: 'archer', sealed: true });
    game.step(100);
    expect(attacks()).toEqual([goal]);
  });

  it('preserves a historical wall order during replay', () => {
    const { seed, snapshot, attacks } = ring();
    const old = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), asSchema2Blob(snapshot), 'replay');
    old.world.step();
    expect(attacks(old.pendingCommands)).toEqual([]);
  });
});
