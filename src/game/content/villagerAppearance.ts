/** Appearance is a property of the displayed identity. Commands and saves
 * still refer to the single villager type. */
export const VILLAGER_MODELS = ['farmer', 'matron', 'villager'] as const;

export function villagerModel(id: number) {
  return VILLAGER_MODELS[id % VILLAGER_MODELS.length] ?? 'villager';
}
