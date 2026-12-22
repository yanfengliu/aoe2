import { Matrix4, Vector3 } from 'three';
import { TPS } from '../../game/simulation/prototypeScenario';
import type { ProjectedFrameView, ProjectedUnitDeathView } from '../../game/simulation/types';
import { MAX_COALESCED_TICKS, SNAP_DISTANCE_TILES } from '../displayedPositionSmoother';
import { renderIdentityKey } from '../renderIdentityKey';
import type { PreparedVoxelEntity } from '../voxel/aoeVoxelEntityPrep';
import { deathEntity, deathProgress } from '../voxel/aoeVoxelOverlayParts';
import { resolveUnitAnimationState } from '../voxel/aoeVoxelUnitAnimation';
import { unitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import type { ArtworkId } from './artwork';
import { modelFor } from './modelSelection';
import { METRE } from './worldScale';
import type { ModelFrame } from './WorldModels';

interface Stance extends Pick<PreparedVoxelEntity, 'entity' | 'ground' | 'animationState'> {
  readonly sampleTimeMs: number;
}

export interface LossPose {
  readonly death: ProjectedUnitDeathView;
  readonly stance: Stance;
  readonly key: ArtworkId;
  readonly pivot: Matrix4;
  readonly shade: number;
  readonly effort: number;
}

const empty: readonly LossPose[] = [];
const axis = new Vector3();
const spin = new Matrix4();

function atImpact(death: ProjectedUnitDeathView, tick: number, previous?: ModelFrame): Stance {
  if (previous) {
    const kept = previous.losses?.find(({ death: d }) =>
      d.id === death.id && d.generation === death.generation && d.tick === death.tick
      && d.owner === death.owner && d.unitType === death.unitType && d.x === death.x && d.y === death.y);
    if (kept) return kept.stance;
    // A displayed step can trail the simulation or include local spacing.
    // Keep that pose, but never take it from before a seek or teleport.
    const before = Math.floor(previous.sampleTimeMs * TPS / 1000);
    if (before < death.tick && tick - before <= MAX_COALESCED_TICKS) {
      const live = previous.entities.find(({ entity: e }) => e.kind === 'unit' && !e.isMemory
        && e.id === death.id && e.generation === death.generation && e.entityType === death.unitType
        && e.owner === death.owner && Math.hypot(e.x - death.x, e.y - death.y) <= SNAP_DISTANCE_TILES);
      if (live) {
        const { entity, ground, animationState } = live;
        return { entity, ground, animationState, sampleTimeMs: previous.sampleTimeMs };
      }
    }
  }
  // First sight of an impact, including a replay seek. Face the same way
  // a freshly sighted unit of this type would, without inventing an order.
  const entity = deathEntity(death);
  const sampleTimeMs = death.tick * 1000 / TPS;
  const { state: animationState } = resolveUnitAnimationState(entity, renderIdentityKey(entity), undefined, sampleTimeMs);
  return { entity, ground: 0, animationState, sampleTimeMs };
}

/** The projector already filters the brief feed for witnesses. Never infer
 * a fall from a missing entity, which might have entered fog or a building. */
export function lossPoses(
  frame: ProjectedFrameView | null, sampleTimeMs = 0, previous: ModelFrame | null = null,
): readonly LossPose[] {
  if (!frame?.recentUnitDeaths.length) return empty;
  const result: LossPose[] = [];
  // A standalone snapshot can supply a tick without a sub-tick sample.
  const now = Math.max(frame.tick, sampleTimeMs * TPS / 1000);
  const prior = previous?.viewer === frame.playerId && previous.seed === frame.seed
    && previous.sampleTimeMs <= sampleTimeMs ? previous : undefined;
  for (const death of frame.recentUnitDeaths) {
    const progress = deathProgress(death, now);
    if (progress < 0 || progress >= 1) continue;
    const { id, unitType } = death;
    const stance = atImpact(death, frame.tick, prior);
    const key = modelFor(stance.entity);
    if (!key) continue;
    const x = stance.entity.x + .5, z = stance.entity.y + .5;
    const profile = unitVisualProfile(unitType)!;
    const ship = profile.role === 'ship';
    const vehicle = profile.role === 'siege' || ship;
    const lift = vehicle ? .115 : .22 * METRE;
    // Choose an axis to tip around, never a new upright facing. Long
    // hulls and mounts roll to one side with their attached parts.
    const a = stance.animationState;
    const yaw = a && (vehicle || profile.mount !== 'none') ? Math.atan2(a.directionX, a.directionZ)
      : (((id * 2654435761) >>> 16) % 628) / 100;
    const t = Math.min(1, progress / 0.65);
    const fall = t * t * (3 - 2 * t);
    const angle = (ship ? 0.82 : 1.47) * fall;
    const sink = ship ? 1.6 * progress ** 1.7 : Math.max(0, progress - 0.61) ** 2 * 4.9;
    const pivot = new Matrix4()
      .makeRotationAxis(axis.set(Math.sin(yaw), 0, Math.cos(yaw)), id % 2 ? -angle : angle)
      .setPosition(x, Math.sin(angle) * lift - sink, z)
      .multiply(spin.makeTranslation(-x, 0, -z));
    result.push({ death, stance, key, pivot, shade: 1 - progress * .48, effort: 1 - fall });
  }
  return result;
}
