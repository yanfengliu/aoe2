import type { Position } from 'civ-engine';
import { architectureStyleFor } from '../architectureStyles';
import { COLLAPSE_TICKS, type ProjectedBuildingLossView } from '../renderViewTypes';
import type { BuildingComponent, ProjectedEntityView, RenderableComponent } from '../types';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  buildingHealthStatesCodec, constructionStatesCodec, playerCivilizationsCodec, populationCodec,
} from './bridgeStateSerialize';
import { completedBuildingVariant } from './constructionHealth';
import { isCellSeen, isFootprintSeen, readSightOwners } from './humanSight';
import type { GameWorld } from './pureHelpers';
import { isConstructionStarted } from './unstartedFoundations';

export interface FinalHit {
  previousHp: number;
  origin: Position;
}

export interface BuildingLoss extends ProjectedBuildingLossView {
  /** At the impact tick, who saw the lot and could they also see the attacker? */
  witnesses: Map<number, boolean>;
}

type Sight = Parameters<typeof isFootprintSeen>[0];

// Only combat can supply a final hit. Capture the structure before its
// components, construction ledger and sight sources leave the world.
export function recordBuildingLoss(
  losses: BuildingLoss[], world: GameWorld, accessor: BridgeStateAccessor,
  visibility: Sight, id: number, building: BuildingComponent, hit: FinalHit,
): void {
  const health = accessor.get(buildingHealthStatesCodec).get(id);
  const site = accessor.get(constructionStatesCodec).get(id);
  if (!health || health.currentHp > 0 || hit.previousHp <= 0 || !isConstructionStarted(site)) return;
  if (building.buildingType === 'farm') return;
  const position = world.getComponent<Position>(id, 'position');
  const view = world.getComponent<RenderableComponent>(id, 'renderable');
  if (!position || !view) return;
  const { x, y } = position;
  const { owner, buildingType } = building;
  const { footprintWidth, footprintHeight, tint, size } = view;
  const { previousHp: currentHp, origin } = hit;
  const { maxHp } = health;
  const unfinished = site && !site.isComplete;
  const last: ProjectedEntityView = {
    id, generation: world.getEntityGeneration(id), kind: 'building', layer: 'building', entityType: buildingType,
    owner, x, y, footprintWidth, footprintHeight, tint, size, currentHp, maxHp,
    isMemory: false, selected: false, architecture: architectureStyleFor(accessor.get(playerCivilizationsCodec).get(owner)),
    visualVariant: unfinished ? 'construction' : completedBuildingVariant({ currentHp, maxHp }),
    ...(unfinished && site.totalBuildTicks > 0
      ? { buildProgress: Math.min(1, site.buildProgressTicks / site.totalBuildTicks) } : {}),
  };
  const witnesses = new Map<number, boolean>();
  const dx = x + (footprintWidth - 1) / 2 - origin.x;
  const dy = y + (footprintHeight - 1) / 2 - origin.y;
  const length = Math.hypot(dx, dy);
  const push = length ? { x: Math.round(dx / length) || 0, y: Math.round(dy / length) || 0 } : undefined;
  const inMap = origin.x >= 0 && origin.y >= 0 && origin.x < world.grid.width && origin.y < world.grid.height;
  for (const player of accessor.get(populationCodec).keys()) {
    const sight = readSightOwners(accessor, player);
    if (player === owner || isFootprintSeen(visibility, sight, x, y, footprintWidth, footprintHeight)) {
      witnesses.set(player, inMap && isCellSeen(visibility, sight, Math.floor(origin.x), Math.floor(origin.y)));
    }
  }
  if (!witnesses.has(owner)) witnesses.set(owner, false);
  // The engine increments its public tick after all combat systems finish.
  const tick = world.tick + 1;
  while (losses.length && (tick - losses[0].tick >= COLLAPSE_TICKS || losses.length >= 64)) losses.shift();
  losses.push({ tick, building: last, witnesses, push });
}

export function witnessedLosses(
  losses: readonly BuildingLoss[], player: number, currentTick: number,
): ProjectedBuildingLossView[] | undefined {
  let result: ProjectedBuildingLossView[] | undefined;
  for (const { tick, building, push, witnesses } of losses) {
    if (tick > currentTick || currentTick - tick >= COLLAPSE_TICKS || !witnesses.has(player)) continue;
    (result ??= []).push({
      tick, building: { ...building }, ...(push && witnesses.get(player) ? { push: { ...push } } : {}),
    });
  }
  return result;
}
