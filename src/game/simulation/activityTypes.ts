/** Activity in the selection panel, in display priority order. A mixed
 * selection shows urgent orders before productive work, then transitions
 * and idle units. Use the same vocabulary for single units and groups. */
export const activityPriority = {
  attacking: 0,
  'attacking ground': 0,
  'attack move': 0,
  patrolling: 0,
  building: 1,
  repairing: 1,
  gathering: 1,
  felling: 1,
  slaughtering: 1,
  hunting: 1,
  'dropping off': 1,
  trading: 1,
  'under construction': 2,
  training: 2,
  researching: 2,
  'waiting for housing': 2,
  'population limit': 2,
  'garrison full': 2,
  'exit blocked': 2,
  healing: 3,
  converting: 3,
  retrieving: 3,
  carrying: 3,
  moving: 4,
  garrisoning: 4,
  packing: 4,
  unpacking: 4,
  resting: 4,
  idle: 5,
} as const;

export type ActivityVerb = keyof typeof activityPriority;

export interface ActivityTarget {
  kind: 'unit' | 'building' | 'resource' | 'relic' | 'economy-resource' | 'technology';
  type: string;
}

export interface ActivityPayload {
  verb: ActivityVerb;
  target: ActivityTarget | null;
}
