import { createOccupancyBindingDebugProbe, type Position } from 'civ-engine';
import type { DebugFocus, UnitTrafficSample } from '../renderViewTypes';
import type { SimulationDebugSnapshot, UnitComponent, UnitTransformComponent } from '../types';
import type { WorldOccupancy } from '../worldOccupancy';
import type { GameWorld } from './pureHelpers';
import { trafficProgressClock } from './movementTrafficElection';

export interface TrafficDebugSource {
  world: GameWorld;
  worldOccupancy: WorldOccupancy;
  isCellPassableForUnit(unitId: number, x: number, y: number): boolean;
}

/** One selected unit as seen from the active live or replay perspective.
 * Query the merged occupancy, including overflow units. A claim need not
 * block movement (farms, gates), so ask the real pathfinder predicate. */
export function sampleUnitTraffic(
  source: TrafficDebugSource,
  { unitId, render }: DebugFocus,
  paths: SimulationDebugSnapshot['unitPaths'],
): UnitTrafficSample | undefined {
  const { world, worldOccupancy } = source;
  const { width, height } = world.grid;
  const frame = render.frame;
  if (!frame || render.tick !== world.tick || frame.tick !== world.tick
    || frame.mapWidth !== width || frame.mapHeight !== height) return;
  const unit = world.getComponent<UnitComponent>(unitId, 'unit');
  const position = world.getComponent<Position>(unitId, 'position');
  const transform = world.getComponent<UnitTransformComponent>(unitId, 'unitTransform');
  if (!unit || unit.owner !== frame.playerId || !position || !transform) return;

  const drawn = new Set<number>();
  for (const entity of render.entities) {
    if (entity.kind !== 'unit' || entity.isMemory) continue;
    if (entity.id === unitId && (entity.owner !== unit.owner || entity.entityType !== unit.unitType)) return;
    if (entity.generation === world.getEntityGeneration(entity.id)) drawn.add(entity.id);
  }
  if (!drawn.has(unitId)) return;
  const visible = new Set(frame.visibleCells);
  const seen = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height && visible.has(y * width + x);
  if (!seen(position.x, position.y)) return;

  const x = Math.max(0, position.x - 1);
  const y = Math.max(0, position.y - 1);
  const region = {
    x, y,
    width: Math.min(width, position.x + 2) - x,
    height: Math.min(height, position.y + 2) - y,
  };
  const probe = createOccupancyBindingDebugProbe('unit-traffic', {
    width, height, version: worldOccupancy.structuralRevision(),
    getCellStatus(cx, cy) {
      // Never ask about a cell the observer cannot see. Mask even overflow
      // claims before the probe counts them against its retention limit.
      if (!seen(cx, cy)) {
        return { position: { x: cx, y: cy }, blocked: false, freeSubcellSlots: 0, blockedBy: [], crowdedBy: [] };
      }
      const status = worldOccupancy.getCellStatus(cx, cy, unitId);
      return { ...status, blockedBy: [], crowdedBy: status.crowdedBy.filter(c => c.entity !== null && drawn.has(c.entity)) };
    },
  }, { region, maxCells: 9, maxClaims: 144 });
  const cells: UnitTrafficSample['cells'] = Array(9).fill(null);
  for (const cell of probe.capture().cells) {
    const { x: cx, y: cy } = cell.position;
    if (!seen(cx, cy)) continue;
    const index = (cy - position.y + 1) * 3 + cx - position.x + 1;
    cells[index] = {
      x: cx, y: cy, passable: source.isCellPassableForUnit(unitId, cx, cy),
      others: cell.crowdedBy.length + cell.omittedClaims,
    };
  }
  const path = paths.find(row => row.id === unitId);
  const progress = trafficProgressClock(transform, position, world.tick);
  return {
    id: unitId, unitType: unit.unitType, cells,
    target: path && seen(path.toX, path.toY) ? { x: path.toX, y: path.toY } : null,
    attemptTicks: transform.trafficAttemptTick === world.tick && progress !== undefined
      ? world.tick - progress : null,
  };
}
