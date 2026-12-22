// App-side audio mount (v0.3.109): builds the controller over the live
// bridge, defers AudioContext creation to the first user gesture (the
// browser autoplay rule — a context made earlier starts suspended and the
// first cue plays late or never), polls once per animation frame, and mounts
// the speaker toggle beside the idle-villager bell. One call from createApp.
// v0.3.229: it is also handed the HUD's toast, because the decision that
// sounds the horn is the one that shows the attack warning's words.
// It is also handed the replay controller's mode changes, because entering
// and leaving the replay viewer put a different world behind the bridge.

import type { ReplayController } from '../game/replay/ReplayController';
import type { SimulationBridge } from '../game/simulation/createSimulationBridge';
import { HUMAN_PLAYER_ID } from '../game/simulation/prototypeScenario';
import { createMatchMusic } from './matchMusic';
import { audioStorage, bindMusicControls } from './musicControls';
import { createGameAudioController } from './gameAudioController';
import { playProceduralCue } from './proceduralVoices';
import { startAmbience, type AmbienceHandle } from './proceduralAmbience';
import { primarySelectionRole } from './primarySelectionRole';
import type { UnitComponent } from '../game/simulation/types';
import { IDLE_BELL_BAR_GAP_PX } from '../ui/hud/idleVillagerBell';

export interface MountedGameAudio {
  getLastHomeAttackPosition(): { x: number; y: number } | null;
  dispose(): void;
}

// The speaker toggle stacks this far above the idle-villager bell's top edge.
const BELL_GAP_PX = 10;
// Where it sits until the bell exists to stack on (the bell's own fallback is
// 190px, so this is where both sat when they were fixed viewport offsets).
const FALLBACK_BOTTOM = '244px';

/** Dispatched on the HUD root when a save has been loaded (createApp's load
 *  path). The audio controller forgets the old world on it (v0.3.229). */
export const WORLD_LOADED_EVENT = 'aoe2:world-loaded';

// A GETTER, not the bridge: createApp swaps the bridge on save-load, and a
// captured reference would leave the horn listening to the dead world.
export function mountGameAudio(
  bridgeRef: () => SimulationBridge,
  hudRoot: HTMLElement,
  announce: (text: string, hitTick: number) => void,
  replay: Pick<ReplayController, 'onModeChange'>,
): MountedGameAudio {
  let context: AudioContext | null = null;
  let ambience: AmbienceHandle | null = null;
  let music: ReturnType<typeof createMatchMusic> | null = null;
  let stillUntil = 0;
  function ensureContext(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!context) {
      // The monitor and default output can change during a long match.
      // A failed device request must leave the controls and the game alive.
      try {
        context = new AudioContext();
      } catch {
        return null;
      }
      ambience = startAmbience(context);
      music = createMatchMusic(context);
    }
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    return context;
  }
  function releaseContext(): void {
    ambience?.dispose();
    ambience = null;
    music?.dispose();
    music = null;
    void context?.close();
    context = null;
  }

  const controller = createGameAudioController({
    humanPlayerId: HUMAN_PLAYER_ID,
    getCurrentAge: () => bridgeRef().getHudState().currentAge,
    getMatchOutcome: () => {
      const outcome = bridgeRef().getMatchState().outcome;
      return outcome === 'victory' || outcome === 'defeat' ? outcome : null;
    },
    // v0.3.217: the feed carries WHO was hit, so the warning rule reads it
    // directly. It used to be inferred by comparing the swing's target cell
    // against every own building and villager within one cell — which could
    // never match a 4x4 building, because a building's target cell is its
    // visual centre and its render entity's is its origin, 1.5 cells apart.
    // v0.3.235: the feed is every BLOW that lands (playerHitFeed.ts), not the
    // swing feed, which records only a unit's swing: a Town Centre, tower or
    // Castle shooting a villager, a stone's blast and a bombardment of the
    // ground warned of nothing (defect register 2026-09-24).
    getRecentAttacks: () => bridgeRef().getRecentPlayerHits(),
    getResearchedCount: () => {
      const rows = bridgeRef().world.getState('aoe2.researchedTechnologies') as
        | ReadonlyArray<[number, string[]]>
        | undefined;
      return new Map(rows ?? []).get(HUMAN_PLAYER_ID)?.length ?? 0;
    },
    getTownBellRings: () => bridgeRef().getTownBellRings(),
    getOrderAcks: () => bridgeRef().getOrderAcks(),
    // The primary unit's own voice, not the group's type (work 142).
    getPrimarySelection: () => primarySelectionRole(
      bridgeRef().getSelectionState(),
      (id) => bridgeRef().world.getComponent<UnitComponent>(id, 'unit')?.unitType,
    ),
    getCountdownActive: () => {
      const match = bridgeRef().getMatchState();
      if ('leadingCountdown' in match && match.leadingCountdown !== undefined) {
        const clock = match.leadingCountdown;
        return clock ? `${clock.kind}:${clock.owner}` : false;
      }
      return match.wonderCountdownTicks !== null || match.relicCountdownTicks !== null;
    },
    playCue: (cue) => {
      // A world may already contain selected units or an active countdown.
      // Observe those changes silently until a gesture unlocks the device.
      if (!context) return;
      music?.cue(cue);
      if (cue === 'age-up' || cue === 'town-bell') stillUntil = Math.max(stillUntil, performance.now() + 1800);
      playProceduralCue(context, cue);
    },
    announce,
    onBattle: () => {
      music?.battle();
      stillUntil = performance.now() + 12_000;
    },
    storage: audioStorage(),
  });

  // Honour the stored choice on the first gesture. Muted play needs no
  // device, wind generator or instrument graph, even for a long match.
  const unlock = (): void => {
    if (!controller.isMuted() && (!context || context.state === 'suspended')) ensureContext();
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  // Speaker toggle, styled like the idle-villager bell and stacked ABOVE it:
  // its `bottom` is measured every frame from the bottom bar plus the bell's
  // height (the bell follows the bar the same way — idleVillagerBell.ts),
  // because a fixed viewport offset collided with the bell once the bell
  // moved with the bar.
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.hud = 'audio-mute';
  button.setAttribute('aria-label', 'Toggle sound');
  button.className = 'hud-shortcut';
  button.style.bottom = FALLBACK_BOTTOM;
  function toggle(): void {
    controller.setMuted(!controller.isMuted());
    if (controller.isMuted()) releaseContext();
    else ensureContext();
    refreshButton();
  }
  const mix = bindMusicControls(hudRoot, toggle);
  function refreshButton(): void {
    const muted = controller.isMuted();
    button.setAttribute('aria-pressed', String(!muted));
    button.title = muted ? 'Sound off — click to unmute' : 'Sound on — click to mute';
    // A cross also distinguishes the muted state without colour.
    button.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"
      fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor" fill-opacity=".24"/>
      ${muted
        ? '<path d="m17 9 5 6m0-6-5 6"/>'
        : '<path d="M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>'}
    </svg>`;
    mix.updateSound(muted, button.innerHTML);
  }
  refreshButton();
  button.addEventListener('click', toggle);
  hudRoot.appendChild(button);

  let bell: HTMLElement | null = null;
  let bar: HTMLElement | null = null;
  let lastBottom = FALLBACK_BOTTOM;
  function stackAboveBell(): void {
    // The bell mounts after the audio does, so both are looked up lazily —
    // and again if the HUD was rebuilt under a cached, now-detached one.
    if (!bell?.isConnected) bell = hudRoot.querySelector<HTMLElement>('[data-hud="idle-villager-bell"]');
    if (!bar?.isConnected) bar = hudRoot.querySelector<HTMLElement>('.hud-bottom');
    if (!bell || !bar) return;
    // Measured from the BAR exactly as the bell measures itself, plus the
    // bell's height: reading the bell's position instead would lag it by a
    // frame on every bar change, because this loop registered first.
    const clearance = hudRoot.getBoundingClientRect().bottom - bar.getBoundingClientRect().top
      + bell.getBoundingClientRect().height;
    const bottom = `${Math.round(clearance) + IDLE_BELL_BAR_GAP_PX + BELL_GAP_PX}px`;
    if (bottom !== lastBottom) {
      lastBottom = bottom;
      button.style.bottom = bottom;
    }
  }

  // Every switch of world resets the controller: a load, announced by
  // createApp's load path (v0.3.229), and entering or leaving the replay
  // viewer, announced by the replay controller's mode change. Leaving used to
  // keep the replayed world's ticks, and the controller only moves its
  // last-seen attack tick forward, so after a replay watched past the live
  // match every live blow up to the replay's last tick was ignored: no mark,
  // no words, no horn (defect register 2026-09-24). Not detected from the
  // bridge's identity: a replay step, a scrub, a marker jump and a fog-owner
  // switch swap the bridge too, over the same recording, change no mode, and
  // must keep the throttle and the other cues' memory — resetting there
  // re-announced every step's recent hits. Nor from the tick going
  // backwards, which a step back does and a replay left at an earlier tick
  // than the live match's does not (docs/architecture/decisions.md).
  const onWorldLoaded = (): void => {
    controller.resetForNewWorld();
    music?.reset();
    stillUntil = 0;
  };
  hudRoot.addEventListener(WORLD_LOADED_EVENT, onWorldLoaded);
  const stopWatchingReplayMode = replay.onModeChange(onWorldLoaded);

  let rafHandle: number | null = null;
  function loop(): void {
    stackAboveBell();
    controller.poll();
    if (music) {
      const result = bridgeRef().getMatchState().outcome;
      const now = performance.now();
      const finished = result !== 'running';
      music.tick(mix.volume(), finished);
      ambience?.tick(now, finished || now < stillUntil);
    }
    rafHandle = requestAnimationFrame(loop);
  }
  rafHandle = requestAnimationFrame(loop);

  return {
    getLastHomeAttackPosition: () => controller.getLastHomeAttackPosition(),
    dispose(): void {
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
      hudRoot.removeEventListener(WORLD_LOADED_EVENT, onWorldLoaded);
      stopWatchingReplayMode();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      button.removeEventListener('click', toggle);
      button.remove();
      mix.dispose();
      releaseContext();
    },
  };
}
