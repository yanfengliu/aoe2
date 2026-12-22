/** Replays advertise the resolver they used, including across a fork. */
export function victorySystem(individual = false): string {
  return individual ? 'prototypeWinConditionResolver' : 'prototypeTeamVictory';
}
