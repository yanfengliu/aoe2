import { describe, expect, it, vi } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { createVoxelSelectionController } from '../../src/input/voxelSelectionController';

describe('commands through the mounted carrier', () => {
  it.each(['proxy', 'proxy and base', 'ground'])('can retrieve a relic where the Missionary overlaps its foot (%s)', layer => {
    const bridge = createSimulationBridge('missionary-carried-relic-fixture', { renderProjection: 'on-read' });
    const { units, resources } = bridge.getEconomyState();
    const rider = units.find(u => u.unitType === 'missionary')!;
    const relic = resources.find(r => r.resourceType === 'relic')!;
    const ally = units.find(u => u.unitType === 'villager')!;
    expect(bridge.selectEntityById(rider.id)).toBe(true);
    expect(bridge.issueContextCommandAtEntity(relic.id)).toBe(true);
    bridge.step(100);
    expect(bridge.issueDropRelic()).toBe(true);
    bridge.step(100);
    const displayed = bridge.getRenderState().entities;
    const byId = (id: number) => displayed.find(e => e.id === id)!;
    const object = byId(relic.id);
    const hits = layer === 'ground' ? [] : layer === 'proxy' ? [byId(rider.id)] : [byId(rider.id), object];
    const controller = createVoxelSelectionController({
      isActive: () => true, getBridge: () => bridge, getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => hits, getViewIsoBounds: () => ({ minX: -2048, minY: -512, maxX: 2048, maxY: 2048 }),
      getDrawnPolygons: () => new Map(),
    });
    const route = vi.spyOn(bridge, 'issueContextCommandAtEntity');
    const x = object.x + 0.5, y = object.y + 0.5;
    expect(controller.issueContextCommandAtWorldPosition(x, y, 0, 0)).toBe(true);
    expect(route.mock.calls.at(-1)?.[0]).toBe(relic.id);
    hits.splice(0, hits.length, byId(ally.id), object);
    // A click on a different friendly unit is still the healing route.
    controller.issueContextCommandAtWorldPosition(x, y, 0, 0);
    expect(route.mock.calls.at(-1)?.[0]).toBe(ally.id);
    hits.unshift(byId(rider.id));
    controller.issueContextCommandAtWorldPosition(x, y, 0, 0);
    expect(route.mock.calls.at(-1)?.[0]).toBe(ally.id);
  });
});
