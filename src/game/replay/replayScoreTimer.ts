import { HUMAN_QUEUE_OUTPUT } from '../simulation/bridge/humanQueueOutput';
import { fixedScoreTimerLength } from '../simulation/fixtures/scoreTimer';
import type { ReplayBundle, ReplayWorldFactory } from './ReplayController';

// Recordings identify the timer system but omit its custom deadline. A
// recording can start late or end early. Never guess from its duration.
export function recordedTimer(bundle: ReplayBundle): { defaultTicks?: number } | undefined {
  const systems = bundle.metadata.registration?.systems;
  if (!systems?.some(s => s.name === 'prototypeScoreTimer')) return undefined;
  return { defaultTicks: fixedScoreTimerLength(String(bundle.initialSnapshot.config.seed)) };
}

export function parseScoreLimit(value: string): number | undefined {
  if (!/^[1-9]\d*$/.test(value)) return undefined;
  const limit = Number(value);
  return Number.isSafeInteger(limit) ? limit : undefined;
}

// Keep the override on this replayer alone. The engine also uses this
// factory when scrubbing across checkpoints and when reopening a world.
export function replayClockFactory(
  bundle: ReplayBundle,
  factory: ReplayWorldFactory,
  gameLength?: number,
): ReplayWorldFactory {
  const timer = recordedTimer(bundle);
  const limit = gameLength ?? timer?.defaultTicks;
  // Preserve the original output contract even on a seek. Never infer
  // it from the writes being checked. Early recordings lack a manifest.
  const queue = bundle.metadata.registration?.systems.some(s => s.name === HUMAN_QUEUE_OUTPUT);
  if (limit === undefined) return queue ? factory : snapshot => factory(snapshot, { legacyHumanQueue: true });
  if (!timer) throw new Error('The recording has no score timer.');
  if (!Number.isSafeInteger(limit) || limit <= 0) {
    throw new Error('Enter a positive whole number of ticks.');
  }
  const options = queue ? { gameLength: limit } : { gameLength: limit, legacyHumanQueue: true };
  return snapshot => factory(snapshot, options);
}
