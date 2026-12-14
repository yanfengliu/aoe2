import { SessionRecorder } from 'civ-engine';
import { describe, expect, it } from 'vitest';

import type { ReplayBundle } from '../../src/game/replay/ReplayController';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { inspect } from './replayInspectHelper';

function sample(bridge: ReturnType<typeof createSimulationBridge>) {
  const recorder = new SessionRecorder({ world: bridge.world });
  recorder.connect();
  bridge.step(100);
  recorder.disconnect();
  const recording = recorder.toBundle() as unknown as ReplayBundle;
  const result = inspect(recording, '--ticks', '0');
  expect(result.status).toBe(0);
  const rows = result.text.split('\n').filter(line => /^\s*0\s*\|/.test(line))
    .map(line => line.split('|').map(part => part.trim()));
  return { text: result.text, rows };
}

describe('the replay inspector uses the actual participants', () => {
  it('includes every seat of an eight-player match in order', () => {
    const bridge = createSimulationBridge('islands', { playerCount: 8 });
    const { rows, text } = sample(bridge);
    expect(rows.map(row => Number(row[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(text).not.toMatch(/--owners|LLM vs/);
  });

  it.each([true, false])('distinguishes troops at the town from allied visitors with teams=%s', allied => {
    const bridge = createSimulationBridge('aoe2-prototype', {
      playerCount: 4, teamsByOwner: allied ? new Map([[1, 1], [2, 1], [3, 2], [4, 2]]) : new Map(),
    });
    const { units, buildings } = bridge.getEconomyState();
    const base = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    for (const owner of [2, 3]) {
      const visitor = units.find(u => u.owner === owner && u.unitType !== 'villager')!;
      bridge.world.setPosition(visitor.id, { x: base.x + owner, y: base.y - 1 });
    }
    const { rows } = sample(bridge);
    expect(Number(rows[0]!.at(-1))).toBe(allied ? 1 : 2);
  });

  it('does not count transport, fishing and trade as army strength', () => {
    const bridge = createSimulationBridge('unit-showcase-fixture');
    const roster = bridge.getEconomyState().units.filter(u => u.owner === 1);
    const civilian = new Set(['villager', 'transport-ship', 'fishing-ship', 'trade-cog', 'trade-cart']);
    expect(roster.filter(u => civilian.has(u.unitType)).length).toBeGreaterThanOrEqual(5);
    const { rows } = sample(bridge);
    expect(Number(rows[0]![4])).toBe(roster.filter(u => !civilian.has(u.unitType)).length);
  });
});
