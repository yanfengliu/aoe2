// @vitest-environment jsdom
// Exercise createApp's actual pause wiring and scheduled game frames without
// GPU/audio or the rest of the HUD. Browser coverage also uses real clicks.
import type { HudController } from '../../src/ui/hud/createHudController';
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReplayController, ReplayControllerConfig } from '../../src/game/replay/ReplayController';
import type { AoeVoxelWorldRendererOptions } from '../../src/rendering/voxel/AoeVoxelWorldRenderer';
import type { GameMenuDeps } from '../../src/ui/hud/gameMenu';
import { FakeRuntime } from '../rendering/helpers/fakeVoxelRuntime';
import { recordCommandReplayFixture } from '../replay/replayCommandHelpers';
import { createApp } from '../../src/app/bootstrap/createApp';
import type { AoeVoxelGameView } from '../../src/app/AoeVoxelGameView';
import type { MarkerListPanelConfig } from '../../src/ui/annotation/MarkerListPanel';

let markerDeps: MarkerListPanelConfig;
vi.mock('../../src/ui/annotation/MarkerListPanel', async load => {
  const actual = await load<typeof import('../../src/ui/annotation/MarkerListPanel')>();
  return { ...actual, createMarkerListPanel(config: MarkerListPanelConfig) {
    markerDeps = config;
    return actual.createMarkerListPanel(config);
  } };
});

function latch() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

let replay: ReplayController;
let view: AoeVoxelGameView;
vi.mock('../../src/rendering/voxel/AoeVoxelWorldRenderer', async (load) => {
  const actual = await load<typeof import('../../src/rendering/voxel/AoeVoxelWorldRenderer')>();
  return { ...actual, AoeVoxelWorldRenderer: class extends actual.AoeVoxelWorldRenderer {
    constructor(options: AoeVoxelWorldRendererOptions) {
      super({ ...options, createRuntime: () => new FakeRuntime() });
    }
  } };
});
vi.mock('../../src/game/replay/ReplayController', async (load) => {
  const actual = await load<typeof import('../../src/game/replay/ReplayController')>();
  return { ...actual, createReplayController(config: ReplayControllerConfig) {
    replay = actual.createReplayController(config);
    return replay;
  } };
});
vi.mock('../../src/ui/hud/createHudController', async () => {
  const { createGameMenu } = await import('../../src/ui/hud/gameMenu');
  return { createHudController(root: HTMLElement, deps: GameMenuDeps) {
    root.innerHTML = '<button data-hud="menu-button"></button><div data-hud="game-menu" hidden>'
      + '<button data-hud="menu-resume"></button></div>';
    const menu = createGameMenu(root, deps);
    return {
      toastHandle: { showToast: vi.fn(), clear: vi.fn() }, destroy: menu.destroy,
      buildShortcuts: { isOpen: () => false, dismiss: vi.fn() } satisfies HudController['buildShortcuts'],
      isMatchResultOpen: () => false, dismissMatchResult: vi.fn(),
      isGameMenuOpen: menu.isOpen, closeGameMenu: menu.close, toggleGameMenu: menu.toggle,
    };
  } };
});
vi.mock('../../src/audio/mountGameAudio', () => ({ WORLD_LOADED_EVENT: 'world-loaded', mountGameAudio: () => ({
  dispose: vi.fn(), getLastHomeAttackPosition: () => null,
}) }));

const frames: FrameRequestCallback[] = [];
const f3 = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F3' }));
const tick = () => window.__AOE2_TEST__!.getHudState().tick;
function frame(timestamp: number) {
  expect(frames.length).toBeGreaterThan(0);
  for (const draw of frames.splice(0)) draw(timestamp);
  expect(view.getFrameHalt()).toBeNull();
}

beforeEach(async () => {
  document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  view = await createApp();
  window.__AOE2_TEST__!.setPaused(true);
  frame(1000);
});
afterEach(async () => {
  replay?.exitReplay();
  view?.destroy();
  await new Promise((resolve) => setTimeout(resolve, 0));
  frames.length = 0;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('application pause ownership', () => {
  it('holds a loaded world until its recorder attaches, even when the player closes the menu first', async () => {
    const api = window.__AOE2_TEST__!;
    const stop = markerDeps.recording.stop.bind(markerDeps.recording);
    const finishing = latch();
    const release = latch();
    vi.spyOn(markerDeps.recording, 'stop').mockImplementationOnce(async () => {
      finishing.resolve();
      await release.promise;
      await stop();
    });
    const before = tick();
    document.querySelector<HTMLButtonElement>('[data-hud="menu-button"]')!.click();
    const load = api.replay.seedPriorSession();
    await Promise.race([finishing.promise, load]);
    document.querySelector<HTMLButtonElement>('[data-hud="menu-resume"]')!.click();
    api.setPaused(false);
    try {
      frame(1200);
      frame(1400);
      expect(tick()).toBe(before);
      expect(window.advanceTime!(100).refusedBecause).toBe('paused');
    } finally {
      release.resolve();
      await load;
    }
    expect(api.agent.getRecorderBundle().metadata.startTick).toBe(before);
    frame(1600);
    frame(1800);
    expect(tick()).toBeGreaterThan(before);
  });

  it.each(['dialog', 'load', 'second marker', 'stale rejection'])(
    'ignores an outstanding marker replay when superseded by a %s', async (source) => {
      type Bundle = Awaited<ReturnType<typeof markerDeps.recording.loadPriorSessionBundle>>;
      const release = latch();
      const load = vi.spyOn(markerDeps.recording, 'loadPriorSessionBundle');
      load.mockImplementationOnce(async () => {
        await release.promise;
        if (source === 'stale rejection') throw new Error('late IDB failure');
        return recordCommandReplayFixture().bundle as unknown as Bundle;
      });
      const old = markerDeps.onReplayPriorSession!('older');
      if (source === 'load') {
        await window.__AOE2_TEST__!.replay.seedPriorSession();
      } else if (source === 'second marker') {
        load.mockResolvedValueOnce(recordCommandReplayFixture(1).bundle as unknown as Bundle);
        await markerDeps.onReplayPriorSession!('newer');
      } else {
        window.__AOE2_TEST__!.replay.openReplayLoadDialog();
      }
      release.resolve();
      await old;
      if (source === 'second marker') {
        expect(replay.bundle?.ticks.length).toBe(1);
      } else {
        expect(replay.mode).toBe('live');
      }
    });

  it.each(['menu', 'F3', 'replay'])('holds scheduled frames after %s resumes, until the test releases its pause', (owner) => {
    const before = tick();
    if (owner === 'menu') {
      document.querySelector<HTMLButtonElement>('[data-hud="menu-button"]')!.click();
      expect(window.advanceTime!(100).refusedBecause).toBe('paused');
      document.querySelector<HTMLButtonElement>('[data-hud="menu-resume"]')!.click();
    } else if (owner === 'F3') {
      f3();
      expect(window.advanceTime!(100).refusedBecause).toBe('paused');
      f3();
    } else {
      replay.enterReplay(recordCommandReplayFixture().bundle);
      expect(window.advanceTime!(100).refusedBecause).toBe('replay');
      replay.exitReplay();
    }

    expect(JSON.parse(window.render_game_to_text!())).toMatchObject({ paused: true, mode: 'live', tick: before });
    frame(1200);
    frame(1400);
    expect(tick()).toBe(before);
    expect(window.advanceTime!(100).ticksAdvanced).toBe(1);
    frame(1600);
    expect(tick()).toBe(before + 1);
    window.__AOE2_TEST__!.setPaused(false);
    frame(1800);
    expect(tick()).toBeGreaterThan(before + 1);
    expect(JSON.parse(window.render_game_to_text!()).paused).toBe(false);
  });

  it.each([
    { player: false, automation: false },
    { player: false, automation: true },
    { player: true, automation: false },
    { player: true, automation: true },
  ])('isolates replay menu and F3 input from live player=$player and test=$automation pauses', ({ player, automation }) => {
    const api = window.__AOE2_TEST__!;
    api.setPaused(automation);
    if (player) f3();
    const before = tick();
    replay.enterReplay(recordCommandReplayFixture().bundle);
    document.querySelector<HTMLButtonElement>('[data-hud="menu-button"]')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(replay.mode).toBe('replay');
    f3();
    api.setPaused(!automation);
    expect(window.advanceTime!(100).refusedBecause).toBe('replay');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(JSON.parse(window.render_game_to_text!())).toMatchObject({
      mode: 'live', tick: before, paused: player || automation,
    });
    frame(1200);
    if (player || automation) expect(tick()).toBe(before);
    else expect(tick()).toBeGreaterThan(before);
    expect(window.advanceTime!(100).refusedBecause).toBe(player ? 'paused' : null);

    api.setPaused(false);
    const after = tick();
    if (player) {
      frame(1400);
      expect(tick()).toBe(after);
      f3();
    }
    frame(1600);
    expect(tick()).toBeGreaterThan(after);
    expect(JSON.parse(window.render_game_to_text!()).paused).toBe(false);
  });

  it('keeps an F3 pause when automation resumes and accepts the player’s subsequent resume', () => {
    const before = tick();
    f3();
    window.__AOE2_TEST__!.setPaused(false);
    frame(1200);
    expect(tick()).toBe(before);
    expect(window.advanceTime!(100).refusedBecause).toBe('paused');
    f3();
    frame(1400);
    expect(tick()).toBeGreaterThan(before);
  });
});
