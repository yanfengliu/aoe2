import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { researchedTechnologiesCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import type { GathererComponent } from '../../src/game/simulation/types';
import { createDisplayedPositionSmoother } from '../../src/rendering/displayedPositionSmoother';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { builderWorkPhase } from '../../src/rendering/voxel/aoeVoxelBuilderWorkPose';
import { finishingStroke } from '../../src/rendering/displayedWork';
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

it('poses the tenth contact during the one-tick handoff and then carries the full load', () => {
  const { game, id, site } = opening();
  const smoother = createDisplayedPositionSmoother();
  const adapter = new AoeVoxelAdapter({ models: true });
  const read = (tick: number, alpha: number) => {
    advance(game, tick);
    const shown = smoother.apply([view(game, site), view(game, id)], tick, alpha);
    adapter.createSnapshot(shown, (tick + alpha) * 100);
    const actor = adapter.modelFrame()!.entities.find((e) => e.entity.id === id)!;
    return {
      verb: actor.entity.activeVerb ?? finishingStroke(shown[1]!),
      haul: actor.entity.haul,
      phase: actor.animationState!.workPhase,
    };
  };
  expect(read(341, 0.5).phase).toBeCloseTo(25.5 / 26);
  expect(read(342, 0)).toMatchObject({ verb: 'mining', phase: 0 });
  expect(read(342, 0.75)).toMatchObject({ verb: 'mining', phase: 0 });
  expect(read(343, 0)).toMatchObject({ verb: undefined, haul: 'gold' });
  expect(view(game, id).mining).toBeUndefined();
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
