// The Ford at First Light. Six eighths to a bar. The tune, voicings and
// orchestration belong to the presentation. No simulation randomness or
// information about other players enters the music.
export type Voice = 'lute' | 'flute' | 'viol' | 'psaltery' | 'drum';
export interface ScoreNote {
  voice: Voice;
  pitch: number;
  at: number;
  duration: number;
  velocity: number;
}
export interface ScoreBar {
  seconds: number;
  notes: ScoreNote[];
}

// Bass, then the four open strings for the right hand.
const chords = {
  d: [38, 50, 57, 62, 65],
  c: [36, 48, 55, 60, 64],
  g: [31, 50, 55, 59, 62],
  a: [33, 52, 57, 60, 64],
  f: [41, 48, 53, 57, 65],
  b: [34, 46, 53, 58, 62],
  e: [40, 52, 55, 59, 64],
  h: [43, 50, 55, 58, 62],
  s: [33, 45, 52, 59, 62],
  u: [33, 45, 52, 57, 61],
} as const;
type Tune = readonly (readonly [keyof typeof chords, ...number[]])[];

// The first tone in each pair is a MIDI pitch, the second its length
// in eighths. A zero leaves room for a breath or an answering instrument.
const ford: Tune = [
  ['d', 0, 3, 57, 2, 62, 1], ['c', 64, 3, 67, 2, 64, 1],
  ['g', 62, 4, 59, 1, 57, 1], ['d', 57, 4, 0, 2],
  ['f', 60, 2, 62, 1, 65, 2, 67, 1], ['c', 64, 3, 60, 2, 57, 1],
  ['e', 59, 3, 62, 2, 64, 1], ['s', 64, 3, 0, 2, 69, 1],
  ['d', 69, 4, 67, 1, 65, 1], ['g', 67, 2, 62, 1, 59, 2, 62, 1],
  ['c', 64, 3, 67, 2, 64, 1], ['f', 65, 4, 0, 2],
  ['b', 65, 2, 64, 1, 62, 2, 57, 1], ['h', 58, 3, 62, 2, 65, 1],
  ['a', 64, 2, 60, 1, 57, 2, 60, 1], ['d', 62, 5, 0, 1],
];

const heights: Tune = [
  ['f', 0, 1, 65, 1, 67, 1, 69, 3], ['b', 70, 2, 69, 1, 65, 2, 62, 1],
  ['c', 67, 3, 64, 1, 65, 1, 67, 1], ['d', 69, 4, 0, 2],
  ['b', 74, 3, 72, 2, 69, 1], ['f', 69, 2, 65, 1, 60, 3],
  ['h', 62, 2, 65, 1, 67, 2, 70, 1], ['c', 67, 5, 0, 1],
  ['a', 64, 2, 69, 1, 72, 3], ['g', 71, 2, 69, 1, 67, 3],
  ['f', 69, 2, 67, 1, 65, 2, 60, 1], ['e', 64, 3, 0, 2, 59, 1],
  ['d', 62, 2, 64, 1, 65, 2, 69, 1], ['c', 67, 2, 64, 1, 60, 2, 62, 1],
  ['s', 64, 4, 62, 2], ['u', 61, 3, 0, 3],
];

const dusk: Tune = [
  ['d', 65, 3, 64, 3], ['a', 60, 5, 0, 1],
  ['b', 58, 3, 62, 2, 65, 1], ['f', 60, 4, 0, 2],
  ['h', 55, 2, 57, 1, 58, 3], ['d', 57, 2, 53, 1, 50, 3],
  ['b', 53, 3, 58, 2, 60, 1], ['c', 60, 3, 0, 3],
  ['d', 62, 4, 57, 2], ['f', 65, 3, 64, 2, 60, 1],
  ['h', 62, 4, 58, 2], ['d', 57, 5, 0, 1],
  ['c', 55, 3, 60, 2, 64, 1], ['g', 62, 4, 59, 2],
  ['a', 60, 3, 57, 2, 55, 1], ['d', 50, 4, 0, 2],
];

// A watchman's call, a dance in three pairs and a slow water song.
// Longer unaccompanied lines let the sounds of the map come forward.
const watch: Tune = [
  ['h', 62, 5, 60, 1], ['b', 58, 2, 57, 1, 53, 3],
  ['f', 57, 4, 0, 2], ['c', 55, 4, 53, 2],
  ['h', 55, 3, 62, 3], ['d', 65, 4, 64, 1, 62, 1],
  ['b', 65, 3, 62, 2, 60, 1], ['c', 60, 3, 0, 3],
  ['h', 62, 2, 67, 4], ['b', 65, 2, 62, 2, 60, 2],
  ['c', 64, 4, 62, 2], ['a', 60, 2, 57, 4],
  ['b', 58, 4, 57, 2], ['f', 53, 3, 52, 1, 53, 2],
  ['h', 55, 4, 57, 1, 58, 1], ['s', 57, 3, 0, 3],
];

const fair: Tune = [
  ['c', 67, 1, 64, 1, 60, 2, 60, 1, 62, 1], ['g', 59, 2, 62, 1, 67, 3],
  ['a', 64, 1, 65, 1, 64, 1, 60, 2, 57, 1], ['f', 57, 2, 60, 2, 65, 2],
  ['c', 64, 2, 60, 1, 67, 2, 64, 1], ['d', 65, 1, 64, 1, 62, 2, 57, 2],
  ['g', 59, 2, 62, 2, 67, 1, 65, 1], ['c', 64, 3, 60, 2, 0, 1],
  ['e', 64, 1, 67, 1, 71, 2, 69, 1, 67, 1], ['a', 72, 2, 69, 1, 64, 3],
  ['f', 65, 1, 67, 1, 69, 2, 67, 2], ['c', 64, 3, 60, 2, 0, 1],
  ['d', 65, 2, 62, 1, 69, 2, 65, 1], ['a', 64, 1, 65, 1, 64, 1, 60, 2, 57, 1],
  ['g', 59, 2, 62, 2, 55, 2], ['c', 60, 4, 0, 2],
];

const water: Tune = [
  ['a', 69, 4, 0, 2], ['e', 67, 2, 64, 4],
  ['f', 65, 2, 60, 3, 62, 1], ['c', 64, 4, 0, 2],
  ['d', 62, 3, 65, 3], ['a', 64, 4, 60, 1, 57, 1],
  ['g', 59, 2, 62, 3, 64, 1], ['e', 59, 4, 0, 2],
  ['f', 60, 2, 65, 4], ['c', 67, 2, 64, 2, 60, 2],
  ['g', 59, 3, 55, 1, 57, 2], ['a', 60, 4, 0, 2],
  ['b', 62, 4, 60, 2], ['f', 57, 4, 53, 2],
  ['h', 55, 3, 57, 1, 58, 2], ['u', 57, 3, 0, 3],
];

const passages = [
  [ford, 56, 'lute'], [heights, 61, 'flute'], [watch, 48, 'viol'],
  [fair, 65, 'psaltery'], [water, 51, 'flute'], [dusk, 49, 'lute'],
  [ford, 54, 'flute'], [watch, 46, 'psaltery'], [fair, 64, 'lute'],
  [water, 50, 'viol'], [dusk, 52, 'psaltery'], [heights, 62, 'lute'],
] as const;

const picking = [
  [1, 2, 3, 4, 0, 2], [1, 3, 4, 2, 3, 0], [1, 0, 2, 3, 2, 4], [1, 2, 0, 3, 0, 0],
  [1, 3, 2, 4, 3, 2], [1, 2, 4, 3, 0, 4], [1, 0, 3, 2, 4, 3], [1, 3, 0, 4, 0, 0],
] as const;

export function scoreBar(index: number, battle: boolean): ScoreBar {
  const section = Math.floor(index / 16);
  const round = Math.floor(section / passages.length);
  const [tune, tempo, solo] = passages[section % passages.length]!;
  const measure = index % 16;
  const row = tune[measure]!;
  const chord = chords[row[0]];
  const cadence = measure % 8 === 7;
  const length = (20 / tempo) * (cadence ? 1.065 : measure % 4 === 2 ? 0.979 : 1);
  const notes: ScoreNote[] = [];
  const play = (voice: Voice, pitch: number, at: number, duration: number, velocity: number) => {
    const touch = Math.sin(index * 7 + pitch * 11 + at * 2);
    const start = Math.max(0, at * length + (voice === 'drum' ? 0 : touch * 0.012));
    notes.push({ voice, pitch, at: start, duration: duration * length, velocity: velocity * (1 + touch * 0.057) });
  };

  // Each statement leaves a different space around the tune. The bass
  // walks only where a change in harmony calls for it.
  const air = tune === water || tune === watch;
  const dance = tune === fair;
  const sparse = !battle && ((index % 4 === 3 && section % 2 === 0)
    || (air && (measure < 4 || measure > 11)) || (tune === dusk && measure >= 14));
  const lead = battle ? 'viol' : solo;
  const turn = index + section * 3 + round;
  const harp = turn % 3 === 1 && solo !== 'psaltery';
  const figure = picking[turn % picking.length]!;
  if (!sparse || measure % 4 === 0) play('viol', chord[0], 0, cadence ? 4.4 : 5.96, 0.46);
  if (!battle && dance && !cadence) {
    play('viol', chord[1], 2, 0.87, 0.29);
    play('viol', chord[2], 4, 1.27, 0.35);
  } else if (battle || (!sparse && !air)) {
    play('viol', chord[0] + 7, 0.12, battle ? 2.6 : 5.4, battle ? 0.22 : 0.19);
    if (!battle && lead !== 'viol') play('viol', chord[3], 0.29, 5.45, 0.18);
  }
  for (let i = 0; i < 6; i++) {
    const string = figure[i]!;
    if (!string || (sparse && i !== 0 && (air || i !== 3))) continue;
    if (!battle && ((air && i % 3 === 1) || (dance && i % 2 === 1))) continue;
    play(harp ? 'psaltery' : 'lute', chord[string], i + (i % 3 === 1 ? 0.047 : 0.012), 3.9,
      i === 0 ? 0.43 : i === 3 ? 0.36 : 0.27);
  }

  let beat = 0;
  for (let i = 1; i < row.length; i += 2) {
    const pitch = row[i] as number;
    const count = row[i + 1] as number;
    if (pitch) {
      const held = lead === 'viol' || lead === 'flute';
      const lift = lead === 'lute' || (lead === 'flute' && tune === ford && measure < 8) ? 12 : 0;
      const note = pitch + lift;
      const accent = beat % (dance ? 2 : 3) === 0;
      const strength = (accent ? 0.75 : 0.6) * (held ? 1 : 0.87) * (air && !battle ? 0.88 : 1);
      const grace = !battle && count >= 3 && measure % 4 === 2 && beat === 0;
      if (grace) play(lead, note + (pitch % 12 === 4 ? 1 : 2), beat, held ? 0.23 : 0.87, strength * 0.59);
      const delay = grace ? 0.18 : 0.04;
      play(lead, note, beat + delay, held ? count * 0.94 - delay : 4.9, strength);
      if (battle && count >= 3) play('psaltery', pitch + 12, beat + 0.08, 3.4, 0.32);
      if (air && !battle && measure >= 4 && measure < 12 && beat === 0) {
        const echo = lead === 'flute' ? 'viol' : 'flute';
        play(echo, chord[2] + (echo === 'flute' ? 12 : 0), 1.92, 1.01, 0.26);
        play(echo, chord[1] + (echo === 'flute' ? 12 : 0), 3.12, 2.79, 0.29);
      }
      if (!air && !battle && count >= 3 && (turn % 3 === 0 || cadence)) {
        play('psaltery', chord[3] + 12, beat + 1.07, 3.3, 0.28);
        play('psaltery', chord[4] + 12, beat + 2.03, 3.4, 0.24);
      }
    }
    beat += count;
  }

  // Switch colour at the bar line. The tempo and tune stay in phase.
  if (battle) {
    play('drum', 38, 0, 2.2, 0.72);
    play('drum', 45, 3.02, 1.5, 0.52);
    play('viol', chord[0], 3, 2.65, 0.48);
    play('viol', chord[1], 2.07, 0.73, 0.22);
    play('viol', chord[2], 3.07, 1.38, 0.26);
    if (!cadence) {
      play('lute', chord[2], 2.53, 1.6, 0.5);
      play('drum', 50, 4.97, 0.93, 0.29);
    }
    if (turn % 4 === 2) play('drum', 53, 5.51, 0.75, 0.22);
  }
  return { seconds: 6 * length, notes };
}
