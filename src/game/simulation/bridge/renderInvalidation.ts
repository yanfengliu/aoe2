import type { EntityId, EntityRef } from 'civ-engine';

import { isStaticMemorableResourceType } from '../prototypeUnitRules';
import type { ResourceComponent } from '../types';
import type { GameWorld } from './pureHelpers';

/** Only these views can change between component edits (health, owner,
 * activity, wildlife). A farm counts as a building even though it also has
 * a resource. Query live IDs so recycled entities never inherit membership.
 * The adapter handles creation, removal, component edits and generations. */
function mutableViews(world: GameWorld): Set<EntityId> {
  const ids = new Set(world.query('unit'));
  for (const id of world.query('building')) ids.add(id);
  for (const id of world.query('resource')) {
    const resource = world.getComponent<ResourceComponent>(id, 'resource');
    if (resource && !isStaticMemorableResourceType(resource.resourceType)) ids.add(id);
  }
  return ids;
}

/** Queue the old and new selections plus externally changed views at the end
 * of output, before RenderAdapter receives this tick. A separate onDiff
 * listener would copy the entire diff just to discover these IDs. */
export function createRenderInvalidation(
  world: GameWorld,
  adapter: { invalidate(ids: Iterable<EntityId>): void },
  consumeExternalChange: () => boolean,
  getSelection: () => readonly EntityRef[],
): () => void {
  const selection = () => new Set(getSelection().map((ref) => ref.id));
  let selected = selection();
  return () => {
    const candidates = consumeExternalChange() ? mutableViews(world) : new Set<EntityId>();
    const nextSelection = selection();
    for (const id of selected) if (!nextSelection.has(id)) candidates.add(id);
    for (const id of nextSelection) if (!selected.has(id)) candidates.add(id);
    selected = nextSelection;
    if (candidates.size > 0) adapter.invalidate(candidates);
  };
}
