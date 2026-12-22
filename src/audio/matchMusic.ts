import type { GameAudioCue } from './gameAudioController';
import { createEnsemble } from './scoreVoices';
import { createScoreClock } from './scoreClock';
import { scoreBar } from './skirmishScore';

// A single bus keeps the dry strings and their room sound at the same level.
// Fade on the audio clock, even if there is a long gap between game frames.
export function createMatchMusic(context: AudioContext) {
  const bus = context.createGain();
  bus.gain.value = 0;
  bus.connect(context.destination);
  let ensemble: ReturnType<typeof createEnsemble> | null = null;
  let quietUntil = 0;
  let gain = 0;
  let retireAt = 0;
  const clock = createScoreClock((index, battle, at) => {
    ensemble ??= createEnsemble(context, bus);
    const bar = scoreBar(index, battle);
    for (const note of bar.notes) ensemble.note(note, at + note.at);
    return bar.seconds;
  });

  function reset(): void {
    ensemble?.dispose();
    ensemble = null;
    quietUntil = 0;
    clock.reset();
  }

  return {
    battle(): void { clock.raid(context.currentTime); },
    cue(name: GameAudioCue): void {
      if (name === 'town-under-attack' || name === 'town-bell' || name === 'countdown-started'
        || name === 'age-up') quietUntil = context.currentTime + 1.3;
    },
    tick(volume: number, finished: boolean): void {
      const now = context.currentTime;
      const target = finished ? 0 : (volume / 100) * (now < quietUntil ? 0.22 : 1);
      if (target !== gain) {
        const seconds = target < gain ? 0.035 : gain ? 0.33 : 0.07;
        bus.gain.setTargetAtTime(target, now, seconds);
        gain = target;
        if (!target) retireAt = now + 0.35;
      }
      if (target > 0) clock.step(now);
      else if (ensemble && now >= retireAt) reset();
    },
    reset,
    dispose(): void {
      reset();
      bus.disconnect();
    },
  };
}
