// Only scheduled world frames enter this window. A synchronous hit test,
// screenshot or test draw has no independent display interval.
const WINDOW_SIZE = 120;

export class FrameTimings {
  private readonly intervals = new Float64Array(WINDOW_SIZE);
  private count = 0;
  private cursor = 0;

  record(elapsedMs: number): void {
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
    this.intervals[this.cursor] = elapsedMs;
    this.cursor = (this.cursor + 1) % WINDOW_SIZE;
    this.count = Math.min(WINDOW_SIZE, this.count + 1);
  }

  reset(): void {
    this.count = 0;
    this.cursor = 0;
  }

  // Only the open perf overlay asks for this. Sort a copy for nearest-rank
  // p95 and divide frame count by total elapsed time for the actual rate.
  read(): { samples: number; fps: number; p95Ms: number } | null {
    if (!this.count) return null;
    const intervals = this.intervals.slice(0, this.count).sort();
    const duration = intervals.reduce((sum, interval) => sum + interval, 0);
    return {
      samples: this.count,
      fps: 1000 * this.count / duration,
      p95Ms: intervals[Math.ceil(0.95 * this.count) - 1],
    };
  }
}
