// The bells, horn, strings and short replies share the score's tonal centre.
// All voices are constructed here. The UI decides when a sound is called for.
import type { GameAudioCue } from './gameAudioController';

// Keep the short echoes out of rapid acknowledgements. The other cues
// share a few early reflections with no feedback or persistent source.
const halls = new WeakMap<BaseAudioContext, GainNode>();

function hall(context: BaseAudioContext) {
  const existing = halls.get(context);
  if (existing) return existing;
  const room = context.createGain();
  room.connect(context.destination);
  const walls = [[0.034, -0.59, 0.21], [0.074, 0.64, 0.18], [0.142, -0.25, 0.13], [0.26, 0.19, 0.065]] as const;
  for (const [delay, pan, level] of walls) {
    const tap = context.createDelay(0.3);
    const width = context.createStereoPanner();
    const send = context.createGain();
    tap.delayTime.value = delay;
    width.pan.value = pan;
    send.gain.value = level;
    room.connect(tap).connect(width).connect(send).connect(context.destination);
  }
  halls.set(context, room);
  return room;
}

export function playProceduralCue(context: BaseAudioContext, cue: GameAudioCue): void {
  const start = context.currentTime;
  const output = cue === 'order-ack' ? context.destination : hall(context);

  function tone(
    time: number, hz: number, peak: number, attack: number, sustain: number, release: number,
    colour?: readonly number[], onset = 1,
  ) {
    const osc = context.createOscillator();
    if (colour) {
      osc.setPeriodicWave(context.createPeriodicWave(new Float32Array(colour.length + 1), new Float32Array([0, ...colour])));
    }
    const at = start + time;
    const end = at + attack + sustain + release;
    osc.frequency.setValueAtTime(hz * onset, at);
    if (onset !== 1) osc.frequency.exponentialRampToValueAtTime(hz, at + attack + 0.018);
    const amp = context.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(peak, at + attack);
    if (sustain) amp.gain.linearRampToValueAtTime(peak * 0.8, at + attack + sustain);
    amp.gain.exponentialRampToValueAtTime(0.00001, end);
    osc.connect(amp).connect(output);
    osc.start(at);
    osc.stop(end + 0.01);
    return osc;
  }

  // A bell's partials ring at different rates. The hum outlasts the bright
  // attack. A second, slightly different prime beats against the first.
  function bell(time: number, hz: number, scale: number, length: number) {
    const partials = [
      [0.501, 0.029, 1.44], [1, 0.05, 1.56], [1.004, 0.022, 1.37],
      [1.193, 0.021, 1.03], [1.506, 0.016, 0.7], [2.01, 0.042, 1.36],
      [2.67, 0.019, 0.49], [3.92, 0.012, 0.27],
    ] as const;
    for (const [ratio, gain, tail] of partials) {
      tone(time, hz * ratio, scale * gain, 0.004, 0, length * tail);
    }
  }

  function horn(time: number, hz: number, scale: number, held: number) {
    const brass = [1, 0.91, 0.64, 0.37, 0.21, 0.077, 0.028, 0.015, -0.031, -0.06];
    const breath = [1, 0.62, 0.21, 0.055];
    if (hz > 400) scale *= 0.83;
    const body = tone(time, hz, 0.111 * scale, 0.05, held, 0.63, brass, 0.962);
    body.detune.setValueAtTime(0, start + time + 0.05);
    body.detune.linearRampToValueAtTime(6, start + time + held * 0.77 + 0.05);
    body.detune.linearRampToValueAtTime(-14, start + time + held + 0.21);
    tone(time + 0.024, hz * 1.004, 0.058 * scale, 0.085, held, 0.88, breath, 0.988);
    tone(time + 0.031, hz * 0.5, 0.066 * scale, 0.11, held, 0.82, breath, 0.99);
    tone(time + 0.094, hz * 1.995, 0.028 * scale, 0.091, held * 0.48, 0.43, [1, 0.8, 0.4, -0.17]);
  }

  function string(time: number, hz: number, scale: number, held: number) {
    const bow = [1, 0.61, 0.34, 0.17, -0.07, -0.09, 0.041, 0.025];
    tone(time, hz, 0.069 * scale, 0.13, held, 0.84, bow, 0.986);
    tone(time + 0.02, hz * 1.006, 0.041 * scale, 0.16, held, 0.96, bow);
    tone(time + 0.04, hz * 0.995, 0.03 * scale, 0.12, held, 1.1, bow);
  }

  function knock(time: number, hz: number, scale: number, length: number) {
    tone(time, hz, 0.052 * scale, 0.003, 0, length, [1, 0.48, -0.23, 0.17], 1.12);
    tone(time, hz * 1.56, 0.037 * scale, 0.003, 0, length * 0.8, undefined, 1.06);
    tone(time, hz * 2.78, 0.024 * scale, 0.002, 0, length * 0.55);
    tone(time, hz * 4.35, 0.011 * scale, 0.001, 0, length * 0.26);
  }

  switch (cue) {
    case 'town-under-attack':
      horn(0, 220, 0.84, 0.21);
      horn(0.024, 330, 0.58, 0.22);
      horn(0.41, 196, 0.84, 0.42);
      horn(0.444, 294, 0.65, 0.39);
      break;
    case 'age-up':
      string(0.04, 146.83, 0.57, 0.88);
      bell(0, 440, 0.51, 1.13);
      bell(0.18, 587.33, 0.54, 1.29);
      bell(0.375, 739.99, 0.46, 1.38);
      horn(0.51, 440, 0.63, 0.39);
      string(0.58, 293.66, 0.61, 0.59);
      bell(0.59, 880, 0.64, 1.95);
      break;
    case 'victory':
      horn(0, 293.66, 0.68, 0.1);
      horn(0.23, 440, 0.75, 0.11);
      horn(0.46, 587.33, 0.69, 0.3);
      horn(0.9, 554.37, 0.57, 0.08);
      horn(1.11, 587.33, 0.73, 0.59);
      string(0.21, 110, 0.59, 0.46);
      string(1.04, 146.83, 0.82, 1);
      string(1.09, 369.99, 0.66, 0.83);
      bell(1.18, 880, 0.57, 2.2);
      break;
    case 'defeat':
      string(0, 73.42, 0.79, 1.99);
      string(0.01, 349.23, 1, 0.29);
      string(0.48, 329.63, 1, 0.22);
      string(0.91, 293.66, 0.9, 0.67);
      string(0.95, 220, 0.53, 0.81);
      bell(0.99, 293.66, 0.54, 1.76);
      break;
    case 'research-complete':
      bell(0, 880, 0.56, 0.76);
      bell(0.127, 1320, 0.36, 0.61);
      break;
    case 'countdown-started':
      bell(0, 392, 1, 1.93);
      bell(0.52, 493.88, 1, 2.07);
      break;
    case 'town-bell':
      for (const t of [0, 0.31, 0.62]) bell(t, 659.26, 0.83, 1.24);
      break;
    case 'order-ack':
      knock(0, 425, 0.49, 0.102);
      break;
    case 'select-villager':
      knock(0, 440, 0.77, 0.19);
      knock(0.077, 587.33, 0.82, 0.35);
      break;
    case 'select-military':
      knock(0, 220, 0.98, 0.29);
      bell(0.067, 698.46, 0.45, 0.48);
      break;
    case 'select-monk':
      bell(0, 392, 0.54, 0.94);
      bell(0.12, 587.33, 0.39, 0.89);
      break;
    case 'select-siege':
      knock(0, 174.61, 1, 0.36);
      knock(0.1, 130.81, 1, 0.42);
      break;
    case 'select-ship':
      tone(0, 493.88, 0.041, 0.018, 0.022, 0.22, [1, 0.12, 0.38], 0.85);
      tone(0.093, 739.99, 0.035, 0.02, 0.035, 0.36, [1, 0.12, 0.38], 0.87);
      break;
  }
}
