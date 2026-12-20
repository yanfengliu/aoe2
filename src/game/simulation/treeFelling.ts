import type { ResourceComponent } from './types';

// The lumberjack's attack clip is two seconds with impact halfway
// through. After felling, the separate work clip lasts 1.5 seconds.
export const AXE_PERIOD_TICKS = 20;
export const TREE_FALL_TICKS = 9;
export const WOOD_WORK_MS = 1500;

export function standingTree(tree: ResourceComponent): boolean {
  // Partly harvested trees in older saves have no impact stamp.
  return tree.resourceType === 'tree' && !tree.treeFall && tree.amount === tree.maxAmount;
}

export function treeIsFalling(tree: ResourceComponent, tick: number): boolean {
  return !!tree.treeFall && tick < tree.treeFall.tick + TREE_FALL_TICKS;
}

// In saves from before felling, the first gather cycle could be well
// past the first strike, even fractional after an upgrade. A tree with
// no notch cannot already be on the second swing.
export function axeProgress(tree: ResourceComponent, progress: number): number {
  return !tree.notched && progress > AXE_PERIOD_TICKS / 2 ? 0 : Math.floor(progress);
}

export function nextChop(progress: number): number {
  const first = AXE_PERIOD_TICKS / 2;
  return progress <= first ? first : first + AXE_PERIOD_TICKS;
}
