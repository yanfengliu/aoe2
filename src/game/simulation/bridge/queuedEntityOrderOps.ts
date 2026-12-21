// SHIFT-QUEUED ENTITY ORDERS (spec §9.3, v0.3.141) — the entity half of the
// waypoint chain. v0.3.125/126 chained ground legs (on the move command) and
// construction sites (on the build command); this chains CONTEXT orders
// across command types: gather after gather, kill after kill, repair after
// walk. The chain lives per unit in its own serialized codec (refs are
// generation-safe). A plain order replaces it. Run the same context check
// a live click uses, after skipping finished or cancelled construction.
//
// Completion detection: the generic watcher below fires the next order for
// any unit whose whole order stack emptied (attack target dead, move arrived,
// repair done). For VILLAGERS the load-bearing piece is the explicit-flag
// drop at every target-ended path in the economy system — with the flag down
// the same-type auto-rotate stands down, the villager idles, and this
// watcher (pinned to run before the economy system) fires the chain next
// tick; the economy system's own idle-time pops are a second line only.

import type { EntityRef, Position } from 'civ-engine';

import type { GameWorld } from './pureHelpers';
import { currentEntityId } from './pureHelpers';
import type { BridgeStateAccessor } from './bridgeStateAccessor';
import {
  garrisonedUnitToBuildingCodec,
  monkTasksCodec,
  queuedEntityOrdersCodec,
  unitCommandsCodec,
} from './bridgeStateSerialize';
import { canFinishSite, canFollowOrder, hasActiveOrder, QUEUED_ENTITY_ORDER_CAP } from './queuedOrderRules';
import type { QueuedOrder } from './sharedTypes';
import type { GathererComponent, UnitComponent } from '../types';

// A click storm cannot grow an unbounded save field (the v0.3.125 rule).
export { QUEUED_ENTITY_ORDER_CAP } from './queuedOrderRules';

export interface QueuedEntityOrderOps {
  /** True while the unit is executing anything a queued order should wait on. */
  unitHasActiveOrder(unitId: number): boolean;
  /** Whether a chain is waiting on this unit. */
  hasQueuedEntityOrders(unitId: number, endingId?: number): boolean;
  /** Append to the unit's chain (silently full at the cap). */
  appendQueuedEntityOrder(unitId: number, targetEntityId: number, garrison: boolean, forceAttack: boolean): void;
  /** A ground stop after a task or a mixed chain goes at the tail. */
  appendAfterWork(unitId: number, point: Position): boolean;
  /** A plain order replaces the whole chain, as in AoE2. */
  wipeQueuedEntityOrders(unitId: number): void;
  /** Fire the next surviving entry; false when none routes. */
  popQueuedEntityOrder(unitId: number): boolean;
}

export function createQueuedEntityOrderOps(deps: {
  legacyReplay: boolean;
  world: GameWorld;
  accessor: BridgeStateAccessor;
  setUnitMoveCommandDirect: (id: number, point: Position) => boolean;
  getEntityRef: (id: number) => EntityRef | null;
  routeUnitContextAtEntityCommandDirect: (
    unitId: number,
    targetEntityId: number,
    allowGarrison: boolean,
    forceAttack?: boolean,
  ) => boolean;
}): QueuedEntityOrderOps {
  const { world, accessor, getEntityRef, routeUnitContextAtEntityCommandDirect } = deps;

  function unitHasActiveOrder(unitId: number): boolean {
    return hasActiveOrder(world, accessor, unitId, deps.legacyReplay);
  }

  function survives(id: number, next: QueuedOrder, endingId?: number): boolean {
    return deps.legacyReplay || canFollowOrder(world, accessor, id, next, endingId);
  }

  // A deleted target cannot take the next turn, suppress work nearby
  // or use up a space when another order is appended.
  function hasQueuedEntityOrders(unitId: number, endingId?: number): boolean {
    return accessor.get(queuedEntityOrdersCodec).get(unitId)?.some(order => survives(unitId, order, endingId)) ?? false;
  }

  function appendQueuedEntityOrder(
    unitId: number,
    targetEntityId: number,
    garrison: boolean,
    forceAttack: boolean,
  ): void {
    const ref = getEntityRef(targetEntityId);
    if (ref === null) return;
    // Keep the original construction intent, just like Shift placement.
    // Someone else can finish or capture the site before our turn.
    if (!deps.legacyReplay && canFinishSite(world, accessor, unitId, ref)) {
      append(unitId, { target: ref, garrison, forceAttack, build: true });
    } else {
      // Do not turn a queued repair or pickup into an attack after conversion.
      const host = world.getComponent(targetEntityId, 'unit');
      const own = !deps.legacyReplay && host && host.owner === world.getComponent(unitId, 'unit')?.owner;
      append(unitId, { target: ref, garrison, forceAttack, ...(own && { ownUnit: true as const }) });
    }
  }

  function appendAfterWork(unitId: number, point: Position): boolean {
    // From a shared edge the previous order can put the unit inside
    // immediately. Its first Shift stop must still wait for release.
    if (!hasQueuedEntityOrders(unitId) && !accessor.get(garrisonedUnitToBuildingCodec).has(unitId)) {
      const command = accessor.get(unitCommandsCodec).get(unitId);
      const job = world.getComponent<GathererComponent>(unitId, 'gatherer');
      // A move behind any finishing task waits for that task. A pure
      // walk has its own waypoints. Trade and ground fire do not finish.
      if (command) {
        // Each transport leg may name a shore, so route the next click
        // on arrival instead of copying a land cell into a water walk.
        if (command.type === 'move') {
          if (deps.legacyReplay || world.getComponent(unitId, 'unit')?.unitType !== 'transport-ship') return false;
        } else if (command.type === 'attack-ground' || command.type === 'trade') return false;
      } else if ((!job || job.task === 'idle') && !accessor.get(monkTasksCodec).has(unitId)) return false;
    }
    append(unitId, { move: { x: point.x, y: point.y } });
    return true;
  }

  function append(unitId: number, next: QueuedOrder): void {
    accessor.mutate(queuedEntityOrdersCodec, (map) => {
      const chain = map.get(unitId)?.filter(order => survives(unitId, order)) ?? [];
      if (chain.length >= QUEUED_ENTITY_ORDER_CAP) return;
      chain.push(next);
      map.set(unitId, chain);
    });
  }

  function wipeQueuedEntityOrders(unitId: number): void {
    const map = accessor.get(queuedEntityOrdersCodec);
    if (map.delete(unitId)) accessor.markDirty(queuedEntityOrdersCodec);
  }

  function popQueuedEntityOrder(unitId: number): boolean {
    const map = accessor.get(queuedEntityOrdersCodec);
    const chain = map.get(unitId);
    if (!chain || chain.length === 0) {
      if (chain) { map.delete(unitId); accessor.markDirty(queuedEntityOrdersCodec); }
      return false;
    }
    while (chain.length > 0) {
      const next = chain.shift()!;
      accessor.markDirty(queuedEntityOrdersCodec);
      // A gather point can have ground stops before or after a resource.
      // Use the same order watcher, so a new player order clears both.
      if ('move' in next) {
        if (!deps.setUnitMoveCommandDirect(unitId, next.move)) continue;
        if (chain.length === 0) map.delete(unitId);
        return true;
      }
      if ((next.build || next.ownUnit) && !survives(unitId, next)) continue;
      const targetId = currentEntityId(world, next.target);
      if (targetId === null) continue; // the target died before its turn
      if (routeUnitContextAtEntityCommandDirect(unitId, targetId, next.garrison, next.forceAttack)) {
        if (chain.length === 0) map.delete(unitId);
        return true;
      }
    }
    map.delete(unitId);
    accessor.markDirty(queuedEntityOrdersCodec);
    return false;
  }

  // The generic completion watcher: any unit whose whole order stack emptied
  // this tick fires its next queued entry before auto-aggression can see it
  // idle (intentions land next tick; this runs after command processing).
  // Villager gather idles are ALSO handled in-pass by the economy system —
  // this system is their fallback and clears the chains of dead units.
  world.registerSystem({
    name: 'prototypeQueuedEntityOrders',
    phase: 'update',
    after: ['prototypePlayerCommands'],
    execute() {
      const map = accessor.get(queuedEntityOrdersCodec);
      if (map.size === 0) return;
      for (const unitId of [...map.keys()]) {
        const unit = world.getComponent<UnitComponent>(unitId, 'unit');
        if (!unit || !world.isAlive(unitId)) {
          map.delete(unitId);
          accessor.markDirty(queuedEntityOrdersCodec);
          continue;
        }
        if (unitHasActiveOrder(unitId)) continue;
        popQueuedEntityOrder(unitId);
      }
    },
  });

  return {
    unitHasActiveOrder,
    hasQueuedEntityOrders,
    appendQueuedEntityOrder,
    appendAfterWork,
    wipeQueuedEntityOrders,
    popQueuedEntityOrder,
  };
}
