// The soundtrack keeps musical time even when the simulation is paused
// or sped up. Queue just one bar at a time so a new attack can change
// the next one. A long suspension never causes catch-up playback.
export function createScoreClock(schedule: (index: number, battle: boolean, at: number) => number) {
  let battleUntil = 0;
  let next = 0;
  let index = 0;
  return {
    raid(now: number) {
      battleUntil = now + 12;
    },
    step(now: number) {
      if (now + 0.33 < next) return;
      const at = Math.max(next, now + 0.04);
      next = at + schedule(index++, at < battleUntil, at);
    },
    reset() {
      battleUntil = 0;
      next = 0;
      index = 0;
    },
  };
}
