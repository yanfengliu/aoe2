import type { RenderSnapshotV1 } from 'voxel/core';

import { knownProjectedEntityLists } from '../../game/simulation/projectedEntityLists';
import type { ProjectedEntityView } from '../../game/simulation/types';
import { fallingLots } from '../foundry/fallingBuildings';
import { lossPoses } from '../foundry/lossPose';
import { modelFor, visibleModelEffect } from '../foundry/modelSelection';
import type { ModelFrame } from '../foundry/WorldModels';
import { copyAoeVoxelResources } from './aoeVoxelResources';
import {
  createAoeVoxelOverlayParts,
  EMPTY_VOXEL_OVERLAYS,
  type AoeVoxelOverlayInput,
} from './aoeVoxelOverlayParts';
import type { AoeUnitMotionHistory } from './aoeVoxelUnitAnimation';
import {
  prepareVoxelHitEntity,
  type PreparedVoxelHitEntity,
  type PreparedVoxelHitState,
} from './aoeVoxelHitProxy';
import {
  computeOcclusionSilhouettes,
  type OccludedUnitState,
  type OccluderCache,
} from './aoeVoxelOcclusionSilhouettes';
import { AoeVoxelEntityPreparer, type PreparedVoxelEntity } from './aoeVoxelEntityPrep';
import { AoeVoxelLaneBatcher, type SnapshotMode } from './aoeVoxelLaneBatches';
import { ProjectedPlots } from './projectedPlots';
import { AoeVoxelTerrainFrame } from './aoeVoxelTerrainFrame';
import type { VoxelPart } from './aoeVoxelRecipeTypes';

export interface AoeVoxelAdapterOptions {
  /** The game scene supplies the visible meshes. Standalone voxel consumers keep full recipes. */
  readonly models?: boolean;
  readonly worldId?: string;
  readonly epochPrefix?: string;
  /** Default snapshots are detached. Borrowed arrays are read-only across frames. */
  readonly snapshotMode?: SnapshotMode;
}

/** How many instance batches a snapshot may declare. The lanes (aoeVoxelLaneBatches.ts) carry twelve on every
 *  frame and a few more only while an unusual part exists; the limit leaves room for those. */
const MAX_SNAPSHOT_BATCHES = 64;


function requireName(name: string, value: string, maxLength = 256): string {
  if (value.length === 0 || value.length > maxLength) {
    throw new RangeError(`${name} length must be from 1 to ${String(maxLength)}.`);
  }
  return value;
}

/** Builds AoE's render snapshots from projected entities. Each frame poses only what can have changed: moving
 *  entities and overlays always, still entities and the ground when their inputs changed (work 130, see
 *  aoeVoxelEntityPrep.ts and aoeVoxelLaneBatches.ts). */
export class AoeVoxelAdapter {
  private readonly worldId: string;
  private readonly epochPrefix: string;
  private epochIndex = 0;
  private revision = 0;
  private readonly entityPreparer: AoeVoxelEntityPreparer;
  private plots = new ProjectedPlots();
  private readonly terrainFrame: AoeVoxelTerrainFrame;
  private readonly lanes: AoeVoxelLaneBatcher;
  private shared: Pick<RenderSnapshotV1, 'descriptor' | 'resources'> | null = null;
  private readonly borrowed: boolean;
  private stillHitEntities = new Map<string, { readonly parts: readonly VoxelPart[]; readonly hit: PreparedVoxelHitEntity }>();
  private readonly roofProjections: OccluderCache = new WeakMap();
  private readonly healthByIdentity = new Map<string, number>();
  private readonly hitUntilByIdentity = new Map<string, number>();
  private lastFeedbackTimeMs = 0;
  private currentHitState: PreparedVoxelHitState | null = null;
  private currentOccludedUnits: readonly OccludedUnitState[] = [];
  private readonly effects = new WeakMap<readonly VoxelPart[], readonly VoxelPart[]>();
  private readonly models: boolean;
  private currentModels: ModelFrame | null = null;

  useSunMap(enabled: boolean): void {
    this.entityPreparer.useSunMap(enabled);
  }

  modelFrame(): ModelFrame | null {
    return this.currentModels;
  }

  constructor(options: AoeVoxelAdapterOptions = {}) {
    this.models = options.models === true;
    this.borrowed = options.snapshotMode === 'borrowed';
    this.lanes = new AoeVoxelLaneBatcher(options.snapshotMode);
    this.terrainFrame = new AoeVoxelTerrainFrame({ fadeAtShroud: this.models });
    this.entityPreparer = new AoeVoxelEntityPreparer(this.models);
    this.worldId = requireName('worldId', options.worldId ?? 'aoe2');
    this.epochPrefix = requireName('epochPrefix', options.epochPrefix ?? 'aoe2:bridge', 230);
  }

  get epoch(): string {
    return `${this.epochPrefix}:${String(this.epochIndex)}`;
  }

  /** Bounded diagnostic seam used by the browser gait proof. */
  inspectUnitMotion(identity: string): AoeUnitMotionHistory | null {
    return this.entityPreparer.inspectUnitMotion(identity);
  }

  latestHitState(): PreparedVoxelHitState | null {
    return this.currentHitState;
  }

  /** Units whose silhouette cue fired in the latest snapshot (browser-test seam). */
  latestOccludedUnits(): readonly OccludedUnitState[] {
    return this.currentOccludedUnits;
  }

  createSnapshot(
    entities: readonly ProjectedEntityView[],
    sampleTimeMs = 0,
    overlays: AoeVoxelOverlayInput = EMPTY_VOXEL_OVERLAYS,
  ): RenderSnapshotV1 {
    if (!Number.isFinite(sampleTimeMs) || sampleTimeMs < 0) {
      throw new RangeError('AoE voxel sample time must be a non-negative finite number.');
    }
    // The cells as the list's own first half when it is known, so a frame does not walk them to find them.
    const terrain = knownProjectedEntityLists(entities)?.terrain
      ?? entities.filter((entity) => entity.layer === 'terrain');
    const nextRevision = this.revision + 1;
    if (!Number.isSafeInteger(nextRevision)) throw new RangeError('AoE voxel revision overflow.');
    const prepared = this.entityPreparer.prepare(entities, sampleTimeMs);
    const hitEntityIdentities = this.updateHitFeedback(prepared.entities, sampleTimeMs);
    const plots = this.models ? this.plots.update(prepared.entities, this.entityPreparer.stillVersion, overlays.frame) : undefined;
    const detail = this.terrainFrame.detailParts(terrain, overlays.frame, plots);
    const occlusion = computeOcclusionSilhouettes(prepared.entities, !this.models, this.roofProjections);
    this.currentOccludedUnits = occlusion.occluded;
    const still: (readonly VoxelPart[])[] = [];
    const moving: VoxelPart[] = [];
    for (const entity of prepared.entities) {
      let parts = entity.parts;
      if (this.models && modelFor(entity.entity)) {
        let effects = this.effects.get(parts);
        if (!effects) {
          effects = parts.filter(visibleModelEffect);
          this.effects.set(parts, effects);
        }
        parts = effects;
      }
      if (entity.motion === 'still') still.push(parts);
      else moving.push(...parts);
    }
    moving.push(
      ...createAoeVoxelOverlayParts(prepared.entities, { ...overlays, hitEntityIdentities }, !this.models),
      ...occlusion.parts,
    );
    const projectiles = this.lanes.projectileResources;
    const batches = this.lanes.batches({
      terrain: { version: this.terrainFrame.detailVersion, parts: detail },
      still: { version: this.entityPreparer.stillVersion, parts: still },
      moving,
    }, nextRevision);
    if (this.lanes.projectileResources !== projectiles) this.shared = null;
    // Land and water never take part in raised-entity hit tests.
    const animatedKeys = new Set(batches.flatMap((batch) => {
      if (!batch.animation || batch.key.startsWith('aoe2:batch:terrain-')) return [];
      return batch.instanceKeys.filter((_, index) => batch.animation!.periodsMs[index]! > 0);
    }));
    this.currentHitState = {
      epoch: this.epoch,
      revision: nextRevision,
      entities: this.hitEntities(prepared.entities, animatedKeys),
    };
    this.entityPreparer.commitFallbacks(prepared.fallbacks);
    if (this.models) {
      const covered = new Set(occlusion.occluded.map(unit => unit.id));
      this.currentModels = {
        epoch: this.epoch, entities: prepared.entities, sampleTimeMs,
        viewer: overlays.frame?.playerId, seed: overlays.frame?.seed,
        sunlight: this.entityPreparer.usesSunMap,
        visibleTerrain: this.terrainFrame.visibleTiles, unknownTile: this.terrainFrame.unknownTile,
        losses: lossPoses(overlays.frame, sampleTimeMs, this.currentModels), preview: overlays.placementPreview,
        previewUnits: overlays.selectionPreviewEntityIds, selectionBox: overlays.selectionBox ?? null,
        covered,
        falling: fallingLots(overlays.frame, prepared.entities, sampleTimeMs, covered, this.currentModels?.falling),
      };
    }

    this.revision = nextRevision;
    const base = this.shared ?? this.createBase();
    if (this.borrowed) this.shared = base;
    return {
      schemaVersion: 'voxel.render-snapshot/1',
      descriptor: base.descriptor,
      revision: this.revision,
      resources: base.resources,
      chunks: [],
      batches,
    };
  }

  private createBase(): Pick<RenderSnapshotV1, 'descriptor' | 'resources'> {
    return {
      descriptor: {
        schemaVersion: 'voxel.world/1',
        worldId: this.worldId,
        epoch: this.epoch,
        coordinates: {
          handedness: 'right',
          upAxis: '+y',
          forwardAxis: '-z',
          chunkRounding: 'floor',
          metersPerWorldUnit: 1,
          worldUnitsPerVoxel: { x: 1, y: 1, z: 1 },
        },
        colorEncoding: 'srgb8-straight-alpha',
        capabilities: ['geometry-resources', 'instance-batches'],
        limits: {
          maxResources: 20, // Eleven at startup plus seven projectile meshes and two materials.
          maxPaletteEntries: 1,
          maxChunks: 1,
          maxBatches: MAX_SNAPSHOT_BATCHES,
          maxVoxelsPerChunk: 1,
          maxGeometryVertices: 1_024,
          maxGeometryIndices: 3_072,
          maxInstancesPerBatch: 200_000,
          maxTotalBytes: 512 * 1024 * 1024,
        },
      },
      resources: copyAoeVoxelResources(this.lanes.projectileResources),
    };
  }

  /** Each entity's hit parts for this revision. A still entity's are kept with its parts, so a hit test reads the
   *  same geometry the batches drew; anything whose parts changed, or that animates, is prepared afresh. */
  private hitEntities(
    entities: readonly PreparedVoxelEntity[],
    animatedKeys: ReadonlySet<string>,
  ): PreparedVoxelHitEntity[] {
    const next = new Map<string, { readonly parts: readonly VoxelPart[]; readonly hit: PreparedVoxelHitEntity }>();
    const prepared = entities.map(({ entity, identity, parts, motion }) => {
      const kept = this.stillHitEntities.get(identity);
      if (kept && kept.parts === parts) {
        next.set(identity, kept);
        return kept.hit;
      }
      const hit = prepareVoxelHitEntity(
        entity,
        parts.map((part) => (
          part.animation && !animatedKeys.has(part.key)
            ? { ...part, animation: undefined }
            : part
        )),
      );
      if (this.models || (motion === 'still' && !parts.some((part) => part.animation))) {
        next.set(identity, { parts, hit });
      }
      return hit;
    });
    this.stillHitEntities = next;
    return prepared;
  }

  private updateHitFeedback(
    entities: readonly PreparedVoxelEntity[],
    sampleTimeMs: number,
  ): string[] {
    if (sampleTimeMs < this.lastFeedbackTimeMs) {
      this.healthByIdentity.clear();
      this.hitUntilByIdentity.clear();
    }
    this.lastFeedbackTimeMs = sampleTimeMs;
    const activeIdentities = new Set<string>();
    const nextHealth = new Map<string, number>();
    for (const { entity, identity } of entities) {
      if (entity.isMemory || entity.currentHp === null) continue;
      activeIdentities.add(identity);
      nextHealth.set(identity, entity.currentHp);
      const previous = this.healthByIdentity.get(identity);
      if (previous !== undefined && entity.currentHp < previous) {
        this.hitUntilByIdentity.set(identity, sampleTimeMs + 260);
      }
    }
    this.healthByIdentity.clear();
    for (const [identity, health] of nextHealth) this.healthByIdentity.set(identity, health);
    for (const identity of [...this.hitUntilByIdentity.keys()]) {
      const until = this.hitUntilByIdentity.get(identity) ?? 0;
      if (!activeIdentities.has(identity) || until <= sampleTimeMs) {
        this.hitUntilByIdentity.delete(identity);
      }
    }
    return [...this.hitUntilByIdentity.keys()].sort();
  }

  resetForBridgeSwap(): void {
    this.epochIndex += 1;
    this.revision = 0;
    this.entityPreparer.reset();
    this.terrainFrame.reset();
    this.plots = new ProjectedPlots();
    this.shared = null;
    this.lanes.reset();
    this.stillHitEntities = new Map();
    this.healthByIdentity.clear();
    this.hitUntilByIdentity.clear();
    this.lastFeedbackTimeMs = 0;
    this.currentHitState = null;
    this.currentModels = null;
    this.currentOccludedUnits = [];
  }
}
