export function formatMatchTime(tick: number, ticksPerSecond: number): string {
  if (ticksPerSecond <= 0) {
    return '00:00';
  }

  const totalSeconds = Math.max(0, Math.floor(tick / ticksPerSecond));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// The simulation runs at 10 Hz. When a deadline falls between seconds,
// preserve the partial second in both the picker and the final score card.
export function formatTickLimit(ticks: number, ticksPerSecond: number): string {
  const remainder = ticks % ticksPerSecond;
  const fraction = remainder ? String(remainder / ticksPerSecond).slice(1) : '';
  return formatMatchTime(ticks, ticksPerSecond) + fraction;
}
