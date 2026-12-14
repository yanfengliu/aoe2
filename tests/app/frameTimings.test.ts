// Driven intervals, not a wall-clock budget or a test of the GPU.
import { describe, expect, it } from 'vitest';
import { FrameTimings } from '../../src/app/frameTimings';

describe('render frame timings', () => {
  it('counts frames over elapsed time and uses the nearest rank for p95', () => {
    const frames = new FrameTimings();
    expect(frames.read()).toBeNull();
    for (let i = 0; i < 18; i++) frames.record(10);
    frames.record(20);
    frames.record(800); // a real stall must survive the simulation delta clamp
    expect(frames.read()).toEqual({ samples: 20, fps: 20, p95Ms: 20 });
    expect(frames.read()).toEqual({ samples: 20, fps: 20, p95Ms: 20 });
  });

  it('forgets old intervals, ignores unusable samples, and resets when the page hides', () => {
    const frames = new FrameTimings();
    for (let i = 0; i < 50; i++) frames.record(300);
    // Reading must not sort the live ring and change which interval is evicted.
    for (let i = 0; i < 70; i++) frames.record(8);
    expect(frames.read()?.p95Ms).toBe(300);
    for (let i = 0; i < 50; i++) frames.record(8);
    for (const invalid of [0, -10, Number.NaN, Infinity]) frames.record(invalid);
    expect(frames.read()).toEqual({ samples: 120, fps: 125, p95Ms: 8 });
    frames.reset();
    expect(frames.read()).toBeNull();
    frames.record(16);
    expect(frames.read()).toEqual({ samples: 1, fps: 62.5, p95Ms: 16 });
  });
});
