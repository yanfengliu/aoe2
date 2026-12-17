// Fog memory ops. Reads / writes the per-player last-seen snapshot side map
// keyed by playerId, then entity or displaced sighting (rememberDefences.ts).
// Phase 2D moved the side map
// onto `world.state.aoe2.lastSeenStatic` via accessor + codec; the factory
// now closes over a BridgeStateAccessor and the get-or-create helper goes
// through `accessor.mutate` so the dirty bit fires on every tick that
// writes to fog memory.

import type { VisibilityMap } from 'civ-engine';

import type { MemoryEntry } from './memoryTypes';
import type { BuildingComponent, ProjectedEntityView } from '../types';
import type { GameWorld } from './pureHelpers';
import { isUnstartedFoundation } from './unstartedFoundations';
import { isFootprintKnown, isFootprintSeen, readSightOwners } from './humanSight';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import { lastSeenStaticCodec } from './bridgeStateSerialize';

/** Whether an entity id is live on the list being built. A set answers it, and so does anything that can say
 *  `has`: the render state asks without gathering every terrain cell's id on every tick (work 150 M2b). */
export interface EntityIdLookup {
  has(id: number): boolean;
}

export interface FogMemoryOps {
  // Return (creating if missing) the per-player memory map. Reading it does
  // NOT mark `lastSeenStatic` dirty — creating a missing inner map does,
  // because that IS a change. A caller that mutates the returned Map must
  // call `noteMemoryChanged()`, or the write will not be persisted.
  //
  // It used to mark dirty up front, on the reasoning that the caller mutates
  // the returned Map in place where the accessor cannot see it. That was safe
  // and very expensive: the codec re-serialises the WHOLE nested map into
  // every tick it is dirty, and the only per-tick caller marked it on every
  // tick whether or not anything changed. Measured 2026-09-02 on the corpus's
  // 13,000-tick boot-map run: `aoe2.lastSeenStatic` was 358 MB of a 537 MB
  // replay bundle, which is past V8's ~537 MB string ceiling — the corpus gate
  // died on `RangeError: Invalid string length` in JSON.stringify.
  getOrCreateMemoryMap(playerId: number): Map<number, MemoryEntry>;
  // Announce an in-place write to a Map handed out above.
  noteMemoryChanged(): void;
  // Build `ProjectedEntityView` entries for every memory record whose
  // position is explored-but-not-visible, deduped against any live entity
  // the renderer is already drawing for the same entity id. Returned views
  // carry `isMemory: true` for the default (non-visible) case; entries whose
  // cells happen to be visible again get `isMemory: false` so the scene can
  // render them as a live (non-memory) projection.
  //
  // It also decides where the player may build: the placement reads it, with
  // no live ids, as what the frame draws from memory over unexplored ground
  // (placementKnowledge.ts, work 122). So a filter added here moves that rule
  // too, and a filter that is about presentation alone belongs in the
  // renderer, not here.
  getFogMemoryEntities(liveEntityIds: EntityIdLookup): ProjectedEntityView[];
  // Cheap pre-check used by `getRenderState` to short-circuit the merge
  // logic when the human player has no fog memory (e.g. immediately after
  // world bootstrap, or in unit tests that never let the visibility system
  // run). Avoids the `getFogMemoryEntities` call and the dedupe Set
  // allocation in the common case.
  getHumanFogMemorySize(): number;
}

export interface FogMemoryDeps {
  /** Read only to keep another player's unstarted foundation off the map. */
  world: GameWorld;
  // Phase 2D: lastSeenStatic migrated to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
  humanPlayerId: number;
  visibility: VisibilityMap;
}

export function createFogMemoryOps(deps: FogMemoryDeps): FogMemoryOps {
  const { world, accessor, humanPlayerId, visibility } = deps;

  // Another player's foundation nobody has started building, an enemy's or an
  // ally's, is never drawn from memory (work 121). The fog-memory pass stops
  // recording one; this keeps an older save's entry off the map between the
  // load and that pass's first run.
  const isRememberedUnstartedFoundation = (entityId: number, generation: number): boolean => {
    if (!world.isCurrent({ id: entityId, generation })) return false;
    const building = world.getComponent<BuildingComponent>(entityId, 'building');
    return building !== undefined && building.owner !== humanPlayerId && isUnstartedFoundation(accessor, entityId);
  };

  function getOrCreateMemoryMap(playerId: number): Map<number, MemoryEntry> {
    const existing = accessor.get(lastSeenStaticCodec).get(playerId);
    if (existing) return existing;
    let created: Map<number, MemoryEntry> | undefined;
    accessor.mutate(lastSeenStaticCodec, (outer) => {
      created = new Map<number, MemoryEntry>();
      outer.set(playerId, created);
    });
    return created!;
  }

  function noteMemoryChanged(): void {
    accessor.markDirty(lastSeenStaticCodec);
  }

  function getFogMemoryEntities(liveEntityIds: EntityIdLookup): ProjectedEntityView[] {
    const humanMemory = accessor.get(lastSeenStaticCodec).get(humanPlayerId);
    if (!humanMemory || humanMemory.size === 0) {
      return [];
    }

    // Explored / visible through the human's SIGHT — its allies' eyes too —
    // exactly as the live filter in renderStateOps asks it (humanSight.ts).
    const sight = readSightOwners(accessor, humanPlayerId);
    const memoryViews: ProjectedEntityView[] = [];
    for (const [entityId, entry] of humanMemory) {
      if (liveEntityIds.has(entityId)) {
        continue;
      }
      if (isRememberedUnstartedFoundation(entityId, entry.generation)) {
        continue;
      }
      // Iter-3 V3-1: surface a memory entry as long as ANY cell of its
      // footprint is explored / visible. The prior anchor-only check
      // hid memory entries for partially-explored multi-cell buildings
      // (the iter-2 M2-1 sibling at the projection layer).
      const isExplored = isFootprintKnown(
        visibility,
        sight,
        entry.position.x,
        entry.position.y,
        entry.footprintWidth,
        entry.footprintHeight,
      );
      if (!isExplored) {
        continue;
      }
      const isVisible = isFootprintSeen(
        visibility,
        sight,
        entry.position.x,
        entry.position.y,
        entry.footprintWidth,
        entry.footprintHeight,
      );
      // If the entity is currently visible and the live projector is not emitting it
      // (e.g. it was static and never visible at renderAdapter connect time, so the
      // initial snapshot skipped it), surface it from memory as a live (non-memory)
      // projection so the player sees it. When the entity's visibility changes later,
      // memory still carries the most recent snapshot.
      memoryViews.push({
        id: entityId,
        generation: entry.generation,
        kind: entry.kind,
        layer: entry.kind,
        entityType: entry.entityType,
        owner: entry.owner,
        x: entry.position.x,
        y: entry.position.y,
        elevation: 0,
        tint: entry.tint,
        size: entry.size,
        footprintWidth: entry.footprintWidth,
        footprintHeight: entry.footprintHeight,
        visualVariant: entry.visualVariant,
        ...(entry.architecture ? { architecture: entry.architecture } : {}),
        selected: false,
        currentHp: null,
        maxHp: null,
        isMemory: !isVisible,
      });
    }
    return memoryViews;
  }

  function getHumanFogMemorySize(): number {
    return accessor.get(lastSeenStaticCodec).get(humanPlayerId)?.size ?? 0;
  }

  return {
    getOrCreateMemoryMap,
    noteMemoryChanged,
    getFogMemoryEntities,
    getHumanFogMemorySize,
  };
}
