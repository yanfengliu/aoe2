import { standingTree } from '../treeFelling';
import { architectureStyleFor } from '../architectureStyles';
import {
  VisibilityMap,
  type Position,
  type RenderProjector,
} from 'civ-engine';

import { LayeredVisibilityMap } from './layeredVisibilityMap';
import { resourceTint } from '../prototypeEconomyRules';
import { isCellSeen, isFootprintSeen, isWitnessedBySight } from './humanSight';
import {
  distanceSquared,
  projectUnitTransformCoordinate,
  toCellIndex,
  type GameCommands,
  type GameEvents,
  type GameWorld,
} from './pureHelpers';
import type {
  BuildingComponent,
  GathererComponent,
  ProjectedEntityView,
  ProjectedFrameView,
  ProjectedUnitAttackView,
  ProjectedUnitDeathView,
  RenderableComponent,
  ResourceComponent,
  TerrainComponent,
  UnitComponent,
  UnitTransformComponent,
} from '../types';
import { completedBuildingVariant } from './constructionHealth';
import { visibleProjectiles } from './projectileProjection';
import type { ProjectileState } from './projectileTypes';
import {
  ATTACK_FEED_TICKS,
  indexVisibleUnitAttackAnimations,
  unitAttackKey,
  visibleUnitAttacks,
} from './unitAttackAnimationFeed';

export { ATTACK_FEED_TICKS, visibleUnitAttacks };

export const SHEEP_VISION_RADIUS = 4;
export const MAX_HERDABLE_CLAIM_RADIUS = 6;

// How many ticks a unit death stays on the projected frame's death feed
// (v0.1.129 death feedback). Long enough that the render layer cannot miss it
// across a snapshot rebuild, short enough that a loaded/scrubbed world does
// not replay stale corpses.
export const DEATH_FEED_TICKS = 10;

// Pure fog/age filter for the death feed: a death is surfaced to a player
// only while it is fresh (within DEATH_FEED_TICKS of the current tick) AND
// that player WITNESSED it — i.e. could see the cell at the moment of death,
// captured in `witnessedBy` when the death was recorded. Gating on at-death
// visibility (not current visibility) is what makes the cue fog-correct in
// both directions: a kill in your fog never leaks when you later uncover the
// cell, and your own lone unit's death still shows even though losing it
// re-fogs the cell that same tick.
// `sight` is the viewer and every owner it shares vision with (`humanSight.ts`):
// a death an ally witnessed is one the viewer saw through that ally's eyes. It
// takes the whole list, never one owner, so passing a lone player id does not
// typecheck (register 2026-09-24).
export function visibleUnitDeaths(
  deaths: readonly ProjectedUnitDeathView[],
  currentTick: number,
  sight: readonly number[],
): ProjectedUnitDeathView[] {
  return deaths.filter((death) =>
    currentTick - death.tick <= DEATH_FEED_TICKS
    && isWitnessedBySight(death.witnessedBy, sight));
}

/**
 * One player's cells plus every shared owner's, de-duplicated.
 *
 * Returns the player's own list untouched when nothing is shared, which is the
 * common case and keeps the frame byte-identical for a match without allies.
 */
function unionCells(
  visibility: VisibilityMap,
  playerId: number,
  sharedOwners: readonly number[],
  kind: 'visible' | 'explored',
  mapWidth: number,
  seen: Uint8Array | undefined,
): number[] {
  const read = (owner: number) => {
    if (visibility instanceof LayeredVisibilityMap && visibility.width === mapWidth) {
      return kind === 'visible' ? visibility.getVisibleCellIndices(owner) : visibility.getExploredCellIndices(owner);
    }
    const cells = kind === 'visible' ? visibility.getVisibleCells(owner) : visibility.getExploredCells(owner);
    return cells.map(({ x, y }) => toCellIndex(x, y, mapWidth));
  };
  const own = read(playerId);
  if (sharedOwners.length === 0) return own;
  // Layered maps return a fresh, unique array in row order. Append new
  // cells in ally order, preserving the first occurrence of every index.
  if (seen && visibility.width === mapWidth) {
    seen.fill(0);
    for (const cell of own) seen[cell] = 1;
    for (const owner of sharedOwners) {
      for (const cell of read(owner)) {
        if (seen[cell]) continue;
        seen[cell] = 1;
        own.push(cell);
      }
    }
    return own;
  }
  const merged = new Set(own);
  for (const owner of sharedOwners) {
    for (const cell of read(owner)) merged.add(cell);
  }
  return [...merged];
}

export function createProjector(
  visibility: VisibilityMap,
  playerId: number,
  seed: string,
  isSelected: (id: number) => boolean,
  getEntityHealth: (id: number) => import('./entityReadProbes').ProjectedHealth | null,
  getRecentUnitDeaths: () => readonly ProjectedUnitDeathView[],
  getRecentUnitAttacks: () => readonly ProjectedUnitAttackView[],
  getWildlifeAlive: (id: number) => boolean | undefined,
  getUnitWork: (id: number, localOwner?: number) => import('../types').ProjectedWork | undefined,
  getInFlightProjectiles: () => readonly ProjectileState[],
  /** Owners whose vision this player ALSO sees — Cartography's allies.
   *  Read per frame, because researching it mid-match must take effect. */
  getSharedVisionOwners: () => readonly number[] = () => [],
  /** Owner → civilization, for the per-civ building sets (v0.3.105).
   *  Optional: replay/legacy callers omit it and every skyline reads the
   *  western-european default. */
  getCivilizationOf: (owner: number) => string | undefined = () => undefined,
  getBuildingContact?: (id: number) => import('./entityReadProbes').BuildingContact | undefined,
  getBuildingLosses?: import('./createWorldResult').CreateWorldResult['getBuildingLosses'],
): RenderProjector<
  GameEvents,
  GameCommands,
  ProjectedEntityView,
  ProjectedFrameView
> {
  // Bound per-projector scratch space. Huge or non-layered maps keep the
  // sparse union. Never size a dense allocation from an unbounded save.
  const seen = visibility instanceof LayeredVisibilityMap && visibility.width * visibility.height <= 65_536
    ? new Uint8Array(visibility.width * visibility.height)
    : undefined;
  let attackAnimationTick = Number.NaN;
  let attackAnimations = indexVisibleUnitAttackAnimations([], 0, [playerId]);

  return {
    projectEntity(ref, world) {
      const position = world.getComponent<Position>(ref.id, 'position');
      const renderable = world.getComponent<RenderableComponent>(ref.id, 'renderable');
      const unitTransform = world.getComponent<UnitTransformComponent>(ref.id, 'unitTransform');
      if (!position || !renderable) {
        return null;
      }

      const terrain = world.getComponent<TerrainComponent>(ref.id, 'terrain');
      const unit = world.getComponent<UnitComponent>(ref.id, 'unit');
      const building = world.getComponent<BuildingComponent>(ref.id, 'building');
      const resource = world.getComponent<ResourceComponent>(ref.id, 'resource');
      const health = getEntityHealth(ref.id);
      // Units AND wildlife resources carry the successful-hit channel (spec
      // §14.5 wildlife retaliation) — the feed itself only holds keys for
      // entities that recorded a witnessed strike.
      if ((unit || resource) && attackAnimationTick !== world.tick) {
        attackAnimations = indexVisibleUnitAttackAnimations(
          getRecentUnitAttacks(),
          world.tick,
          [playerId, ...getSharedVisionOwners()],
        );
        attackAnimationTick = world.tick;
      }
      const attackAnimation = (unit || resource)
        ? attackAnimations.get(unitAttackKey(ref.id, ref.generation))
        : undefined;
      const wildlifeAlive = resource ? getWildlifeAlive(ref.id) : undefined;
      const density = resource?.resourceType === 'berry-bush' && resource.maxAmount > 0
        ? Math.ceil(3 * resource.amount / resource.maxAmount) : 3;
      const cut = (resource?.resourceType === 'stone-mine' || resource?.resourceType === 'gold-mine')
        && resource.maxAmount > 0 ? 4 - Math.ceil(4 * resource.amount / resource.maxAmount) : 0;
      const woodPile = resource?.resourceType === 'tree' && resource.amount > 0 && !standingTree(resource)
        ? (resource.amount * 4 <= resource.maxAmount ? 1 : 3) : undefined;
      // A farm can reseed in the same tick. Read the current capacity
      // after upgrades so loads, replay seeks and live frames agree.
      const rows = building?.buildingType === 'farm' && resource?.resourceType === 'farm' && resource.maxAmount > 0
        ? Math.ceil(7 * resource.amount / resource.maxAmount) : 7;
      const x = unitTransform ? projectUnitTransformCoordinate(unitTransform.fineX) : position.x;
      const y = unitTransform ? projectUnitTransformCoordinate(unitTransform.fineY) : position.y;
      // Project only a direction. Never forward a destination or order.
      // A current strike drives its own pose and has priority on screen.
      const contact = unit?.owner === playerId ? getBuildingContact?.(ref.id) : undefined;
      let contactFacing: readonly [number, number] | undefined;
      if (contact && isFootprintSeen(visibility, [playerId, ...getSharedVisionOwners()],
        contact.x, contact.y, contact.width, contact.height)) {
        const dx = contact.x + (contact.width - 1) / 2 - x;
        const dy = contact.y + (contact.height - 1) / 2 - y;
        const length = Math.hypot(dx, dy);
        if (length > 0.001) contactFacing = [dx / length, dy / length];
      }
      // Never advertise another player's order or a hidden destination.
      // Only a local worker can link to a site in the displayed frame.
      const localWorker = unit?.owner === playerId && unit.unitType === 'villager';
      const work = unit ? getUnitWork(ref.id, localWorker ? playerId : undefined) : undefined;
      const site = localWorker ? work?.workTarget : undefined;
      const strikeTick = work?.strikeTick ?? resource?.strikeTick;
      const carrier = localWorker && !work ? world.getComponent<GathererComponent>(ref.id, 'gatherer') : undefined;
      const haul = carrier?.task === 'to-dropoff' && carrier.carriedAmount > 0 ? carrier.carriedResource : undefined;

      let owner: number | null = null;
      let entityType: ProjectedEntityView['entityType'] = 'grass';

      if (terrain) {
        entityType = terrain.kind;
      }
      if (unit) {
        owner = unit.owner;
        entityType = unit.unitType;
      }
      if (building) {
        owner = building.owner;
        entityType = building.buildingType;
      }
      // M1 Farms: a farm is a resource + building hybrid. Keep the BUILDING
      // owner + buildingType for it (a farm projects as an owned building) so
      // the owner's own-entity LOS bypass (`owner === playerId`) treats it as
      // owned and it stays live-rendered out of LOS instead of being fogged.
      // A pure resource has no building component and is unchanged.
      if (resource && !building) {
        owner = resource.owner;
        entityType = resource.resourceType;
      }

      return {
        id: ref.id,
        // Carry the ref generation so the render layer can disambiguate a
        // recycled id (unit destroyed → new unit reuses the id, bumped gen).
        generation: ref.generation,
        kind: renderable.kind,
        layer: renderable.layer,
        entityType,
        owner,
        x, y,
        ...(contactFacing ? { contactFacing } : {}),
        elevation: terrain?.elevation ?? 0,
        tint: renderable.tint,
        size: renderable.size,
        footprintWidth: renderable.footprintWidth,
        footprintHeight: renderable.footprintHeight,
        // The first projection can precede the damage sweep at boot, on
        // load or on a replay seek. Read the visible HP without ticking or
        // mutating the saved component. Scaffolds and fog have their own cues.
        visualVariant: building && health && health.maxHp > 0 && renderable.visualVariant !== 'construction'
          ? completedBuildingVariant(health)
          : renderable.visualVariant,
        ...(building && owner !== null
          ? { architecture: architectureStyleFor(getCivilizationOf(owner)) }
          : {}),
        selected: isSelected(ref.id),
        currentHp: health?.currentHp ?? null,
        maxHp: health?.maxHp ?? null,
        ...(building && renderable.visualVariant === 'construction' && health?.buildProgress !== undefined
          ? { buildProgress: health.buildProgress } : {}),
        ...(attackAnimation ? { attackAnimation } : {}),
        ...(wildlifeAlive === undefined ? {} : { wildlifeAlive }),
        ...(rows >= 0 && rows < 7 ? { cropRows: rows } : {}),
        ...(density === 1 || density === 2 ? { berriesPerBunch: density } : {}),
        ...(woodPile ? { woodPile } : {}),
        ...(woodPile && resource?.treeFall ? { treeFall: resource.treeFall } : {}),
        ...(cut === 1 || cut === 2 || cut === 3 ? { oreCut: cut } : {}),
        ...(work ? { activeVerb: work.activeVerb } : {}),
        ...(site && work?.mining ? { mining: work.mining } : {}),
        ...(strikeTick !== undefined ? { strikeTick } : {}),
        ...(haul ? { haul } : {}),
        ...(carrier && (haul === 'gold' || haul === 'stone') ? { haulAmount: carrier.carriedAmount } : {}),
        ...(site ? { workTarget: { id: site.id, generation: site.generation } } : {}),
        isMemory: false,
      };
    },
    projectFrame(world) {
      // Read once per frame: the lit cells, the death feed and the shots all
      // answer to the same sight (humanSight.ts).
      const shared = getSharedVisionOwners();
      const sight = [playerId, ...shared];
      const losses = getBuildingLosses?.(playerId, world.tick);
      return {
        ...(losses && { recentBuildingLosses: losses }),
        tick: world.tick,
        playerId,
        seed,
        mapWidth: world.grid.width,
        mapHeight: world.grid.height,
        // Shared sight: an ally's vision (everyone's, with Spies) is added to
        // your own. With nobody shared — a free-for-all without Spies — these
        // are exactly the player's own cells, in the same order.
        visibleCells: unionCells(
          visibility, playerId, shared, 'visible', world.grid.width, seen,
        ),
        exploredCells: unionCells(
          visibility, playerId, shared, 'explored', world.grid.width, seen,
        ),
        recentUnitDeaths: visibleUnitDeaths(
          getRecentUnitDeaths(),
          world.tick,
          sight,
        ),
        projectiles: visibleProjectiles(
          getInFlightProjectiles(),
          world.tick,
          (x, y) => isCellSeen(visibility, sight, x, y),
          world.grid,
        ),
      };
    },
  };
}

// The per-tick source sync moved to ./visibilitySourceSync (2026-09-24, when a
// building's sight moved to the middle of its footprint); re-exported here so
// its callers keep one import.
export {
  syncVisibilitySources,
  type VisibilitySourceFingerprint,
} from './visibilitySourceSync';

export function resolveSheepClaimOwner(
  activeWorld: GameWorld,
  sheepPosition: Position,
): number | null {
  let claimedOwner: number | null = null;
  let bestDistanceSquared = Number.POSITIVE_INFINITY;
  let bestUnitId = Number.POSITIVE_INFINITY;

  for (const unitId of activeWorld.queryInRadius(
    sheepPosition.x,
    sheepPosition.y,
    MAX_HERDABLE_CLAIM_RADIUS,
    'unit',
    'visionSource',
  )) {
    const unitPosition = activeWorld.getComponent(unitId, 'position');
    const unit = activeWorld.getComponent(unitId, 'unit');
    const visionSource = activeWorld.getComponent(unitId, 'visionSource');
    if (!unitPosition || !unit || !visionSource) {
      continue;
    }

    const claimDistanceSquared = distanceSquared(unitPosition, sheepPosition);
    if (claimDistanceSquared > visionSource.radius * visionSource.radius) {
      continue;
    }

    if (
      claimDistanceSquared < bestDistanceSquared
      || (
        claimDistanceSquared === bestDistanceSquared
        && (
          unit.owner < (claimedOwner ?? Number.POSITIVE_INFINITY)
          || (unit.owner === claimedOwner && unitId < bestUnitId)
        )
      )
    ) {
      claimedOwner = unit.owner;
      bestDistanceSquared = claimDistanceSquared;
      bestUnitId = unitId;
    }
  }

  return claimedOwner;
}

export function syncSheepVisionSource(
  activeWorld: GameWorld,
  sheepId: number,
  owner: number | null,
): boolean {
  const sheepVisionSource = activeWorld.getComponent(sheepId, 'visionSource');
  if (owner === null) {
    if (!sheepVisionSource) {
      return false;
    }
    activeWorld.removeComponent(sheepId, 'visionSource');
    return true;
  }

  if (!sheepVisionSource) {
    activeWorld.addComponent(sheepId, 'visionSource', {
      playerId: owner,
      radius: SHEEP_VISION_RADIUS,
    });
    return true;
  }

  if (
    sheepVisionSource.playerId === owner
    && sheepVisionSource.radius === SHEEP_VISION_RADIUS
  ) {
    return false;
  }

  activeWorld.setComponent(sheepId, 'visionSource', { playerId: owner, radius: SHEEP_VISION_RADIUS });
  return true;
}

export function updateSheepOwnership(activeWorld: GameWorld): boolean {
  let didChange = false;

  for (const sheepId of activeWorld.query('position', 'resource', 'renderable')) {
    const sheepPosition = activeWorld.getComponent(sheepId, 'position');
    const resource = activeWorld.getComponent(sheepId, 'resource');
    const renderable = activeWorld.getComponent(sheepId, 'renderable');
    if (
      !sheepPosition
      || !resource
      || !renderable
      || resource.resourceType !== 'sheep'
      || resource.carcass
      || resource.amount <= 0
    ) {
      continue;
    }

    if (resource.owner === null) {
      const claimedOwner = resolveSheepClaimOwner(activeWorld, sheepPosition);

      if (resource.owner !== claimedOwner) {
        resource.owner = claimedOwner;
        activeWorld.setComponent(sheepId, 'resource', resource);
        activeWorld.setComponent(sheepId, 'renderable', {
          ...renderable, tint: resourceTint(resource.resourceType, claimedOwner),
        });
        didChange = true;
      }
    }

    if (syncSheepVisionSource(activeWorld, sheepId, resource.owner)) {
      didChange = true;
    }
  }

  return didChange;
}
