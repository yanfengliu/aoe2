import { Matrix4, Vector3 } from 'three';
import { TREE_FALL_TICKS } from '../../game/simulation/treeFelling';
import { TPS } from '../../game/simulation/prototypeScenario';
import type { ProjectedEntityView } from '../../game/simulation/types';

const axis = new Vector3(1, 0, 1).normalize();
const rotation = new Matrix4();

// Select a single model for both the visible surface and the pick. Keep
// the original species, scale and yaw until the crown reaches the ground.
export function fallingTree(tree: ProjectedEntityView, ms: number): ProjectedEntityView {
  if (!tree.treeFall || tree.isMemory || ms * TPS / 1000 >= tree.treeFall.tick + TREE_FALL_TICKS) return tree;
  return { ...tree, woodPile: undefined };
}

export function tipTrunk(matrix: Matrix4, tree: ProjectedEntityView, ms: number): void {
  if (!tree.treeFall || tree.woodPile || tree.isMemory) return;
  const t = Math.max(0, ms * TPS / 1000 - tree.treeFall.tick) / TREE_FALL_TICKS;
  const angle = (tree.treeFall.right ? -1 : 1) * 1.49 * t * (.22 + .78 * t);
  // Rotate about the root in world space, independent of the species yaw.
  const { 12: x, 13: y, 14: z } = matrix.elements;
  matrix.premultiply(rotation.makeRotationAxis(axis, angle)).setPosition(x, y, z);
}
