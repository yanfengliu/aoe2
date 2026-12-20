// A drop-off facing a one-tile bend. Two streams going to and from
// the Town Center keep contesting the corner while the line coming
// around the Barracks waits. The side line is outside their cycle.
import { World, type Position } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import { BridgeStateAccessor } from '../../src/game/simulation/bridge/bridgeStateAccessor';
import { unitCommandsCodec } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createMovementTrafficOps } from '../../src/game/simulation/bridge/movementTrafficOps';
import type { GameCommands, GameComponents, GameEvents } from '../../src/game/simulation/bridge/pureHelpers';

function corner(reverse: boolean, { legacyReplay = false, pause = false, streamStarts = 10 } = {}) {
  const world = new World<GameEvents, GameCommands, GameComponents>({
    gridWidth: 8, gridHeight: 8, seed: 'drop-off-bend', tps: 10,
  });
  world.registerComponent('position');
  world.registerComponent('unit');
  world.registerComponent('unitTransform');
  world.registerComponent('gatherer');
  const accessor = new BridgeStateAccessor(() => world);
  function worker(x: number, y: number, target: Position, from: number) {
    const id = world.createEntity();
    world.setPosition(id, { x, y });
    world.addComponent(id, 'unit', { owner: 1, unitType: 'villager' });
    world.addComponent(id, 'unitTransform', { fineX: x * 4 + 2, fineY: y * 4 + 2 });
    accessor.mutate(unitCommandsCodec, commands => { commands.set(id, { type: 'move', target }); });
    return { id, target, from };
  }
  const bend = { x: 3, y: 3 };
  const north = worker(3, 3, { x: 3, y: 2 }, streamStarts);
  const south = worker(3, 2, bend, streamStarts);
  const first = worker(4, 3, bend, 2);
  const second = worker(4, 3, bend, 2);
  // Waiting longest, but still behind the front two.
  const last = worker(5, 3, { x: 4, y: 3 }, 0);
  const order = [north, south, first, second, last];
  if (reverse) order.reverse();
  const lane = new Set(['3,1', '3,2', '3,3', '4,3', '5,3']);
  const { resolveMovementTraffic } = createMovementTrafficOps({
    world, accessor, legacyReplay,
    isCellPassableForUnit: (_id, x, y) => lane.has(`${x},${y}`),
  });
  const turns = new Map<number, number[]>();
  for (let tick = 0; tick <= 755; tick++) {
    const admitted: number[] = [];
    // Hold all positions to model a crossing that immediately fills
    // again. Measure the real clock and votes on either side of 750.
    world.runMaintenance(() => {
      for (const entry of order) {
        if (tick < entry.from || (pause && tick === 751 && entry === first)) continue;
        if (resolveMovementTraffic(entry.id, entry.target).kind === 'proceed') admitted.push(entry.id);
      }
    });
    if (tick >= 750) turns.set(tick, admitted);
    world.step();
  }
  return { turns, north: north.id, first: first.id, second: second.id };
}

describe('a constantly replenished drop-off at a bend', () => {
  it.each([false, true])('admits just the oldest front worker after 750 ticks, reverse = %s', reverse => {
    const { turns, north, first } = corner(reverse);
    expect(turns.get(752)).toEqual([north]);
    expect(turns.get(753)).toEqual([first]);
    expect(turns.get(754)).toEqual([first]);
  });

  it('keeps priority with the main stream when it has waited longer', () => {
    const { turns, north } = corner(true, { streamStarts: 0 });
    expect(turns.get(753)).toEqual([north]);
  });

  it('preserves the previous independent decisions in historical recordings', () => {
    const { turns, north, first, second } = corner(false, { legacyReplay: true });
    expect(turns.get(753)).toEqual(expect.arrayContaining([north, first, second]));
  });

  it('loses the claim after a break in movement', () => {
    const { turns, second } = corner(false, { pause: true });
    expect(turns.get(753)).toEqual([second]);
  });
});
