import { METRE } from './worldScale';
import { Matrix4 } from 'three';
import type { ProjectedEntityView, ProjectedFrameView } from '../../game/simulation/types';
import { DEATH_FEED_WINDOW_TICKS } from '../voxel/aoeVoxelOverlayParts';
import { unitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import type { ArtworkId } from './artwork';
import { modelFor } from './modelSelection';

export interface LossPose {
  readonly entity: ProjectedEntityView;
  readonly key: ArtworkId;
  readonly pivot: Matrix4;
  readonly shade: number;
}

const empty: readonly LossPose[] = [];
const spin = new Matrix4();

/** The projector already filters the brief feed for witnesses. Never infer
 * a fall from a missing entity, which might have entered fog or a building.
 * Only the accepted tick and event determine the pose. */
export function lossPoses(frame: ProjectedFrameView | null): readonly LossPose[] {
  if (!frame?.recentUnitDeaths.length) return empty;
  const result: LossPose[] = [];
  for (const death of frame.recentUnitDeaths) {
    const progress = (frame.tick - death.tick) / DEATH_FEED_WINDOW_TICKS;
    if (progress < 0 || progress >= 1) continue;
    const { id, unitType, owner, size, tint, x, y } = death;
    const entity: ProjectedEntityView = {
      id,
      entityType: unitType,
      kind: 'unit',
      layer: 'unit',
      owner,
      size,
      tint,
      x: x - 0.5,
      y: y - 0.5,
      selected: false,
      isMemory: false,
      visualVariant: 'default',
      currentHp: 0,
      maxHp: 1,
      footprintWidth: 1,
      footprintHeight: 1,
    };
    const key = modelFor(entity);
    if (!key) continue;
    // A rider and mount lean together about the same ground pivot. The
    // unit renderer supplies their original proportions and seated pose.
    const profile = unitVisualProfile(unitType);
    const ship = profile?.role === 'ship';
    const lift = profile?.role === 'siege' || ship ? 0.115 : 0.22 * METRE;
    const yaw = (((id * 2654435761) >>> 16) % 628) / 100;
    const t = Math.min(1, progress / 0.65);
    const angle = (ship ? 0.82 : 1.47) * t * t * (3 - 2 * t);
    const sink = ship ? 1.6 * progress ** 1.7 : Math.max(0, progress - 0.61) ** 2 * 4.9;
    const pivot = new Matrix4()
      .makeRotationY(yaw)
      .multiply(spin.makeRotationZ(id % 2 ? -angle : angle))
      .setPosition(x, Math.sin(angle) * lift - sink, y)
      .multiply(spin.makeTranslation(-x, 0, -y));
    result.push({ entity, key, pivot, shade: 1 - progress * 0.48 });
  }
  return result;
}
