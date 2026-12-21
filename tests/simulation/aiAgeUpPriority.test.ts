import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/game/simulation/bridge/createWorld';
import { LayeredVisibilityMap } from '../../src/game/simulation/bridge/layeredVisibilityMap';
import { createAiEscrowMonkFixture } from '../../src/game/simulation/fixtures/aiEscrow';
import { codecSlotValue, worldStateOf } from './saveBlobTestUtils';
import { marketExchangeRatesCodec, playerResourcesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { ownedSpawn } from '../../src/game/simulation/fixtures/common';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { ageUpReserveCost, canAffordWithReserve } from '../../src/game/simulation/ai';

// campaign-11 finding (c): the AI used to stall in the Dark Age — once it had
// 2 Feudal prerequisites and 500 food it kept training a Militia every time
// food crossed 500 (a Militia is pushed BEFORE the age-up research in the same
// decision cycle; 60 + 500 = 560 > 510, and the FIFO handler spent the Militia
// first), so the feudal-age research silently no-op'd and the AI never
// advanced. The fix RESERVES the next age-up's cost so military trains only
// from the surplus above it. These are the reserve helpers + an end-to-end
// regression on the ai-age-up-priority-fixture.

describe('AI age-up priority — reserve helpers (campaign-11 finding c)', () => {
  it('ageUpReserveCost returns the next age cost only when the AI qualifies', () => {
    // Dark Age + prerequisites met → reserve the 500-food Feudal cost.
    expect(ageUpReserveCost('dark-age', true)).toEqual({ food: 500 });
    // Prerequisites NOT met → empty reserve (train military freely).
    expect(ageUpReserveCost('dark-age', false)).toEqual({});
    // Feudal → Castle has a cost when eligible; Imperial has no next age.
    expect(Object.keys(ageUpReserveCost('feudal-age', true)).length).toBeGreaterThan(0);
    expect(ageUpReserveCost('imperial-age', true)).toEqual({});
  });

  it('canAffordWithReserve requires the cost ON TOP OF the reserve', () => {
    const stock = { food: 510, wood: 0, gold: 100, stone: 0 };
    const militia = { food: 60, gold: 20 };
    const feudalReserve = { food: 500 };
    // 510 food covers a 60-food Militia on its own...
    expect(canAffordWithReserve(stock, militia, {})).toBe(true);
    // ...but NOT a Militia on top of the reserved 500 food (60 + 500 > 510).
    expect(canAffordWithReserve(stock, militia, feudalReserve)).toBe(false);
    // A richer stockpile clears both the unit and the reserve.
    expect(
      canAffordWithReserve({ food: 600, wood: 0, gold: 100, stone: 0 }, militia, feudalReserve),
    ).toBe(true);
  });
});

describe('AI age-up priority — end-to-end (campaign-11 finding c)', () => {
  it('commits the age-up research instead of starving it on military', () => {
    // Ground-truth campaign-11: the AI (owner 2) sat at 510 food with a
    // Barracks + Mill (2 Feudal prerequisites) and an idle Town Center yet
    // never left the Dark Age for 3000 ticks. On the priority fixture (520
    // food, deep gold, no food income) the AI is permanently stuck in the Dark
    // Age WITHOUT the fix; WITH it, military yields to the fundable age-up and
    // the AI reaches Feudal (research is 1300 ticks, so 2500 is comfortable).
    const bridge = createSimulationBridge('ai-age-up-priority-fixture');
    let reachedFeudal = false;
    for (let i = 0; i < 2_500; i += 1) {
      bridge.step(100);
      if (bridge.getEconomyState().ages[2] === 'feudal-age') {
        reachedFeudal = true;
        break;
      }
    }
    const eco = bridge.getEconomyState();
    const aiMilitia = eco.units.filter(
      (u) => u.owner === 2 && u.unitType === 'militia',
    ).length;
    const diagnostic =
      `age=${eco.ages[2]} food=${eco.playerResources[2]?.food} militia=${aiMilitia}`;
    expect(reachedFeudal, diagnostic).toBe(true);
  }, 120_000);
});

// A Castle Age seat with a completed Workshop and Monastery qualifies for
// Imperial. The standard match went at least 12,450 ticks without a soldier.
// At tick 30,000 the seat had 40 workers, three Monks, 978 gold and an idle Range.
function castleDecision({
  food = 78, gold = 845, wood = 801, villagers = 40, soldiers = 0, monks = 3,
  houses = 5, enemyMonastery = false, eliteSkirmisher = true, skirmisher = false,
  market = false, foodRate = 0, woodRate = 100, attackers = 0, far = false, civilians = false,
} = {}) {
  const seed = 'ai-escrow-monk-fixture';
  const scenario = createAiEscrowMonkFixture(seed, { food, gold, siegeWorkshop: true, relics: 0, enemyMonastery });
  const start = scenario.starts[1]!;
  start.startingResources!.wood = wood;
  // Isolate the training reserve. Otherwise the later research phase
  // can spend another 130 gold on Elite Skirmisher at the same Range.
  start.startingResearchedTechnologies = ['crossbowman-upgrade'];
  if (eliteSkirmisher) start.startingResearchedTechnologies.push('elite-skirmisher-upgrade');
  if (market) {
    scenario.spawns.push(ownedSpawn('market', 2, 47, 14, { vision: 5 }));
    start.startingResearchedTechnologies.push('squires');
  }
  if (skirmisher) scenario.spawns.push(ownedSpawn('skirmisher', 2, 22, 30, { vision: 5 }));
  for (let i = 3; i < villagers; i++) {
    scenario.spawns.push(ownedSpawn('villager', 2, 35 + (i % 10), 8 + Math.floor(i / 10), { vision: 4 }));
  }
  for (let i = 0; i < houses; i++) scenario.spawns.push(ownedSpawn('house', 2, 32 + 3 * i, 3, { vision: 3 }));
  for (let i = 0; i < monks; i++) scenario.spawns.push(ownedSpawn('monk', 2, 22 + i, 19, { vision: 5 }));
  for (let i = 0; i < soldiers; i++) scenario.spawns.push(ownedSpawn('spearman', 2, 22 + i, 29, { vision: 4 }));
  for (let i = 0; i < attackers; i++) {
    const x = (far ? 2 : 33) + i % 4;
    scenario.spawns.push(ownedSpawn(civilians ? 'villager' : 'knight', 1, x, 17 + Math.floor(i / 4), { vision: 4 }));
  }
  const visibility = new LayeredVisibilityMap(scenario.width, scenario.height);
  const world = createWorld(seed, visibility, undefined, 'live', { scenario });
  const savedGame = world.saveGame();
  if (foodRate) worldStateOf(savedGame)[marketExchangeRatesCodec.slot] = { food: foodRate, wood: woodRate, stone: 100 };
  const game = createSimulationBridge(seed, { savedGame, renderProjection: 'on-read' });
  const opening = game.getEconomyState();
  expect(opening.ages[2]).toBe('castle-age');
  expect(opening.population[2]?.current).toBe(villagers + monks + soldiers + Number(skirmisher));
  expect(opening.playerResources[2]).toMatchObject({ food, wood, gold });
  const queued = () => game.getEconomyState().buildings.filter(b => b.owner === 2)
    .flatMap(b => b.queue.filter(q => q.kind === 'unit').map(q => q.unitType));
  game.step(100);
  game.step(100);
  return { game, queued };
}

describe('rebuilding a Castle Age guard while saving for Imperial', () => {
  // This town starts a House (25 wood) in the same decision as the trade.
  it('trades surplus wood into the missing Imperial food without a second gold mine', () => {
    const { game } = castleDecision({ market: true, soldiers: 3, food: 844, gold: 900, wood: 1735 });
    const purse = () => game.getEconomyState().playerResources[2]!;
    expect(purse()).toMatchObject({ food: 844, gold: 970, wood: 1610 });
    const paid = () => game.getEconomyState().buildings
      .some(b => b.owner === 2 && b.queue.some(q => q.technologyType === 'imperial-age'));
    for (let tick = 0; tick < 240 && !paid(); tick++) {
      expect(purse().gold).toBeGreaterThanOrEqual(800);
      game.step(100);
    }
    expect(paid()).toBe(true);
  });

  it('keeps working wood and the full age price when buying food is expensive', () => {
    const trade = (wood: number) => {
      const { game } = castleDecision({ market: true, soldiers: 3, food: 800, gold: 1000, foodRate: 200, wood });
      return game.getEconomyState().playerResources[2]!;
    };
    expect(trade(524)).toMatchObject({ food: 800, gold: 1000, wood: 499 });
    expect(trade(525)).toMatchObject({ food: 800, gold: 1070, wood: 400 });
  });

  it('keeps the wood when a sale would earn only 35 gold', () => {
    const { game } = castleDecision({ market: true, soldiers: 3, food: 800, gold: 1000, foodRate: 200, woodRate: 50, wood: 1200 });
    expect(game.getEconomyState().playerResources[2]).toMatchObject({ food: 800, gold: 1000, wood: 1175 });
  });

  it('can pay for a Crossbowman without food, using only gold above the Imperial price', () => {
    const { game, queued } = castleDecision();
    expect(queued()).toEqual(['crossbowman']);
    expect(game.getEconomyState().playerResources[2]).toMatchObject({ food: 78, gold: 800 });
    expect(castleDecision({ gold: 844 }).queued()).toEqual([]);
    expect(castleDecision({ food: 0 }).queued()).toEqual(['crossbowman']);
  });

  it('keeps Imperial gold instead of buying a 130-gold upgrade for an empty line', () => {
    const range = (skirmisher: boolean) => {
      const { game } = castleDecision({ eliteSkirmisher: false, skirmisher });
      const { buildings, playerResources } = game.getEconomyState();
      const research = buildings.find(b => b.owner === 2 && b.buildingType === 'archery-range')!.queue
        .filter(q => q.kind === 'technology').map(q => q.technologyType);
      return { research, gold: playerResources[2]!.gold };
    };
    expect(range(false)).toEqual({ research: [], gold: 800 });
    expect(range(true)).toEqual({ research: ['elite-skirmisher-upgrade'], gold: 670 });
  });

  it('can use food and wood to replace infantry when only gold is short', () => {
    expect(castleDecision({ food: 1035, gold: 0 }).queued()).toEqual(['spearman']);
    expect(castleDecision({ food: 1034, gold: 0 }).queued()).toEqual([]);
  });

  it.each([
    { soldiers: 0, food: 0, gold: 45 },
    { soldiers: 3, food: 0, gold: 45 },
    { soldiers: 3, food: 600, gold: 480 },
    { soldiers: 6, food: 0, gold: 45 },
    { soldiers: 7, food: 0, gold: 45 },
  ])('resumes rebuilding up to a march after reloading a paid Imperial advance ($soldiers soldiers, $gold gold)', ({ soldiers, food, gold }) => {
    const { game } = castleDecision({ gold: 800, food: 1000, soldiers, wood: 85, market: true });
    const economy = game.getEconomyState();
    expect(economy.playerResources[2]).toMatchObject({ food: 0, gold: 0 });
    const tc = economy.buildings.find(b => b.owner === 2 && b.buildingType === 'town-center')!;
    expect(tc.queue.map(q => q.technologyType)).toEqual(['imperial-age']);

    // Match the interval before the next decision. The player has just
    // earned enough for a Crossbowman or reached the 60% saving mark
    // again. The age-up is still in progress.
    const savedGame = game.saveGame();
    const purses = playerResourcesCodec.deserialize(codecSlotValue(savedGame, playerResourcesCodec));
    Object.assign(purses.get(2)!, { food, wood: 1200, gold });
    worldStateOf(savedGame)[playerResourcesCodec.slot] = playerResourcesCodec.serialize(purses);
    const restored = createSimulationBridge('ai-escrow-monk-fixture', { savedGame, renderProjection: 'on-read' });
    for (let i = 0; i < 32; i++) restored.step(100);
    const { buildings, ages, playerResources } = restored.getEconomyState();
    expect(ages[2]).toBe('castle-age');
    expect(buildings.find(b => b.id === tc.id)!.queue.map(q => q.technologyType)).toEqual(['imperial-age']);
    const range = buildings.find(b => b.owner === 2 && b.buildingType === 'archery-range')!;
    expect(range.queue.map(q => q.unitType)).toEqual(soldiers < 7 ? ['crossbowman'] : []);
    if (gold === 45) expect(playerResources[2]).toMatchObject({ food: 0, gold: soldiers < 7 ? 0 : 45 });
  });

  it('does not offer a Spearman’s food to the age-up trade', () => {
    const trade = (food: number, villagers = 40) => {
      const { game, queued } = castleDecision({ market: true, food, villagers, gold: 0, wood: 85 });
      expect(queued().sort()).toEqual(villagers === 40 ? ['spearman'] : ['spearman', 'villager']);
      return game.getEconomyState().playerResources[2]!;
    };
    expect(trade(1100)).toMatchObject({ food: 1065, gold: 0 });
    expect(trade(1134)).toMatchObject({ food: 1099, gold: 0 });
    expect(trade(1135)).toMatchObject({ food: 1000, gold: 70 });
    expect(trade(1135, 39)).toMatchObject({ food: 1050, gold: 0 });
  });

  it('prices a food purchase after both an escrowed ram and the guard', () => {
    const trade = (gold: number, foodRate = 0) => {
      const { game, queued } = castleDecision({ market: true, soldiers: 1, gold, foodRate });
      expect(queued().sort()).toEqual(['battering-ram', 'crossbowman']);
      return game.getEconomyState().playerResources[2]!;
    };
    // A 200-gold margin is too thin when food is expensive.
    expect(trade(1120, 200)).toMatchObject({ food: 78, gold: 1000 });
    expect(trade(1025)).toMatchObject({ food: 78, gold: 905 });
    expect(trade(1119)).toMatchObject({ food: 78, gold: 999 });
    expect(trade(1120)).toMatchObject({ food: 178, gold: 870 });
  });

  it('keeps the next villager, the saving pause, the farm buffer and housing', () => {
    expect(castleDecision({ food: 50, villagers: 39 }).queued().sort()).toEqual(['crossbowman', 'villager']);
    expect(castleDecision({ food: 49, villagers: 39 }).queued()).toEqual([]);
    expect(castleDecision({ food: 600 }).queued()).toEqual([]);
    expect(castleDecision({ wood: 84 }).queued()).toEqual([]);
    expect(castleDecision({ soldiers: 2, houses: 4 }).queued()).toEqual([]);
  });

  it('counts an earlier Monk purchase against the same gold', () => {
    const afterMonk = (gold: number) => castleDecision({ monks: 0, enemyMonastery: true, gold }).queued().sort();
    // A second Monk may train in the routine phase after the army.
    expect(afterMonk(944)).toEqual(['monk', 'monk']);
    expect(afterMonk(945)).toEqual(['crossbowman', 'monk', 'monk']);
  });

  it('matches a larger visible raid, up to a normal Castle Age group, without spending Imperial gold', () => {
    const raid = { soldiers: 3, attackers: 4 };
    const { game, queued } = castleDecision(raid);
    expect.soft(queued()).toEqual(['crossbowman']);
    expect.soft(game.getEconomyState().playerResources[2]?.gold).toBe(800);
    expect.soft(castleDecision({ ...raid, gold: 844 }).queued()).toEqual([]);
    expect.soft(castleDecision({ ...raid, attackers: 3 }).queued()).toEqual([]);
    expect.soft(castleDecision({ ...raid, civilians: true }).queued()).toEqual([]);
    expect.soft(castleDecision({ ...raid, far: true }).queued()).toEqual([]);
    expect.soft(castleDecision({ attackers: 8, soldiers: 6 }).queued()).toEqual(['crossbowman']);
    expect.soft(castleDecision({ attackers: 8, soldiers: 7 }).queued()).toEqual([]);
  });

  it('counts the queued replacement in the three-soldier floor', () => {
    // Enough surplus for several Spearmen, including one on the next pass.
    const { game, queued } = castleDecision({ food: 1400, gold: 0, soldiers: 2 });
    expect(queued()).toEqual(['spearman']);
    for (let tick = 0; tick < 32; tick++) game.step(100);
    expect(queued()).toEqual(['spearman']);
    expect(castleDecision({ food: 1400, gold: 0, soldiers: 3 }).queued()).toEqual([]);
    // A ram bought by escrow fills the last position first.
    expect(castleDecision({ gold: 1000, soldiers: 2 }).queued()).toEqual(['battering-ram']);
  });
});
