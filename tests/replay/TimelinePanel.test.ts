// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import type { Marker, SessionMetadata, TickFailure } from 'civ-engine';

import {
  createReplayController,
} from '../../src/game/replay/ReplayController';
import { createHotkeyRegistry } from '../../src/game/control/HotkeyRegistry';
import { registerReplayHotkeys } from '../../src/game/replay/ReplayHotkeys';
import type { SimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { recordCommandReplayFixture } from './replayCommandHelpers';
import {
  createTimelinePanel,
  replayTimelineUpperBound,
} from '../../src/game/replay/TimelinePanel';
import type {
  ReplayBundle,
  ReplayController,
  ReplayMode,
  ReplayModeListener,
  ReplayTickListener,
} from '../../src/game/replay/ReplayController';

function metadata(overrides: Partial<SessionMetadata> = {}): SessionMetadata {
  return {
    sessionId: 'timeline-test',
    engineVersion: 'test',
    nodeVersion: 'test',
    recordedAt: new Date(0).toISOString(),
    startTick: 0,
    endTick: 100,
    persistedEndTick: 100,
    durationTicks: 100,
    sourceKind: 'session',
    ...overrides,
  };
}

function marker(overrides: Partial<Marker> = {}): Marker {
  return {
    id: 'm-1',
    tick: 25,
    kind: 'annotation',
    provenance: 'game',
    createdAt: new Date(0).toISOString(),
    text: 'Scout rush spotted',
    data: { author: 'human', severity: 'warning', category: 'combat' },
    ...overrides,
  } as Marker;
}

function tickFailure(overrides: Partial<TickFailure> = {}): TickFailure {
  return {
    schemaVersion: 1,
    tick: 71,
    phase: 'systems',
    subsystem: 'test',
    code: 'boom',
    message: 'sim failed',
    commandType: null,
    submissionSequence: null,
    systemName: null,
    details: null,
    error: null,
    ...overrides,
  };
}

function bundle(overrides: Partial<ReplayBundle> = {}): ReplayBundle {
  return {
    schemaVersion: 1,
    metadata: metadata(),
    initialSnapshot: {} as ReplayBundle['initialSnapshot'],
    ticks: [],
    commands: [
      { sequence: 1, submissionTick: 0, type: 'unit.move', data: {}, result: { accepted: true } },
    ],
    executions: [],
    failures: [],
    snapshots: [],
    markers: [],
    attachments: [],
    ...overrides,
  } as ReplayBundle;
}

class FakeReplayController implements ReplayController {
  mode: ReplayMode = 'live';
  currentTick = 0;
  bundleMetadata: SessionMetadata | null = null;
  bundle: ReplayBundle | null = null;
  world = null;
  playing = false;

  readonly enterReplay = vi.fn((nextBundle: ReplayBundle, atTick = nextBundle.metadata.startTick) => {
    this.mode = 'replay';
    this.bundle = nextBundle;
    this.bundleMetadata = nextBundle.metadata;
    this.currentTick = atTick;
    this.emitMode();
    this.emitTick();
  });

  readonly exitReplay = vi.fn(() => {
    this.mode = 'live';
    this.playing = false;
    this.bundle = null;
    this.bundleMetadata = null;
    this.emitMode();
    this.emitTick();
  });

  readonly scrubTo = vi.fn((tick: number) => {
    this.currentTick = tick;
    this.emitTick();
  });

  readonly commitPendingScrub = vi.fn();
  readonly stepForward = vi.fn(() => this.scrubTo(this.currentTick + 1));
  readonly stepBackward = vi.fn(() => this.scrubTo(this.currentTick - 1));
  readonly jumpToMarker = vi.fn((markerId: string) => {
    const found = this.bundle?.markers.find((candidate) => candidate.id === markerId);
    if (found) this.scrubTo(found.tick);
  });
  readonly play = vi.fn(() => {
    this.playing = true;
  });
  readonly pause = vi.fn(() => {
    this.playing = false;
  });
  readonly isPlaying = vi.fn(() => this.playing);

  // replay-fog-owner surface. Mirrors the real controller: cycling
  // re-emits the (unchanged) tick so panels re-render their label.
  fogOwner = 1;
  candidates: number[] = [1, 2];
  readonly fogOwnerCandidates = vi.fn(() => this.candidates);
  readonly setFogOwner = vi.fn((owner: number) => {
    this.fogOwner = owner;
    this.emitTick();
  });
  readonly cycleFogOwner = vi.fn(() => {
    const index = this.candidates.indexOf(this.fogOwner);
    this.setFogOwner(this.candidates[(index + 1) % this.candidates.length]!);
  });

  private readonly modeListeners = new Set<ReplayModeListener>();
  private readonly tickListeners = new Set<ReplayTickListener>();

  onModeChange(listener: ReplayModeListener): () => void {
    this.modeListeners.add(listener);
    return () => this.modeListeners.delete(listener);
  }

  onTickChange(listener: ReplayTickListener): () => void {
    this.tickListeners.add(listener);
    return () => this.tickListeners.delete(listener);
  }

  private emitMode(): void {
    for (const listener of this.modeListeners) listener(this.mode);
  }

  private emitTick(): void {
    for (const listener of this.tickListeners) listener(this.currentTick);
  }
}

function mountPanel(controller = new FakeReplayController()): {
  controller: FakeReplayController;
  host: HTMLElement;
  panel: ReturnType<typeof createTimelinePanel>;
} {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const panel = createTimelinePanel({ controller });
  panel.mount(host);
  return { controller, host, panel };
}

describe('Phase 3C - TimelinePanel', () => {
  it.each(['step-forward', 'step-back', 'marker', 'hotspot', 'Home', 'End', 'coalesced range'] as const)('shows paused controls after the real controller handles %s during playback', (operation) => {
    const { bridge: liveBridge, bundle: recorded } = recordCommandReplayFixture();
    const endTick = recorded.metadata.endTick;
    const replayBundle = { ...recorded,
      markers: [marker({ id: 'end', tick: endTick })],
      // Pin one diagnostic duration outlier; the game commands/world stay recorded.
      ticks: recorded.ticks.map((tick) => ({ ...tick, metrics: {
        tick: tick.tick, entityCount: 0, componentStoreCount: 0,
        simulation: { tps: 10, tickBudgetMs: 100 },
        commandStats: { pendingBeforeTick: 0, processed: 0 }, systems: [],
        query: { calls: 0, cacheHits: 0, cacheMisses: 0, results: 0, membershipChecks: 0 },
        spatial: { explicitSyncs: 0 },
        durationMs: { total: tick.tick === endTick ? 5000 : 1, commands: 0, systems: 0, resources: 0, diff: 0 },
      } })),
    };
    let current: SimulationBridge = liveBridge;
    const scheduler = { request: vi.fn(() => 1), cancel: vi.fn() };
    const controller = createReplayController({
      bridgeCell: { current: () => current, replace: (incoming) => { current = incoming; } },
      isLivePaused: () => false, scheduler,
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const panel = createTimelinePanel({ controller });
    panel.mount(host);
    const hotkeys = createHotkeyRegistry({ target: document });
    const replayHotkeys = registerReplayHotkeys({ controller, panel, hotkeys });
    try {
      controller.enterReplay(replayBundle, endTick - 1);
      const playToggle = host.querySelector<HTMLButtonElement>('[data-testid="timeline-play-toggle"]')!;
      playToggle.click();
      expect(playToggle.textContent).toBe('Pause');
      expect(controller.isPlaying()).toBe(true);
      const onTick = vi.fn();
      controller.onTickChange(onTick);
      if (operation === 'Home' || operation === 'End') {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: operation, bubbles: true }));
      } else if (operation === 'coalesced range') {
        const range = host.querySelector<HTMLInputElement>('[data-testid="timeline-range"]')!;
        range.value = String(endTick);
        range.dispatchEvent(new Event('input', { bubbles: true }));
        range.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        const control = operation === 'marker' ? 'timeline-marker-pin'
          : operation === 'hotspot' ? 'timeline-hotspot-pin' : `timeline-${operation}`;
        const button = host.querySelector<HTMLButtonElement>(`[data-testid="${control}"]`);
        expect(button).not.toBeNull();
        expect(button!.disabled).toBe(false);
        button!.click();
      }
      expect(controller.isPlaying()).toBe(false);
      expect(onTick).toHaveBeenCalledTimes(operation === 'coalesced range' ? 2 : 1);
      expect(playToggle.textContent).toBe('Play');
      expect(playToggle.getAttribute('aria-label')).toBe('Play replay playback');
      const expectedTick = operation === 'Home' ? recorded.metadata.startTick
        : operation === 'step-back' ? endTick - 2 : endTick;
      expect(controller.currentTick).toBe(expectedTick);
      expect(playToggle.disabled).toBe(expectedTick === endTick);
      expect(host.querySelector('[data-testid="timeline-tick"]')!.textContent).toBe(`${expectedTick} / ${endTick}`);
      expect(scheduler.cancel).toHaveBeenCalledTimes(1);
    } finally {
      replayHotkeys.dispose();
      hotkeys.dispose();
      panel.dispose();
      controller.exitReplay();
      host.remove();
    }
  });

  it('formats the generated source once, retains the exact title and leaves a still timeline untouched', () => {
    const { controller, host, panel } = mountPanel();
    const source = host.querySelector<HTMLElement>('[data-testid="timeline-source"]')!;
    const label = 'aoe2-session-2026-11-11T12:34:56.011Z';
    controller.enterReplay(bundle({ metadata: metadata({ sourceLabel: label }) }), 7);
    expect(source.textContent).toMatch(/^Nov \d{1,2}, 2026.*:\d\d:\d\d$/);
    expect(source.title).toBe(label);
    expect(host.querySelector<HTMLElement>('[data-testid="timeline-clock"]')!.title).toBe(label);

    const observer = new MutationObserver(() => {});
    observer.observe(host, { subtree: true, attributes: true, childList: true, characterData: true });
    for (let n = 0; n < 10; n++) panel.refresh();
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
    for (const sourceLabel of ['aoe2-session-tournament', 'aoe2-session-2026-02-30T12:34:56.011Z', 'St. George']) {
      controller.enterReplay(bundle({ metadata: metadata({ sourceLabel }) }), 12);
      expect(source.textContent).toBe(sourceLabel);
      expect(source.title).toBe(sourceLabel);
    }
    panel.dispose();
  });

  it('stays hidden outside replay mode and renders replay ticks, marker pins, and hotspot pins after entry', () => {
    const { controller, host, panel } = mountPanel();
    const replayBundle = bundle({
      metadata: metadata({ endTick: 120, persistedEndTick: 120, durationTicks: 120 }),
      markers: [
        marker({ id: 'm-combat', tick: 24, data: { author: 'agent', category: 'combat' } }),
      ],
      failures: [
        tickFailure(),
      ],
    });

    const root = host.querySelector<HTMLElement>('[data-testid="timeline-panel"]')!;
    expect(root.hidden).toBe(true);

    controller.enterReplay(replayBundle, 10);

    expect(root.hidden).toBe(false);
    expect(host.querySelector('[data-testid="timeline-tick"]')!.textContent).toBe('10 / 120');
    expect(host.querySelectorAll('[data-testid="timeline-marker-pin"]').length).toBe(1);
    expect(host.querySelector<HTMLElement>('[data-testid="timeline-marker-pin"]')!.dataset.markerCategory).toBe('combat');
    expect(host.querySelectorAll('[data-testid="timeline-hotspot-pin"]').length).toBe(1);
    expect(host.querySelector<HTMLElement>('[data-testid="timeline-hotspot-pin"]')!.dataset.hotspotSeverity).toBe('high');

    panel.dispose();
  });

  it('coalesces range drags and commits on change', () => {
    const { controller, host, panel } = mountPanel();
    controller.enterReplay(bundle(), 0);
    const range = host.querySelector<HTMLInputElement>('[data-testid="timeline-range"]')!;

    range.value = '42';
    range.dispatchEvent(new Event('input', { bubbles: true }));

    expect(controller.scrubTo).toHaveBeenLastCalledWith(42, { coalesce: true });
    expect(host.querySelector('[data-testid="timeline-tick"]')!.textContent).toBe('42 / 100');
    expect(host.querySelector('[data-testid="timeline-clock"]')?.textContent).toBe('00:04 / 00:10');
    expect(host.querySelector('[data-testid="timeline-range"]')?.getAttribute('aria-valuetext')).toContain('00:04');

    range.dispatchEvent(new Event('change', { bubbles: true }));

    expect(controller.commitPendingScrub).toHaveBeenCalledTimes(1);

    panel.dispose();
  });

  it('routes buttons and pins to ReplayController actions', () => {
    const { controller, host, panel } = mountPanel();
    controller.enterReplay(bundle({
      markers: [marker({ id: 'm-econ', tick: 33, data: { category: 'economy' } })],
      failures: [
        tickFailure({
          tick: 70,
          code: 'command_failed',
          message: 'command failed',
        }),
      ],
    }), 10);

    host.querySelector<HTMLButtonElement>('[data-testid="timeline-step-back"]')!.click();
    host.querySelector<HTMLButtonElement>('[data-testid="timeline-step-forward"]')!.click();
    host.querySelector<HTMLButtonElement>('[data-testid="timeline-play-toggle"]')!.click();
    host.querySelector<HTMLButtonElement>('[data-testid="timeline-exit"]')!.click();

    expect(controller.stepBackward).toHaveBeenCalledTimes(1);
    expect(controller.stepForward).toHaveBeenCalledTimes(1);
    expect(controller.play).toHaveBeenCalledTimes(1);
    expect(controller.exitReplay).toHaveBeenCalledTimes(1);

    controller.enterReplay(bundle({ markers: [marker({ id: 'm-econ', tick: 33 })] }), 0);
    host.querySelector<HTMLButtonElement>('[data-testid="timeline-marker-pin"]')!.click();
    expect(controller.jumpToMarker).toHaveBeenCalledWith('m-econ');

    panel.dispose();
  });

  it('does not rebuild static marker and hotspot pins on tick-only updates', () => {
    const { controller, host, panel } = mountPanel();
    controller.enterReplay(bundle({
      markers: [marker({ id: 'm-econ', tick: 33 })],
      failures: [tickFailure({ tick: 70 })],
    }), 10);
    const markerPin = host.querySelector<HTMLButtonElement>('[data-testid="timeline-marker-pin"]')!;
    const hotspotPin = host.querySelector<HTMLButtonElement>('[data-testid="timeline-hotspot-pin"]')!;

    controller.scrubTo(20);

    expect(host.querySelector<HTMLButtonElement>('[data-testid="timeline-marker-pin"]')).toBe(markerPin);
    expect(host.querySelector<HTMLButtonElement>('[data-testid="timeline-hotspot-pin"]')).toBe(hotspotPin);

    panel.dispose();
  });

  it('disables controls and pins that would advance a bundle without command payloads', () => {
    const { controller, host, panel } = mountPanel();
    controller.enterReplay(bundle({
      commands: [],
      metadata: metadata({ startTick: 0, endTick: 20, persistedEndTick: 20, durationTicks: 20 }),
      markers: [marker({ id: 'm-late', tick: 12 })],
      failures: [tickFailure({ tick: 15 })],
    }), 0);

    host.querySelector<HTMLButtonElement>('[data-testid="timeline-play-toggle"]')!.click();
    host.querySelector<HTMLButtonElement>('[data-testid="timeline-step-forward"]')!.click();
    host.querySelector<HTMLButtonElement>('[data-testid="timeline-marker-pin"]')!.click();
    host.querySelector<HTMLButtonElement>('[data-testid="timeline-hotspot-pin"]')!.click();

    expect(host.querySelector<HTMLButtonElement>('[data-testid="timeline-play-toggle"]')!.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('[data-testid="timeline-step-forward"]')!.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('[data-testid="timeline-marker-pin"]')!.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('[data-testid="timeline-hotspot-pin"]')!.disabled).toBe(true);
    expect(controller.play).not.toHaveBeenCalled();
    expect(controller.stepForward).not.toHaveBeenCalled();
    expect(controller.jumpToMarker).not.toHaveBeenCalled();
    expect(controller.scrubTo).not.toHaveBeenCalled();

    panel.dispose();
  });

  it('disables marker and hotspot pins beyond the capped replay range', () => {
    const { controller, host, panel } = mountPanel();
    controller.enterReplay(bundle({
      metadata: metadata({
        startTick: 0,
        endTick: 100,
        persistedEndTick: 100,
        durationTicks: 100,
        failedTicks: [50],
      }),
      markers: [marker({ id: 'm-after-failure', tick: 80 })],
      failures: [tickFailure({ tick: 50 })],
    }), 0);

    const markerPin = host.querySelector<HTMLButtonElement>('[data-testid="timeline-marker-pin"]')!;
    const hotspotPin = host.querySelector<HTMLButtonElement>('[data-testid="timeline-hotspot-pin"]')!;
    markerPin.click();
    hotspotPin.click();

    expect(markerPin.disabled).toBe(true);
    expect(hotspotPin.disabled).toBe(true);
    expect(controller.jumpToMarker).not.toHaveBeenCalled();
    expect(controller.scrubTo).not.toHaveBeenCalled();

    panel.dispose();
  });

  it('uses persistedEndTick and failedTicks to cap the timeline', () => {
    expect(replayTimelineUpperBound(metadata({
      endTick: 100,
      persistedEndTick: 80,
      durationTicks: 100,
      incomplete: true,
    }))).toBe(80);
    expect(replayTimelineUpperBound(metadata({
      endTick: 100,
      persistedEndTick: 100,
      failedTicks: [60, 90],
    }))).toBe(59);
  });
});

// replay-fog-owner: the controls row carries a fog-perspective toggle.
describe('TimelinePanel fog owner toggle', () => {
  it('renders the current fog owner and cycles on click', () => {
    const { controller, host } = mountPanel();
    controller.enterReplay(bundle());
    const button = host.querySelector<HTMLButtonElement>('[data-testid="timeline-fog-owner"]')!;
    expect(button.textContent).toBe('Fog: P1');
    expect(button.disabled).toBe(false);

    button.click();

    expect(controller.cycleFogOwner).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe('Fog: P2');
  });

  it('disables the toggle when the replay has fewer than two players', () => {
    const controller = new FakeReplayController();
    controller.candidates = [1];
    const { host } = mountPanel(controller);
    controller.enterReplay(bundle());
    const button = host.querySelector<HTMLButtonElement>('[data-testid="timeline-fog-owner"]')!;
    expect(button.textContent).toBe('Fog: P1');
    expect(button.disabled).toBe(true);
  });
});
