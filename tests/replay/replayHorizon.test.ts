import { describe, expect, it } from 'vitest';
import { createReplayController } from '../../src/game/replay/ReplayController';
import { recordCommandReplayFixture } from './replayCommandHelpers';

function ready() {
  const { bridge, bundle } = recordCommandReplayFixture();
  let active = bridge;
  const controller = createReplayController({
    isLivePaused: () => false,
    bridgeCell: { current: () => active, replace(next) { active = next; } },
  });
  return { controller, bundle, active: () => active };
}

describe('the browser uses the same recoverable time range as the inspector', () => {
  it.each([0, 1])('seeks past stale metadata from a complete recording with persisted tick %s', persisted => {
    const { controller, bundle } = ready();
    const last = bundle.metadata.endTick;
    expect(last).toBeGreaterThan(persisted);
    const legacy = { ...bundle, metadata: { ...bundle.metadata, endTick: 0, persistedEndTick: persisted } };
    controller.enterReplay(legacy);
    try {
      controller.scrubTo(last);
      expect(controller.currentTick).toBe(last);
      expect(controller.bundleMetadata?.durationTicks).toBe(last);
      controller.scrubTo(0);
      expect(controller.currentTick).toBe(0);
      expect(legacy.metadata.endTick).toBe(0);
    } finally {
      controller.exitReplay();
    }
  });

  it('caps an incomplete session at the last durable tick', () => {
    const { controller, bundle } = ready();
    controller.enterReplay({ ...bundle, metadata: { ...bundle.metadata, incomplete: true, persistedEndTick: 10 } });
    try {
      controller.scrubTo(75);
      expect(controller.currentTick).toBe(10);
    } finally {
      controller.exitReplay();
    }
  });

  it('keeps the current viewer on a corrupt extension of a legacy tail', () => {
    const { controller, bundle, active } = ready();
    controller.enterReplay(bundle, 2);
    const viewing = active();
    try {
      const ticks = bundle.ticks.map((tick, i) => i === 2 ? { ...tick, tick: bundle.metadata.endTick + 41 } : tick);
      expect(() => controller.enterReplay({ ...bundle, ticks })).toThrow(/tick entries missing/);
      expect(active()).toBe(viewing);
      expect(controller.currentTick).toBe(2);
    } finally {
      controller.exitReplay();
    }
  });
});
