import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { RenderState, UnitTransformComponent } from '../../src/game/simulation/types';

function start() {
  const game = createSimulationBridge('aoe2-prototype');
  const render = game.getRenderState();
  const unit = render.entities.find(e => e.owner === 1 && e.entityType === 'villager')!;
  const unitId = unit.id;
  const read = (view: RenderState = render) => game.getDebugSnapshot({ unitId, render: view }).unitTraffic;
  return { game, render, read, unit, unitId };
}

describe('selected-unit traffic readout', () => {
  it('is optional and reads the same nine cells as the pathfinder, without changing the match', () => {
    const { game, render, read, unitId } = start();
    const before = JSON.stringify(game.saveGame());
    expect(game.getDebugSnapshot()).not.toHaveProperty('unitTraffic');
    const traffic = read()!;
    expect(traffic).toMatchObject({ id: unitId, unitType: 'villager', attemptTicks: null });
    expect(traffic.cells).toHaveLength(9);
    const positions = game.getDebugSnapshot().coarseVsFine;
    const center = positions.find(row => row.id === unitId)!;
    expect(traffic.cells[4]).toMatchObject({ x: center.coarseX, y: center.coarseY, others: 0 });
    for (const [index, cell] of traffic.cells.entries()) {
      const x = center.coarseX + index % 3 - 1;
      const y = center.coarseY + Math.floor(index / 3) - 1;
      expect(cell).toMatchObject({ x, y, passable: game.isCellPassableForUnit(unitId, x, y) });
      expect(cell!.others).toBe(render.entities.filter(e => e.id !== unitId && e.kind === 'unit'
        && positions.some(row => row.id === e.id && row.coarseX === x && row.coarseY === y)).length);
    }
    expect(JSON.stringify(game.saveGame())).toBe(before);
  });

  it('rejects stale generations, memory, missing or foreign focus and mismatched frames', () => {
    const { read, unit, render, game } = start();
    const frame = render.frame!;
    expect(read()).toBeDefined();
    for (const replacement of [{ ...unit, isMemory: true }, { ...unit, generation: unit.generation! + 1 }]) {
      expect(read({ ...render, entities: [replacement] })).toBeUndefined();
    }
    expect(read({ ...render, entities: [] })).toBeUndefined();
    expect(read({ ...render, frame: null })).toBeUndefined();
    expect(read({ ...render, frame: { ...frame, playerId: 2 } })).toBeUndefined();
    expect(read({ ...render, frame: { ...frame, visibleCells: [] } })).toBeUndefined();
    game.step(100);
    expect(read()).toBeUndefined();
    expect(read(game.getRenderState())).toBeDefined();
  });

  it('reveals no data on explored-only cells and counts only live neighbours', () => {
    const { game, read, render, unitId, unit } = start();
    const frame = render.frame!;
    const { coarseX: x, coarseY: y } = game.getDebugSnapshot().coarseVsFine.find(row => row.id === unitId)!;
    const focusOnly = read({ ...render, frame: { ...frame, visibleCells: [y * frame.mapWidth + x] } })!;
    expect(focusOnly?.cells.filter(Boolean)).toHaveLength(1);
    expect(focusOnly.cells[4]).toMatchObject({ x, y, others: 0 });
    expect(read()!.cells.some(c => c && c.others > 0)).toBe(true);
    const masked = read({ ...render, entities: render.entities.map(e =>
      e !== unit && e.kind === 'unit' ? { ...e, isMemory: true } : e) })!;
    expect(masked.cells.every(c => c === null || c.others === 0)).toBe(true);
  });

  it('distinguishes channels from land and hides a known order beyond current sight', () => {
    const game = createSimulationBridge('fish-trap-blocks-fixture');
    const boat = game.getRenderState().entities.find(e => e.entityType === 'fishing-ship' && e.owner === 1)!;
    const unitId = boat.id;
    const point = game.getDebugSnapshot().coarseVsFine.find(row => row.id === unitId)!;
    const target = { x: point.coarseX + 3, y: point.coarseY };
    expect(game.world.submitWithResult('unit.move', { unitId, target }).accepted).toBe(true);
    game.step(100);
    const render = game.getRenderState();
    const frame = render.frame!;
    const known = game.getDebugSnapshot({ unitId, render }).unitTraffic!;
    expect(known?.target).toEqual(target);
    expect(known.cells[5]?.passable).toBe(true);
    expect(known.cells[1]?.passable).toBe(false);
    const visibleCells = frame.visibleCells.filter(key => key !== target.x + target.y * frame.mapWidth);
    const masked = game.getDebugSnapshot({ unitId, render: { ...render, frame: { ...frame, visibleCells } } });
    expect(masked.unitPaths.find(path => path.id === unitId)?.toX).toBe(target.x);
    expect(masked.unitTraffic?.target).toBeNull();
  });

  it('reports continuous movement attempts only while the unit is still trying', () => {
    const { game, unitId, read } = start();
    for (let i = 0; i < 8; i++) game.step(100);
    const tick = game.world.tick;
    const { x, y } = game.world.getComponent<{ x: number; y: number }>(unitId, 'position')!;
    const transform = game.world.getComponent<UnitTransformComponent>(unitId, 'unitTransform')!;
    const attempt = { ...transform, trafficProgressTick: tick - 6, trafficAttemptTick: tick,
      trafficProgressCellX: x, trafficProgressCellY: y };
    game.world.runMaintenance(() => game.world.setComponent(unitId, 'unitTransform', attempt));
    expect(read(game.getRenderState())?.attemptTicks).toBe(6);
    game.world.runMaintenance(() => game.world.setComponent(unitId, 'unitTransform', { ...attempt, trafficProgressCellX: x - 1 }));
    expect(read(game.getRenderState())?.attemptTicks).toBe(0);
    game.world.runMaintenance(() => game.world.setComponent(unitId, 'unitTransform', { ...attempt, trafficAttemptTick: tick - 2 }));
    expect(read(game.getRenderState())?.attemptTicks).toBeNull();
  });
});
