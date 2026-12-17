import type { BuildingType, RenderableComponent } from '../types';
import { createBuildingCombatState } from '../prototypeBuildingRules';
import { architectureStyleFor } from '../architectureStyles';
import { aiStatesCodec, lastSeenStaticCodec } from './bridgeStateSerialize';
import { isFootprintSeen, readSightOwners } from './humanSight';
import type { MemoryEntry } from './memoryTypes';
import type { GameWorld } from './pureHelpers';
import type { FogMemorySystemDeps } from './systems/fogMemorySystem';
import { visibleDefences } from './visibleDefences';

// An unrelated sighting can take the same positive ID while the old
// ground is still under fog. Keep that observation by its plot until
// the usual footprint check retires it. Negative keys cannot alias
// entities, and at most one old firing position fits on any plot.
export function recordSighting(
  memory: Map<number, MemoryEntry>, id: number, entry: MemoryEntry, width: number, computer: boolean,
): void {
  const old = memory.get(id);
  if (computer && old?.kind === 'building' && old.generation !== entry.generation
      && createBuildingCombatState(old.entityType as BuildingType)) {
    memory.set(-1 - old.position.x - old.position.y * width, old);
  }
  memory.set(id, entry);
}

// Human fog memory already covers every static object. For other computer
// seats retain only the firing positions they have actually observed, in
// the same per-player maps. Never use a hidden building's current owner,
// technology, health, generation or survival to decide the next route.
export function rememberDefences(
  world: GameWorld,
  deps: FogMemorySystemDeps,
  same: (old: MemoryEntry | undefined, current: MemoryEntry) => boolean,
): boolean {
  const { accessor, visibility, humanPlayerId } = deps;
  let changed = false;
  for (const owner of accessor.get(aiStatesCodec).keys()) {
    if (owner === humanPlayerId) continue;
    const sight = readSightOwners(accessor, owner);
    const visible = visibleDefences(world, owner, accessor, visibility, sight);
    let memory = accessor.get(lastSeenStaticCodec).get(owner);
    if (!memory && !visible.length) continue;
    memory ??= deps.getOrCreateMemoryMap(owner);
    for (const { id, owner: foe, anchor, buildingType } of visible) {
      const skin = world.getComponent<RenderableComponent>(id, 'renderable');
      if (!skin) continue;
      const observed: MemoryEntry = {
        kind: 'building', entityType: buildingType, owner: foe,
        generation: world.getEntityGeneration(id), position: { ...anchor },
        architecture: architectureStyleFor(deps.getCivilizationOf(foe)),
        footprintWidth: skin.footprintWidth, footprintHeight: skin.footprintHeight,
        tint: skin.tint, size: skin.size, visualVariant: skin.visualVariant,
      };
      if (same(memory.get(id), observed)) continue;
      recordSighting(memory, id, observed, visibility.width, true);
      changed = true;
    }
    for (const [id, entry] of memory) {
      if (entry.kind !== 'building' || visible.some(d => d.id === id)) continue;
      const { position, footprintWidth, footprintHeight } = entry;
      if (!isFootprintSeen(visibility, sight, position.x, position.y, footprintWidth, footprintHeight)) continue;
      memory.delete(id);
      changed = true;
    }
  }
  return changed;
}
