const localTime = new Intl.DateTimeFormat('en', {
  year: 'numeric', month: 'short', day: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export function localRecordingTime(recordedAt: string): string {
  const date = new Date(recordedAt);
  return Number.isFinite(date.getTime()) ? localTime.format(date) : 'Date unavailable';
}

/** Shorten only the exact default label produced by RecordingService.
 * Custom names and imported labels are player text. */
export function replaySourceCaption(source: string): string {
  const prefix = 'aoe2-session-';
  if (!source.startsWith(prefix) || source.length !== prefix.length + 24) return source;
  const text = source.slice(prefix.length);
  const date = new Date(text);
  return Number.isFinite(date.getTime()) && date.toISOString() === text
    ? localTime.format(date)
    : source;
}
