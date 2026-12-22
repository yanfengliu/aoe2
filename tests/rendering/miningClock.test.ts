import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { researchedTechnologiesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import type { GathererComponent } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { builderWorkPhase } from '../../src/rendering/voxel/aoeVoxelBuilderWorkPose';
import { finalPickContact, finishingStroke } from '../../src/rendering/displayedWork';
import { asSchema2Blob, worldStateOf } from '../simulation/saveBlobTestUtils';

const seed = 'aoe2-prototype';
type Game = ReturnType<typeof createSimulationBridge>;

function opening() {
  const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
  const state = game.getEconomyState();
  const id = state.units.find((u) => u.owner === 1 && u.unitType === 'villager')!.id;
  const site = state.resources.find((r) => r.x === 5 && r.y === 12)!.id;
  game.selectEntityById(id);
  expect(game.issueContextCommandAtEntity(site)).toBe(true);
  return { game, id, site };
}

function advance(game: Game, tick: number) {
  while (game.world.tick < tick) expect(game.step(100).ticks).toBe(1);
}

function view(game: Game, id: number) {
  return game.getRenderState().entities.find((e) => e.id === id)!;
}

it('places one blow halfway to the first gold and lands the next on the credit, even across a reload', () => {
  const { game, id } = opening();
  advance(game, 95);
  const first = view(game, id);
  expect(first.mining).toMatchObject({ tick: 95, progress: 13, cycle: 26, rate: 1 });
  expect(builderWorkPhase(9500, 1, first)).toBe(0.5);
  expect(builderWorkPhase(9550, 2, first)).toBeCloseTo(13.5 / 26);
  advance(game, 104);
  const blob = JSON.parse(JSON.stringify(game.saveGame()));
  expect(JSON.stringify(blob)).not.toContain('"mining":{');
  const loaded = createSimulationBridge(seed, { savedGame: blob });
  expect(view(loaded, id).mining).toEqual(view(game, id).mining);
  for (const b of [game, loaded]) {
    const phase = () => builderWorkPhase(b.world.tick * 100, 1, view(b, id));
    expect(phase()).toBeCloseTo(22 / 26);
    b.setPaused(true);
    b.step(900);
    expect(phase()).toBeCloseTo(22 / 26);
    b.setPaused(false);
    advance(b, 107);
    expect(phase()).toBeCloseTo(25 / 26);
    advance(b, 108);
    expect(phase()).toBe(0);
    expect(b.world.getComponent<GathererComponent>(id, 'gatherer')!.carriedAmount).toBe(1);
  }
});

function presented() {
  const { game, id, site } = opening();
  const smoother = createDisplayedPositionSmoother();
  const adapter = new AoeVoxelAdapter({ models: true });
  const read = (tick: number, alpha: number) => {
    advance(game, tick);
    const shown = smoother.apply([view(game, site), view(game, id)], tick, alpha);
    adapter.createSnapshot(shown, (tick + alpha) * 100);
    const actor = adapter.modelFrame()!.entities.find((e) => e.entity.id === id)!;
    return {
      x: shown[1]!.x, y: shown[1]!.y, paid: finalPickContact(shown[1]!),
      verb: actor.entity.activeVerb ?? finishingStroke(shown[1]!),
      haul: actor.entity.haul,
      phase: actor.animationState!.workPhase,
    };
  };
  return { game, id, read };
}

it('poses the tenth contact during the one-tick handoff and then carries the full load', () => {
  const { game, id, read } = presented();
  expect(read(341, 0.5).phase).toBeCloseTo(25.5 / 26);
  expect(read(342, 0)).toMatchObject({ verb: 'mining', phase: 0 });
  expect(read(342, 0.75)).toMatchObject({ verb: 'mining', phase: 0 });
  expect(read(343, 0)).toMatchObject({ verb: undefined, haul: 'gold' });
  expect(view(game, id).mining).toBeUndefined();
});

it.each([2, 3, 4, 5, 6])('holds contact over a gap of %i ticks only within the live frame limit', gap => {
  const { read } = presented();
  const prior = read(342 - gap, .05);
  const last = read(342, .05);
  if (gap <= 5) {
    expect(last).toMatchObject({ x: prior.x, y: prior.y, paid: true, verb: 'mining', phase: 0 });
    expect(read(342, .8).paid).toBe(true);
  } else {
    expect(last).toMatchObject({ paid: false, verb: undefined });
  }
  expect(read(343, 0)).toMatchObject({ paid: false, verb: undefined, haul: 'gold' });
});

it('stops short of credit when the player sends a partial load home on the previous tick', () => {
  const { game, id, read } = presented();
  read(131, 0);
  read(132, 0);
  const before = read(133, .25);
  expect(game.issueDropOffResources()).toBe(true);
  const next = read(134, 0);
  expect(next.paid).toBe(false);
  expect(next.phase).toEqual(before.phase);
  expect(game.world.getComponent<GathererComponent>(id, 'gatherer')!.carriedAmount).toBe(1);
  expect(read(135, 0)).toMatchObject({ paid: false, verb: undefined, haul: 'gold' });
});

it('keeps the remainder of a faster cycle and strikes on each whole tick that yields gold', () => {
  const { game, id } = opening();
  advance(game, 1);
  const blob = asSchema2Blob(JSON.parse(JSON.stringify(game.saveGame())));
  worldStateOf(blob)[researchedTechnologiesCodec.slot] = [[1, ['gold-mining', 'gold-shaft-mining']]];
  const faster = createSimulationBridge(seed, { savedGame: blob, renderProjection: 'on-read' });
  const rate = 1.15 ** 2;
  for (let count = 1; count <= 4; count++) {
    const steps = Math.ceil((count * 26) / rate);
    const tick = 82 + steps;
    advance(faster, tick - 1);
    expect(builderWorkPhase((tick - 0.1) * 100, 0, view(faster, id))).toBeGreaterThan(0.95);
    advance(faster, tick);
    const worker = view(faster, id);
    expect(worker.mining?.rate).toBeCloseTo(rate);
    expect(worker.mining?.progress).toBeCloseTo(steps * rate - 26 * count);
    expect(faster.world.getComponent<GathererComponent>(id, 'gatherer')!.carriedAmount).toBe(count);
    expect(builderWorkPhase(tick * 100, 0, worker)).toBe(0);
  }
});
