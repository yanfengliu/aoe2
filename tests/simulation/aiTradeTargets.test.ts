import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { trebuchetPackStatesCodec, unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createGrassFixtureTerrain, ownedSpawn } from '../../src/game/simulation/fixtures/common';
import { createTerrainCell } from '../../src/game/simulation/mapGeneration/sharedTerrainHelpers';
import { MAP_HEIGHT, MAP_WIDTH, type PrototypeScenario } from '../../src/game/simulation/prototypeScenario';
import { asSchema2Blob, codecSlotValue, worldStateOf } from './saveBlobTestUtils';

function crossroads({
  route = 'new' as 'new' | 'none' | 'out' | 'back' | 'expired' | 'foreign',
  alternative = 'town-center' as 'town-center' | 'house' | 'none',
  blocked = false,
  withWall = false,
  vision = 14,
  ram = false,
  trebuchet = undefined as 'packed' | 'deployed' | 'unpacking' | undefined,
  alternativeX = 27,
  shooterY = 11,
  attacking = false,
} = {}) {
  const seed = 'ai-trade-objective';
  const terrain = createGrassFixtureTerrain();
  if (blocked) terrain.forEach((row, y) => { row[25] = createTerrainCell(25, y, 'water'); });
  const cartOwner = route === 'foreign' ? 3 : 2;
  const shooterX = trebuchet ? 15 : 18;
  const scenario: PrototypeScenario = {
    seed, width: MAP_WIDTH, height: MAP_HEIGHT, terrain,
    starts: [
      { owner: 1, townCenter: { x: alternativeX, y: 10 }, team: 1, disableAi: true },
      { owner: 2, townCenter: { x: 2, y: 2 }, team: 2, startingAge: 'castle-age',
        startingResources: { wood: 0, food: 0, gold: 0, stone: 0 } },
      { owner: 3, townCenter: { x: 52, y: 26 }, team: 2, disableAi: true },
    ],
    spawns: [
      ownedSpawn('town-center', 2, 2, 2),
      ownedSpawn('town-center', 3, 52, 26),
      ownedSpawn('market', 2, 6, 10),
      ...(withWall ? [ownedSpawn('stone-wall', 1, 22, 15)] : []),
      ownedSpawn('market', 1, 20, 10, alternative === 'none' ? { startHp: 2 } : {}),
      ...(alternative === 'none' ? [] : [ownedSpawn(alternative, 1, alternativeX, 10)]),
      ...(route === 'none' ? [] : [ownedSpawn('trade-cart', cartOwner, 13, 11, { vision: 2 })]),
      ownedSpawn(trebuchet ? 'trebuchet' : ram ? 'battering-ram' : 'pikeman', 2, shooterX, shooterY, { vision }),
      ...(ram ? Array.from({ length: 6 }, (_, i) => ownedSpawn('militia', 2, 11 + i, 26)) : []),
    ],
  };
  const map = new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT);
  const starting = createSimulationBridge(seed, {
    savedGame: createWorld(seed, map, undefined, 'live', { scenario }).saveGame(), renderProjection: 'on-read',
  });
  const { units, buildings } = starting.getEconomyState();
  const cart = units.find(u => u.unitType === 'trade-cart');
  const soldier = units.find(u => u.x === shooterX)!.id;
  const market = buildings.find(b => b.x === 20)!.id;
  const home = buildings.find(b => b.x === 6)!.id;
  const other = buildings.find(b => b.x === alternativeX)?.id;
  const snapshot = starting.saveGame();
  if (trebuchet) worldStateOf(snapshot)[trebuchetPackStatesCodec.slot] = [[soldier, {
    packed: trebuchet !== 'deployed', transitionTicksRemaining: trebuchet === 'unpacking' ? 30 : 0,
  }]];
  const orders = codecSlotValue(snapshot, unitCommandsCodec);
  const ref = (id: number) => starting.world.getEntityRef(id)!;
  const partner = ref(market);
  if (cart && route !== 'new') {
    const loaded = route === 'back' || route === 'expired';
    orders.push([cart.id, {
      type: 'trade', target: { x: loaded ? 6 : 20, y: 10 },
      buildingRef: loaded ? ref(home) : partner,
      tradeFarMarketRef: route === 'expired' ? { ...partner, generation: partner.generation + 1 } : partner,
      ...(loaded ? { tradeCarriedGold: 5 } : {}),
    }]);
  }
  if (attacking) orders.push([soldier, {
    type: 'attack', target: { x: 20, y: 10 }, targetEntityRef: partner, targetEntityKind: 'building',
  }]);
  worldStateOf(snapshot)[unitCommandsCodec.slot] = orders;
  const game = createSimulationBridge(seed, { savedGame: snapshot, renderProjection: 'on-read' });
  expect(codecSlotValue(game.saveGame(), unitCommandsCodec)).toEqual(orders);
  const attacks = (source = game.pendingCommands) => source.filter(c =>
    c.type === 'unit.attack' && (c.data as { unitId: number }).unitId === soldier,
  ).map(c => (c.data as { targetEntityId: number }).targetEntityId);
  return { seed, snapshot, game, attacks, market, other, cart, soldier };
}

describe('the computer keeps its own trade destination as a last resort', () => {
  it.each(['new', 'out', 'back'] as const)('chooses another objective while a cart is on the %s leg', route => {
    const { game, attacks, market, other, cart } = crossroads({ route });
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 20, 10)).toBe(true);
    expect(game.isCellVisibleForOwner(2, 27, 10)).toBe(true);
    expect(attacks()).toEqual([other]);
    game.step(100);
    const command = new Map(codecSlotValue(game.saveGame(), unitCommandsCodec)).get(cart!.id);
    expect(command?.tradeFarMarketRef?.id).toBe(market);
    expect(command?.tradeCarriedGold !== undefined).toBe(route === 'back');
  });

  it('replaces a standing order when a new route opens and leaves the replacement alone', () => {
    const { game, attacks, other } = crossroads({ attacking: true });
    game.step(100);
    expect(attacks()).toEqual([other]);
    for (let i = 0; i < 31; i++) {
      game.step(100);
      expect(attacks()).toEqual([]);
    }
  });

  it.each([false, true])('does not spare the last Market for a wall, existing order %s', attacking => {
    const { game, attacks, market } = crossroads({ alternative: 'none', withWall: true, attacking });
    game.step(100);
    expect(attacks()).toEqual(attacking ? [] : [market]);
    for (let i = 0; i < 100 && game.getMatchState().outcome === 'running'; i++) game.step(100);
    expect(game.getMatchState().winCondition).toBe('conquest');
  });

  it.each([true, false])('orders siege to finish the last reachable market past a spare wall, prior order %s', attacking => {
    const { game, attacks, market } = crossroads({ ram: true, alternative: 'none', withWall: true, attacking });
    game.step(100);
    expect(attacks()).toEqual(attacking ? [] : [market]);
  });

  it('also diverts a ram to the next reachable objective', () => {
    const { game, attacks, other } = crossroads({ ram: true, alternative: 'house' });
    game.step(100);
    expect(attacks()).toEqual([other]);
  });

  it.each(['deployed', 'unpacking', 'packed'] as const)('keeps the %s trebuchet firing if the alternative needs a walk', trebuchet => {
    const { game, attacks, market } = crossroads({ trebuchet, attacking: true, vision: 27, alternativeX: 35 });
    const hp = () => game.getEntityHealth(market)?.currentHp ?? 0;
    const before = hp();
    expect(before).toBeGreaterThan(0);
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 35, 10)).toBe(true);
    const replacements = attacks();
    // The current order runs once more before the AI's next one arrives.
    // Even a packed unit may have committed to unpacking in that interval.
    for (let i = 0; i < 220 && hp() === before; i++) game.step(100);
    expect({ replacements, hit: hp() < before }).toEqual({ replacements: [], hit: true });
  });

  it('lets a deployed trebuchet switch to a building in range', () => {
    const { game, attacks, other } = crossroads({ trebuchet: 'deployed', attacking: true });
    game.step(100);
    expect(attacks()).toEqual([other]);
  });

  it('can divert a packed trebuchet still walking toward the Market', () => {
    const { game, attacks, other } = crossroads({
      trebuchet: 'packed', attacking: true, shooterY: 29, vision: 45, alternativeX: 35,
    });
    game.step(100);
    expect(attacks()).toEqual([other]);
  });

  it('can send a packed trebuchet after a more distant alternative', () => {
    const { game, attacks, other } = crossroads({
      trebuchet: 'packed', alternative: 'house', vision: 27, alternativeX: 35,
    });
    game.step(100);
    expect(attacks()).toEqual([other]);
  });

  it.each(['none', 'expired', 'foreign'] as const)('keeps the ordinary priority for a %s route', route => {
    const { game, attacks, market } = crossroads({ route });
    game.step(100);
    expect(attacks()).toEqual([market]);
  });

  it.each([
    { alternative: 'none' as const }, { blocked: true }, { vision: 4 },
  ])('can still take a Market with no other visible reachable choice %j', options => {
    const { game, market, attacks } = crossroads(options);
    game.step(100);
    expect(game.isCellVisibleForOwner(2, 27, 10)).toBe(options.vision !== 4);
    expect(attacks()).toEqual([market]);
  });

  it('finishes conquest through the last trading partner', () => {
    const { game, market, attacks } = crossroads({ alternative: 'none', route: 'back' });
    expect(game.getMatchState().outcome).toBe('running');
    game.step(100);
    expect(attacks()).toEqual([market]);
    for (let i = 0; i < 250 && game.getMatchState().outcome === 'running'; i++) game.step(100);
    expect(game.getEconomyState().buildings.filter(b => b.owner === 1)).toEqual([]);
    expect(game.getMatchState().outcome).toBe('defeat');
  });

  it('retains historical targeting during replay', () => {
    const { seed, snapshot, attacks, market } = crossroads({ route: 'back' });
    const replay = createWorld(seed, new LayeredVisibilityMap(MAP_WIDTH, MAP_HEIGHT), asSchema2Blob(snapshot), 'replay');
    replay.world.step();
    expect(attacks(replay.pendingCommands)).toEqual([market]);
  });
});
