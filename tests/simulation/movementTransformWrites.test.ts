import { describe, expect, it, vi } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { UnitTransformComponent } from '../../src/game/simulation/types';

describe('movement bookkeeping in a running game', () => {
  it('publishes progress, intent and fractional movement together across turns and cell changes', () => {
    const bridge = createSimulationBridge('blocking-rules-fixture');
    const { world } = bridge;
    expect(bridge.selectEntityAtCell(6, 13)).toBe(true);
    const id = bridge.getSelectionState().selectedEntityIds[0]!;
    expect(bridge.issueMoveCommand(10, 13)).toBe(true);
    const changes = vi.spyOn(world, 'setComponent');
    const cells = new Set<string>();
    const headings = new Set<string>();
    let attempts = 0;
    let extraWrites = 0;
    try {
      for (let i = 0; i < 48; i++) {
        const tick = world.tick;
        changes.mockClear();
        bridge.step(100);
        const current = world.getComponent<UnitTransformComponent>(id, 'unitTransform')!;
        if (current.trafficAttemptTick !== tick) continue;
        const updates = changes.mock.calls.filter(([unit, key]) => unit === id && key === 'unitTransform');
        expect(updates.length).toBeGreaterThan(0);
        expect(updates.at(-1)?.[2]).toEqual(current);
        expect(current.trafficProgressTick).toBeDefined();
        expect(current.trafficIntentKey).toBeTruthy();
        expect(current.moveCarryHundredths).toBeDefined();
        cells.add(current.trafficProgressCellX + ',' + current.trafficProgressCellY);
        headings.add(current.trafficDirectionX + ',' + current.trafficDirectionY);
        attempts++;
        extraWrites += updates.length - 1;
      }
    } finally {
      changes.mockRestore();
    }
    expect(attempts).toBeGreaterThan(20);
    expect(cells.size).toBeGreaterThan(2);
    expect(headings.size).toBeGreaterThan(1);
    expect(extraWrites).toBe(0);
  });
});
