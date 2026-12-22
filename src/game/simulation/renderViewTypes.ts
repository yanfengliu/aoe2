// Render-facing projected view types. Split out of `types.ts` to keep that
// file under the 500-LOC budget. These describe what the renderer is handed
// each frame; they are derived presentation shapes, never persisted state.

import type {
  BuildingComponent, EconomyResourceKind, RenderVisualVariant, ResourceComponent, ResourceKind, SimulationDebugSnapshot,
  TerrainKind, UnitActiveVerb, UnitComponent,
} from './types';

/** Local presentation data only. Use a reference, never a hidden position. */
export interface ProjectedWork {
  activeVerb: UnitActiveVerb;
  /** Tick of the next axe strike or of a shared impact on an animal. */
  strikeTick?: number;
  /** The owner's current gathering cycle in simulation ticks. */
  mining?: { tick: number; progress: number; rate: number; cycle: number; load: number };
  workTarget?: { id: number; generation: number };
}

export interface ProjectedEntityView extends Partial<ProjectedWork> {
  treeFall?: ResourceComponent['treeFall'];
  woodPile?: 1 | 3; // Visible logs beside the stump of a partly harvested tree.
  oreCut?: 1 | 2 | 3; // Quarters taken from a visible mine. Omit for full or remembered deposits.
  haul?: EconomyResourceKind | 'relic'; // A local delivery or a visible carrier's relic.
  haulAmount?: number; // Local mineral deliveries only. Distinguishes a credit from an early return.
  cropRows?: number; // Cut farms show 0–6 standing rows. Omitted for full fields and in fog memory.
  berriesPerBunch?: 1 | 2; // A visible, partly harvested bush. Omitted for full or remembered plants.
  id: number;
  // Generation keeps recycled ids from inheriting stale projection state.
  generation?: number;
  kind: 'tile' | 'unit' | 'building' | 'resource';
  layer: 'terrain' | 'resource' | 'building' | 'unit';
  entityType: TerrainKind | UnitComponent['unitType'] | BuildingComponent['buildingType'] | ResourceKind;
  owner: number | null;
  x: number;
  y: number;
  // Live projection always supplies terrain elevation. Earlier view
  // fixtures and external consumers can omit it.
  elevation?: number;
  tint: number;
  size: number;
  footprintWidth: number;
  footprintHeight: number;
  visualVariant: RenderVisualVariant;
  /** Building set the owner's civilization wears (v0.3.105); absent for
   *  units/terrain/resources and for pre-architecture snapshots — the
   *  renderer reads absent as the western-european default. */
  architecture?: import('./architectureStyles').ArchitectureStyle;
  selected: boolean;
  currentHp: number | null;
  maxHp: number | null;
  /** Work completed from 0 to 1 on a visible construction site. Omitted for fog memories. */
  buildProgress?: number;
  /** Local heading between strikes against a visible structure, including on fresh loads. */
  contactFacing?: readonly [number, number];
  attackAnimation?: import('./attackAnimationTypes').ProjectedUnitAttackAnimationView;
  // Wildlife life state (spec §14.5 carcass): true live, false for a
  // persisted corpse, absent for non-wildlife. Explicit on purpose —
  // `currentHp === null` is a health-display convention shared with every
  // other resource, so the carcass look must not key off it.
  wildlifeAlive?: boolean;
  // Last-seen snapshot of a static building/resource in explored-but-not-visible fog:
  // renders at reduced opacity, excluded from selection and live HUD interactions.
  isMemory: boolean;
}

// One unit death, as surfaced to the render layer (v0.1.129 death feedback).
// Emitted at the sim's destroyUnitEntity chokepoint and fog-filtered per
// viewing player before it reaches a frame, because present→absent diffing on
// the entity view cannot distinguish death from fog exit or garrisoning. x/y
// are the unit's PROJECTED (sub-cell fine) coordinates at death.
export interface ProjectedUnitDeathView {
  id: number;
  /** Match a last visible pose only to this incarnation of the unit. */
  generation?: number;
  tick: number;
  /** Fractional ticks after the match ends, only on the display copy. */
  settlingTicks?: number;
  x: number;
  y: number;
  owner: number;
  unitType: UnitComponent['unitType'];
  tint: number;
  size: number;
  // Players who could see the death cell AT THE MOMENT OF DEATH (captured
  // before the unit is destroyed and vision recomputed) — the cue is gated on
  // this, not current visibility: a kill in your fog never surfaces when you
  // later uncover the cell, and your own lone unit's death still shows even
  // though losing it re-fogs its cell the same tick.
  witnessedBy: number[];
}

// One projectile in flight, as surfaced to the render layer (spec §10.4).
// TRANSIENT render info derived from the authoritative in-flight slot: the
// renderer interpolates along origin->aim between launch and impact.
export interface ProjectedProjectileView {
  fromBuilding?: true;
  id: number;
  originX: number;
  originY: number;
  aimX: number;
  aimY: number;
  launchTick: number;
  impactTick: number;
  visual: 'arrow' | 'bolt' | 'stone' | 'boulder' | 'cannonball' | 'musketball' | 'axe' | 'scimitar' | 'flame';
}

export const COLLAPSE_TICKS = 18;

/** The last structure seen by this viewer, just before a lethal blow.
 * A visible impact can impart a direction. Never expose a hidden source. */
export interface ProjectedBuildingLossView {
  tick: number;
  building: ProjectedEntityView;
  /** Fractional ticks after the final live frame, added only to the display copy. */
  settlingTicks?: number;
  push?: { x: number; y: number };
}

export interface ProjectedFrameView {
  tick: number;
  playerId: number;
  seed: string;
  mapWidth: number;
  mapHeight: number;
  visibleCells: number[];
  exploredCells: number[];
  // Deaths witnessed at impact during the last DEATH_FEED_TICKS, even
  // if sight has since closed. Never persisted (a load drops in-flight
  // animations), re-emitted naturally during replays.
  recentUnitDeaths: ProjectedUnitDeathView[];
  /** Witnessed impacts only. Omitted between collapses. */
  recentBuildingLosses?: ProjectedBuildingLossView[];
  // Shots currently in the air over cells this player can see (spec §10.4).
  projectiles: ProjectedProjectileView[];
}

export interface RenderState {
  tick: number;
  entities: ProjectedEntityView[];
  frame: ProjectedFrameView | null;
}

// Only present when an inspector asks about a unit in the current projection.
// The nine entries are ordered by y then x. A null entry reveals no terrain,
// passability, or occupancy. The centre count excludes the inspected unit.
export interface UnitTrafficSample {
  id: number;
  unitType: UnitComponent['unitType'];
  attemptTicks: number | null;
  cells: Array<{ x: number; y: number; passable: boolean; others: number } | null>;
  target: { x: number; y: number } | null;
}

export interface DebugFocus {
  unitId: number;
  render: RenderState;
}

export type DebugSnapshotReader = (focus?: DebugFocus) => SimulationDebugSnapshot;
