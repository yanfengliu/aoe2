// An acoustic ensemble for the skirmish score. Each string has a short
// bright attack and a darker, longer resonance. All sources, including
// breath, drum transients and the hall response, are synthesized here.
import type { ScoreNote, Voice } from './skirmishScore';

function noise(context: BaseAudioContext, seconds: number, hall = false): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(hall ? 2 : 1, Math.ceil(seconds * rate), rate);
  let state = 197703;
  const decay = Math.exp(-2.99 / rate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    let sample = 0;
    let gain = 1;
    for (let i = 0; i < data.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const raw = state / 2147483648 - 1;
      if (!hall) data[i] = raw;
      else {
        sample += (raw - sample) * 0.31 / (1 + 5 * i / rate);
        gain *= decay;
        if (i > 0.021 * rate) data[i] = sample * gain;
      }
    }
  }
  return buffer;
}

function spectrum(context: BaseAudioContext, strengths: number[]): PeriodicWave {
  const shape = new Float32Array([0, ...strengths]);
  return context.createPeriodicWave(new Float32Array(shape.length), shape);
}

export function createEnsemble(context: BaseAudioContext, output: AudioNode) {
  const room = context.createConvolver();
  room.buffer = noise(context, 2.15, true);
  const wet = context.createGain();
  wet.gain.value = 0.85;
  room.connect(wet).connect(output);

  const air = noise(context, 0.48);
  const gut = spectrum(context, [1, 0.38, 0.13, 0.07, 0.04, -0.03, -0.02]);
  const wire = spectrum(context, [1, 0.37, 0.15, -0.1, -0.13, -0.06, 0.062, 0.07, 0.03, 0.02]);
  const pick = spectrum(context, [0, 0.2, 0.4, 0.32, 0.1, 0.02, -0.15, -0.24, -0.18, -0.15, 0.043, 0.14]);
  const pipe = spectrum(context, [1, 0.15, 0.21, 0.055, 0.028, 0.01, 0.015]);
  const bow = spectrum(context, [1, 0.59, 0.3, 0.1, -0.044, -0.07, -0.05, -0.031, 0.02, 0.037, 0.042, 0.014]);
  const sources = new Set<AudioScheduledSourceNode>();

  function seat(pan: number, cutoff: number) {
    const tone = context.createBiquadFilter();
    tone.frequency.value = cutoff;
    tone.Q.value = -3;
    const stereo = context.createStereoPanner();
    stereo.pan.value = pan;
    tone.connect(stereo);
    stereo.connect(output);
    stereo.connect(room);
    return tone;
  }
  const seats: Record<Voice, AudioNode> = {
    lute: seat(-0.25, 2970),
    psaltery: seat(0.39, 4110),
    viol: seat(0.27, 1560),
    flute: seat(-0.08, 3400),
    drum: seat(0.02, 1900),
  };
  const otherStrings = seat(-0.46, 1850);

  function schedule(node: AudioScheduledSourceNode, at: number, until: number) {
    sources.add(node);
    node.onended = () => { sources.delete(node); node.disconnect(); };
    node.start(at);
    node.stop(until + 0.02);
  }

  function note({ voice, pitch, velocity, duration }: ScoreNote, at: number) {
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    const dest = seats[voice];

    function tone(
      wave: PeriodicWave | null, frequency: number, start: number, level: number,
      attack: number, hold: number, release: number, cents = 0, target = dest,
    ) {
      const osc = context.createOscillator();
      if (wave) osc.setPeriodicWave(wave);
      osc.frequency.value = frequency;
      osc.detune.value = cents;
      const amp = context.createGain();
      const peak = velocity * level;
      const end = start + attack + hold + release;
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(peak, start + attack);
      if (hold) {
        amp.gain.linearRampToValueAtTime(peak * 1.08, start + attack + hold * 0.43);
        amp.gain.linearRampToValueAtTime(peak * 0.62, end - release);
      }
      amp.gain.exponentialRampToValueAtTime(0.00002, end);
      osc.connect(amp).connect(target);
      schedule(osc, start, end);
      return osc;
    }

    function transient(band: number, level: number, time: number) {
      const brush = context.createBufferSource();
      brush.buffer = air;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = band;
      filter.Q.value = 0.9;
      const amp = context.createGain();
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(level * velocity, at + 0.006);
      amp.gain.exponentialRampToValueAtTime(0.00002, at + time);
      brush.connect(filter).connect(amp).connect(dest);
      schedule(brush, at, at + time);
    }

    if (voice === 'drum') {
      const drum = tone(null, hz, at, 0.148, 0.009, 0, duration);
      drum.frequency.setValueAtTime(hz * 1.78, at);
      drum.frequency.exponentialRampToValueAtTime(hz, at + 0.07);
      tone(null, hz * 1.59, at, 0.08, 0.007, 0, duration * 0.76);
      tone(null, hz * 2.22, at, 0.052, 0.004, 0, duration * 0.59);
      transient(820, 0.24, 0.26);
      return;
    }
    if (voice === 'lute' || voice === 'psaltery') {
      const metal = voice === 'psaltery';
      const body = metal ? wire : gut;
      const level = (metal ? 0.081 : 0.096) * (pitch > 74 ? 0.84 : 1);
      tone(body, hz, at, level, 0.007, 0, duration * 1.78, -2);
      tone(body, hz, at + 0.011, level * 0.51, 0.008, 0, duration * 1.3, metal ? 5.6 : 3.3);
      tone(pick, hz * 1.0018, at, level * 0.54, 0.003, 0, metal ? 0.62 : 0.29);
      transient(metal ? 3350 : 1860, 0.056, 0.081);
      return;
    }
    const wind = voice === 'flute';
    const attack = Math.min(duration * 0.39, wind ? 0.095 : 0.48);
    const osc = tone(wind ? pipe : bow, hz, at, wind ? 0.061 : 0.064, attack, duration - attack, wind ? 0.36 : 0.82);
    osc.detune.setValueAtTime(wind ? -29 : -8, at);
    osc.detune.linearRampToValueAtTime(0, at + attack);
    if (wind) transient(1950, 0.061, 0.43);
    else {
      tone(bow, hz, at + 0.019, 0.042, attack * 1.1, duration - attack, 0.87, -6.4, otherStrings);
      tone(bow, hz, at + 0.031, 0.029, attack, duration - attack, 0.93, 7.5);
    }
    const vibrato = context.createOscillator();
    vibrato.frequency.value = (wind ? 4.9 : 4.4) + (pitch % 5) * 0.069;
    const depth = context.createGain();
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(wind ? 12 : 8, at + 0.45);
    vibrato.connect(depth).connect(osc.detune);
    schedule(vibrato, at, at + duration + 0.4);
  }

  return {
    note,
    dispose() {
      for (const source of sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
      sources.clear();
      for (const seat of Object.values(seats)) seat.disconnect();
      otherStrings.disconnect();
      room.disconnect();
      wet.disconnect();
    },
  };
}
