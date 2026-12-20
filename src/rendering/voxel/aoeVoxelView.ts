import type { ProjectedEntityView } from '../../game/simulation/types';

// Adapter callers can update the same object between frames. Retain the
// exact optional keys, including absent vs explicitly undefined fields.
// Keep using the live view for this frame's animation and work direction.
export function snapshotView(view: ProjectedEntityView): ProjectedEntityView {
  const copy = { ...view };
  if (copy.treeFall) copy.treeFall = { ...copy.treeFall };
  if (copy.attackAnimation) copy.attackAnimation = { ...copy.attackAnimation };
  if (copy.workTarget) copy.workTarget = { ...copy.workTarget };
  return copy;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) return false;
  }
  return true;
}

/** Field by field, nested values included: a view that differs anywhere is a different view. */
export function sameView(a: ProjectedEntityView, b: ProjectedEntityView): boolean {
  return sameValue(a, b);
}
