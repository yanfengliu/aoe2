import { Matrix4, Vector3 } from 'three';
import type { ProjectedEntityView } from '../../game/simulation/types';
import { workpieceFor } from '../workpieceAim';
import type { GroundContacts } from './GroundContacts';
import type { ModelBatch } from './ModelBatch';

const scale = new Vector3();
const pose = new Matrix4();

export function drawWorkpiece(batch: ModelBatch, contacts: GroundContacts, view: ProjectedEntityView, ground: number): void {
  const piece = workpieceFor(view);
  if (!piece) return;
  const x = piece.x + .5, z = piece.y + .5;
  const yaw = Math.atan2(piece.dx, piece.dy) + (view.id % 7 - 3) * .17;
  pose.makeRotationY(yaw).scale(scale.set(.213, piece.height, .188)).setPosition(x, ground, z);
  contacts.put(x, ground, z, yaw, .26, .22);
  batch.put(piece.model, pose, 0xffffff, 1);
}
