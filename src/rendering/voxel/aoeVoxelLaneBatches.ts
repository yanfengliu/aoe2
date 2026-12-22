// The snapshot's instance batches, built so that what did not change is not rebuilt (work 130).
//
// WHY LANES. Until work 130 every part sat in one batch per surface, and every batch took a new revision every frame,
// so the runtime re-validated, re-paged and re-uploaded every instance of the known world on every drawn frame, and
// that work grew with the match (docs/debugging/2026-10-15-frame-rate-through-a-match.md). Here the opaque surfaces
// are split by where their parts come from, and a batch keeps its revision while its parts are unchanged, which is
// what lets the runtime keep it: it reuses a batch whose key, incarnation and revision match and whose contents are
// equal, and skips presenting one whose version did not move.
//  - terrain: the ground's decor. Changes when the visible ground does.
//  - still:   buildings, resources that are not wildlife, and everything remembered. Changes when one of them does.
//  - moving:  units, wildlife and the frame's overlays (selection, health, projectiles, deaths). Rebuilt every frame.
//
// WHY NOT THE TRANSLUCENT SURFACES. The shadow lane blends each pixel exactly once only because overlapping pieces
// draw highest first (aoeVoxelCastShadows.ts), and that order holds inside one batch. Three.js orders separate
// translucent batches by the depth of each one's bounding-sphere centre, which aoe2 cannot set, so a unit's shadow in
// a batch of its own would draw before or after a tree's whatever their heights, and their overlap would darken
// twice. The see-through memory lane has the same shape: fog ghosts, then the behind-building silhouettes that must
// blend after them. So `shadow-parts` and `memory-parts` stay one batch each, built exactly as before from parts the
// still entities keep, and rebuilt only on a frame that changes them.
//
// WHAT HOLDS THE PICTURE. Opaque instances may draw in any order (the depth test decides), so splitting an opaque
// surface into lanes changes no pixel. Reusable lanes keep the ordinal order of surviving keys and append new keys
// in sorted order, as voxel's delta reducer does. The moving lanes keep key order. The translucent lanes use the
// same functions over the same parts as `makePartBatches`. `tests/rendering/aoeVoxelLaneEquivalence.test.ts` holds
// the lanes, merged back, equal to the former adapter's ordered picture over the same projected frames.
import type { InstanceBatchV1 } from 'voxel/core';
import { MAX_ACTIVE_INSTANCE_ANIMATIONS_V1 } from 'voxel/core';

import { resolveShadowLevels } from './aoeVoxelCastShadows';
import {
  ARSENAL_SURFACES, BASIC_PROJECTILES, SIEGE_SURFACES, compareParts, type VoxelPart, type VoxelSurface,
} from './aoeVoxelRecipeTypes';
import { animatableSurface, enabledAnimationKeys, makeInstanceBatch } from './aoeVoxelResources';

export type VoxelLaneSource = 'terrain' | 'still' | 'moving';

export interface VoxelLaneInput {
  /** Terrain decor and its revision. */
  readonly terrain: { readonly version: number; readonly parts: readonly VoxelPart[] };
  /** The still entities' parts, one array per entity, and a version that changes whenever any of them does. */
  readonly still: { readonly version: number; readonly parts: readonly (readonly VoxelPart[])[] };
  /** Everything posed this frame: moving entities, overlays, behind-building silhouettes. */
  readonly moving: readonly VoxelPart[];
}

/** The opaque lanes every snapshot carries, so their meshes live for the whole match; a part that lands in any
 *  other source and surface pair gets a lane on the frames it exists. */
const STANDING_LANES: readonly string[] = [
  'terrain-facet',
  'still-matte', 'still-metal',
  'moving-matte', 'moving-matte-animated', 'moving-metal', 'moving-metal-animated', 'moving-ui',
  // Keep the batch identities alive between volleys. Removing a batch
  // retires its incarnation, so a second shot would be rejected.
  'moving-arrow', 'moving-spark',
];

const SHADOW_BATCH_KEY = 'aoe2:batch:shadow-parts';
const MEMORY_BATCH_KEY = 'aoe2:batch:memory-parts';
const SIEGE_LANES = SIEGE_SURFACES.map(surface => laneName('moving', surface, false));
const ARSENAL_LANES = ARSENAL_SURFACES.map(surface => laneName('moving', surface, false));

/** How many batches a snapshot carries when every part lands in a standing lane. */
export const STANDING_BATCH_COUNT = STANDING_LANES.length + 2;

function laneKey(lane: string): string {
  return `aoe2:batch:${lane}-parts`;
}

function laneName(source: VoxelLaneSource, surface: VoxelSurface, animated: boolean): string {
  return `${source}-${surface}${animated ? '-animated' : ''}`;
}

function surfaceOfLane(lane: string): VoxelSurface {
  return lane.split('-')[1] as VoxelSurface;
}

function assertUniqueKeys(parts: readonly VoxelPart[]): void {
  const seen = new Set<string>();
  for (const part of parts) {
    if (seen.has(part.key)) throw new Error(`Duplicate voxel instance key: ${part.key}`);
    seen.add(part.key);
  }
}

function withoutAnimation(part: VoxelPart): VoxelPart {
  return part.animation ? { ...part, animation: undefined } : part;
}

/** Which animated parts the engine runs: every animatable one unless that would pass the budget, and then the
 *  exact `enabledAnimationKeys` choice over the whole frame. */
type AnimationChoice = { readonly all: true } | { readonly all: false; readonly keys: ReadonlySet<string> };

function animationCount(parts: readonly VoxelPart[]): number {
  let count = 0;
  for (const part of parts) if (part.animation && animatableSurface(part.surface)) count += 1;
  return count;
}

function animationChoice(input: VoxelLaneInput, retainedCount: number): AnimationChoice {
  if (retainedCount + animationCount(input.moving) <= MAX_ACTIVE_INSTANCE_ANIMATIONS_V1) return { all: true };
  const all = [input.terrain.parts, ...input.still.parts, input.moving].flat().sort(compareParts);
  return { all: false, keys: enabledAnimationKeys(all) };
}

function animatedNow(part: VoxelPart, choice: AnimationChoice): boolean {
  if (!part.animation || !animatableSurface(part.surface)) return false;
  return choice.all || choice.keys.has(part.key);
}

/** The public voxel snapshot keeps the ordinal of every surviving key. A newly revealed cell may precede
 *  thousands of existing keys alphabetically. Keep the old order and append only newcomers, sorted by key.
 *  A completely new lane (including each moving one) still sorts all its keys. */
function retainedOrder(parts: VoxelPart[], previous: VoxelPart[]): VoxelPart[] {
  if (parts.length === previous.length && parts.every((part, i) => part === previous[i])) return previous;
  const added = new Map<string, VoxelPart>();
  for (const part of parts) {
    if (added.has(part.key)) throw new Error(`Duplicate voxel instance key: ${part.key}`);
    added.set(part.key, part);
  }
  let unchanged = parts.length === previous.length;
  const retained: VoxelPart[] = [];
  for (const part of previous) {
    const next = added.get(part.key);
    if (next !== part) unchanged = false;
    if (!next) continue;
    retained.push(next);
    added.delete(part.key);
  }
  if (unchanged) return previous;
  return added.size > 0 ? retained.concat([...added.values()].sort(compareParts)) : retained;
}

/** One source's opaque parts, split into lanes by surface and by whether they animate. */
function opaqueLanes(
  source: VoxelLaneSource,
  parts: readonly VoxelPart[],
  choice: AnimationChoice,
  previous?: Map<string, VoxelPart[]>,
): Map<string, VoxelPart[]> {
  const lanes = new Map<string, VoxelPart[]>();
  for (const part of parts) {
    if (part.surface === 'shadow' || part.surface === 'memory') continue;
    const animated = animatedNow(part, choice);
    const lane = laneName(source, part.surface, animated);
    let list = lanes.get(lane);
    if (!list) {
      list = [];
      lanes.set(lane, list);
    }
    // Static batches already omit animation. Keep the same part at the budget boundary so its pose is reusable.
    list.push(part);
  }
  for (const [lane, list] of lanes) {
    const kept = previous?.get(lane);
    if (kept) lanes.set(lane, retainedOrder(list, kept));
    else {
      list.sort(compareParts);
      assertUniqueKeys(list);
    }
  }
  return lanes;
}

interface KeptSource {
  readonly version: number;
  readonly animationCount: number;
  readonly lanes: Map<string, VoxelPart[]>;
}

interface KeptStillSource extends KeptSource {
  readonly shadow: VoxelPart[];
  readonly memory: VoxelPart[];
}

/** A copy whose arrays the caller may change without reaching the batch kept for the next frame. */
function copyBatch(batch: InstanceBatchV1): InstanceBatchV1 {
  return {
    ...batch,
    instanceKeys: [...batch.instanceKeys],
    matrices: batch.matrices.slice(),
    ...(batch.colors ? { colors: batch.colors.slice() } : {}),
    ...(batch.animation ? {
      animation: {
        ...batch.animation,
        periodsMs: batch.animation.periodsMs.slice(),
        phasesRadians: batch.animation.phasesRadians.slice(),
        translationAmplitudes: batch.animation.translationAmplitudes.slice(),
        rotationAmplitudesRadians: batch.animation.rotationAmplitudesRadians.slice(),
        scaleAmplitudes: batch.animation.scaleAmplitudes.slice(),
      },
    } : {}),
  };
}

/** Only the internal runtime can borrow retained buffers. It reads them
 * synchronously and admission copies the data that Voxel will keep. */
export type SnapshotMode = 'detached' | 'borrowed';

/** The snapshot's batches, frame after frame, for one adapter epoch. */
export class AoeVoxelLaneBatcher {
  private kept = new Map<string, InstanceBatchV1>();
  private readonly mode: SnapshotMode;
  private keptTerrain: KeptSource | null = null;
  private keptStill: KeptStillSource | null = null;
  private keptChoiceAll = true;
  private keptMovingShadow = 0;
  private keptMovingMemory = 0;
  private projectiles = BASIC_PROJECTILES;

  get projectileResources() {
    return this.projectiles;
  }

  constructor(mode: SnapshotMode = 'detached') {
    this.mode = mode;
  }

  reset(): void {
    this.kept = new Map();
    this.keptTerrain = null;
    this.keptStill = null;
    this.keptChoiceAll = true;
    this.keptMovingShadow = 0;
    this.keptMovingMemory = 0;
    this.projectiles = BASIC_PROJECTILES;
  }

  batches(input: VoxelLaneInput, revision: number): InstanceBatchV1[] {
    const terrainAnimations = this.keptTerrain?.version === input.terrain.version
      ? this.keptTerrain.animationCount : animationCount(input.terrain.parts);
    const stillAnimations = this.keptStill?.version === input.still.version
      ? this.keptStill.animationCount : input.still.parts.reduce((n, parts) => n + animationCount(parts), 0);
    const choice = animationChoice(input, terrainAnimations + stillAnimations);
    // A choice that is not "all" can move any lane's parts between its animated and plain halves, so every lane
    // is rebuilt on such a frame and on the first frame after one.
    const choiceStable = choice.all && this.keptChoiceAll;
    const previousLanes = { terrain: this.keptTerrain?.lanes, still: this.keptStill?.lanes };
    let terrain = this.keptTerrain;
    if (!terrain || !choiceStable || terrain.version !== input.terrain.version) {
      terrain = {
        version: input.terrain.version,
        animationCount: terrainAnimations,
        lanes: opaqueLanes('terrain', input.terrain.parts, choice, previousLanes.terrain),
      };
    }
    let still = this.keptStill;
    if (!still || !choiceStable || still.version !== input.still.version) {
      const all = input.still.parts.flat();
      still = {
        version: input.still.version,
        animationCount: stillAnimations,
        lanes: opaqueLanes('still', all, choice, previousLanes.still),
        shadow: all.filter((part) => part.surface === 'shadow'),
        memory: all.filter((part) => part.surface === 'memory'),
      };
    }
    const stillChanged = still !== this.keptStill;
    const moving = opaqueLanes('moving', input.moving, choice);
    const movingShadow = input.moving.filter((part) => part.surface === 'shadow');
    const movingMemory = input.moving.filter((part) => part.surface === 'memory');

    const next = new Map<string, InstanceBatchV1>();
    const out: InstanceBatchV1[] = [];
    // Never edit the kept batch. The renderer may still be comparing it
    // with this revision. Moving lanes go out as built in either mode.
    const emit = (key: string, changed: boolean, build: () => InstanceBatchV1, reusable = true): void => {
      const previous = this.kept.get(key);
      if (!reusable) {
        out.push(build());
        return;
      }
      const batch = !changed && previous ? previous : build();
      next.set(key, batch);
      out.push(this.mode === 'borrowed' ? batch : copyBatch(batch));
    };

    const laneNames = new Set<string>(STANDING_LANES);
    // Admit these meshes at first sight. Keep the lane incarnations alive
    // for later volleys until the match or replay epoch is replaced.
    const siege = this.projectiles.siege || SIEGE_LANES.some(lane => moving.has(lane));
    const arsenal = this.projectiles.arsenal || ARSENAL_LANES.some(lane => moving.has(lane));
    if (siege) for (const lane of SIEGE_LANES) laneNames.add(lane);
    if (arsenal) for (const lane of ARSENAL_LANES) laneNames.add(lane);
    for (const lanes of [terrain.lanes, still.lanes, moving]) for (const lane of lanes.keys()) laneNames.add(lane);
    const ordered = [
      ...STANDING_LANES,
      ...[...laneNames].filter((lane) => !STANDING_LANES.includes(lane)).sort(),
    ];
    for (const lane of ordered) {
      const source = lane.split('-')[0] as VoxelLaneSource;
      const parts = (source === 'terrain' ? terrain.lanes : source === 'still' ? still.lanes : moving).get(lane);
      // An unchanged lane keeps its revision even if the same source produced new parts on another surface.
      const previous = source === 'moving' ? undefined : previousLanes[source]?.get(lane);
      const key = laneKey(lane);
      const idleProjectile = !parts && ((siege && SIEGE_LANES.includes(lane)) || (arsenal && ARSENAL_LANES.includes(lane)));
      const changed = source === 'moving' ? !idleProjectile : previous !== parts;
      emit(key, changed, () => {
        const matrices = previous && this.kept.get(key)?.matrices;
        return makeInstanceBatch(
          key, surfaceOfLane(lane), lane.endsWith('-animated'), parts ?? [], revision,
          previous && matrices ? { parts: previous, matrices } : undefined,
        );
      }, source !== 'moving' || idleProjectile);
    }

    // The shadow lane: one batch, lifted and ordered top-down by the same pass as ever.
    const shadowChanged = stillChanged || movingShadow.length > 0 || this.keptMovingShadow > 0
      || !this.kept.has(SHADOW_BATCH_KEY);
    emit(SHADOW_BATCH_KEY, shadowChanged, () => {
      const shadow = resolveShadowLevels([...still.shadow, ...movingShadow]).map(withoutAnimation);
      assertUniqueKeys(shadow);
      return makeInstanceBatch(SHADOW_BATCH_KEY, 'shadow', false, shadow, revision);
    });

    // The see-through lane: fog ghosts, then the silhouettes, whose `ui:occlusion:` keys sort after every entity.
    const memoryChanged = stillChanged || movingMemory.length > 0 || this.keptMovingMemory > 0
      || !this.kept.has(MEMORY_BATCH_KEY);
    emit(MEMORY_BATCH_KEY, memoryChanged, () => {
      const memory = [...still.memory, ...movingMemory].sort(compareParts).map(withoutAnimation);
      assertUniqueKeys(memory);
      return makeInstanceBatch(MEMORY_BATCH_KEY, 'memory', false, memory, revision);
    });

    // Publish the parts and their private packed matrices together. A rejected duplicate key anywhere in
    // the frame must leave the next attempt looking at the same pair of inputs and matrices.
    this.keptTerrain = terrain;
    if (siege !== this.projectiles.siege || arsenal !== this.projectiles.arsenal) {
      this.projectiles = { siege, arsenal };
    }
    this.keptStill = still;
    this.keptChoiceAll = choice.all;
    this.keptMovingShadow = movingShadow.length;
    this.keptMovingMemory = movingMemory.length;
    this.kept = next;
    return out;
  }
}
