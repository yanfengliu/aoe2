// Procedural audio cues (spec north-star "distinct alert, economy, combat,
// and age-up audio cues", first slice v0.3.109): a horn when your town takes
// a hit, a fanfare when you age up, a sting when the match ends — all
// synthesized, all observing projections, never touching the simulation.

import { describe, expect, it, beforeEach } from 'vitest';

import { createGameAudioController } from '../../src/audio/gameAudioController';
import type { GameAudioCue } from '../../src/audio/gameAudioController';
import { ATTACK_WARNING_TEXT, clearAttackWarning, getAttackWarning } from '../../src/ui/hud/attackWarning';

function mapStorage(map: Map<string, string>) {
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

// v0.3.217: the feed carries WHO was hit, so the horn no longer guesses from
// proximity. `hit` is an enemy unit swinging at something of the human's
// economy — the reproduced defect's shape; `graze` is the same swing landing
// on one of the human's SOLDIERS, which must stay silent.
function hit(tick: number, targetX: number, targetY: number) {
  return {
    tick, targetX, targetY,
    participants: { attackerOwner: 2, targetOwner: 1, targetIsEconomy: true },
  };
}
function graze(tick: number, targetX: number, targetY: number) {
  return {
    tick, targetX, targetY,
    participants: { attackerOwner: 2, targetOwner: 1, targetIsEconomy: false },
  };
}

interface Deps {
  attacks: {
    tick: number;
    targetX: number;
    targetY: number;
    participants?: { attackerOwner: number; targetOwner: number; targetIsEconomy: boolean };
  }[];
  age: string;
  outcome: string | null;
  tick: number;
  researched: number;
  countdownActive: boolean | string;
  bellRings: number;
  orderAcks: number;
  selection: { id: number; role: string } | null;
}

// The game starts muted (the owner, 2026-11-05; "the sound starts off" below
// holds that default). So every case about WHEN a cue sounds runs as a player
// who has turned the sound on, with the '0' the speaker toggle stores: on a
// muted controller a cue would never play, and a silence asserted there would
// hold whatever the cue logic did.
function soundOn(): Map<string, string> {
  return new Map([['aoe2.audio.muted', '0']]);
}

function makeController(
  state: Deps,
  storage: Pick<Storage, 'getItem' | 'setItem'> = mapStorage(soundOn()),
) {
  const played: GameAudioCue[] = [];
  const said: string[] = [];
  let battles = 0;
  const controller = createGameAudioController({
    humanPlayerId: 1,
    getCurrentAge: () => state.age,
    getMatchOutcome: () => state.outcome,
    getRecentAttacks: () => state.attacks,
    getResearchedCount: () => state.researched,
    getCountdownActive: () => state.countdownActive,
    getTownBellRings: () => state.bellRings,
    getOrderAcks: () => state.orderAcks,
    getPrimarySelection: () => state.selection,
    onBattle: () => { battles++; },
    playCue: (cue) => played.push(cue),
    announce: (text) => said.push(text),
    storage,
  });
  return { controller, played, said, state, battles: () => battles };
}

describe('the attack horn', () => {
  let harness: ReturnType<typeof makeController>;
  beforeEach(() => {
    harness = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null });
  });

  it('lets fresh damage to our army shade the music without disclosing a remote fight', () => {
    harness.state.attacks = [
      { ...graze(1, 22, 4), participants: { attackerOwner: 2, targetOwner: 3, targetIsEconomy: false } },
      { ...graze(1, 22, 4), participants: { attackerOwner: 1, targetOwner: 1, targetIsEconomy: false } },
      { tick: 1, targetX: 5, targetY: 9 },
    ];
    harness.controller.poll();
    expect(harness.battles()).toBe(0);
    harness.state.attacks.push(graze(2, 8, 8));
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.battles()).toBe(1);
    expect(harness.played).toEqual([]);
    harness.state.attacks.push(hit(3, 8, 8));
    harness.controller.poll();
    expect(harness.battles()).toBe(2);
    expect(harness.played).toEqual(['town-under-attack']);
    harness.controller.setMuted(true);
    harness.state.attacks.push(hit(4, 8, 8));
    harness.controller.poll();
    expect(harness.battles()).toBe(2);
  });

  it('sounds when an attack lands on your town, once per throttle window', () => {
    harness.state.attacks = [hit(1, 10, 10)];
    harness.state.tick = 1;
    harness.controller.poll();
    expect(harness.played).toEqual(['town-under-attack']);

    // A second hit inside the throttle window stays silent.
    harness.state.attacks = [hit(30, 10, 10)];
    harness.state.tick = 30;
    harness.controller.poll();
    expect(harness.played).toEqual(['town-under-attack']);

    // Past the window it sounds again.
    harness.state.attacks = [hit(500, 10, 10)];
    harness.state.tick = 500;
    harness.controller.poll();
    expect(harness.played).toEqual(['town-under-attack', 'town-under-attack']);
  });

  it('ignores attacks that hit nothing of yours', () => {
    harness.state.attacks = [
      // Your army trading blows: the target is a soldier, not the economy.
      graze(1, 30, 30),
      // A boar biting back carries no participants at all.
      { tick: 1, targetX: 31, targetY: 31 },
      // Somebody else's villager, and your own unit doing the hitting.
      { tick: 1, targetX: 32, targetY: 32, participants: { attackerOwner: 1, targetOwner: 2, targetIsEconomy: true } },
    ];
    harness.state.tick = 1;
    harness.controller.poll();
    expect(harness.played).toEqual([]);
  });

  it('does not storm: a raid landing every tick sounds once per window', () => {
    // The case the throttle exists for. Twelve hits over 120 ticks — one horn,
    // because a warning that fires on every blow is worse than none.
    for (let tick = 1; tick <= 120; tick += 10) {
      harness.state.attacks = [hit(tick, 10, 10), hit(tick, 11, 11)];
      harness.state.tick = tick;
      harness.controller.poll();
    }
    expect(harness.played).toEqual(['town-under-attack']);
    harness.state.attacks = [hit(500, 10, 10)];
    harness.state.tick = 500;
    harness.controller.poll();
    expect(harness.played).toEqual(['town-under-attack', 'town-under-attack']);
  });

  it("remembers WHERE the last home hit landed, for Space's camera jump (v0.3.156)", () => {
    expect(harness.controller.getLastHomeAttackPosition()).toBeNull();
    harness.state.attacks = [hit(1, 10, 10)];
    harness.state.tick = 1;
    harness.controller.poll();
    expect(harness.controller.getLastHomeAttackPosition()).toEqual({ x: 10, y: 10 });
    // A fight elsewhere that is not on your economy does not move the marker.
    harness.state.attacks = [graze(600, 30, 30)];
    harness.state.tick = 600;
    harness.controller.poll();
    expect(harness.controller.getLastHomeAttackPosition()).toEqual({ x: 10, y: 10 });
  });

  it('marks the minimap even when the sound is muted', () => {
    // The reported defect is a player who was told NOTHING. A warning that
    // only exists as a horn is lost by a muted tab or a moment of noise, so
    // the mark is raised outside `playCue`.
    clearAttackWarning();
    harness.controller.setMuted(true);
    harness.state.attacks = [hit(1, 6.25, 8.75)];
    harness.state.tick = 1;
    harness.controller.poll();
    expect(harness.played).toEqual([]);
    expect(getAttackWarning(1)).toMatchObject({ x: 6.25, y: 8.75 });
  });
});

describe('the age-up fanfare and the match stings', () => {
  it('sounds once per age transition, never for the starting age', () => {
    const harness = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null });
    harness.controller.poll();
    expect(harness.played).toEqual([]);
    harness.state.age = 'feudal-age';
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.played).toEqual(['age-up']);
  });

  it('plays victory or defeat exactly once', () => {
    const harness = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null });
    harness.state.outcome = 'victory';
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.played).toEqual(['victory']);
  });
});

// v0.3.229: a load swaps in a new bridge, whose tallies of bell rings and
// order gestures start again at zero. The controller used to keep the old
// world's counts, so the order click was silent after a load until the new
// count passed the old one — 50 gestures here. The audio mount now calls
// resetForNewWorld on the swap (the browser case for the horn proves the
// wiring); this holds the controller's half.
describe('a load', () => {
  it("forgets the old world's tallies, so the next order clicks at once", () => {
    const harness = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 900, researched: 0, countdownActive: false, bellRings: 3, orderAcks: 50, selection: null });
    harness.controller.poll();
    harness.state.orderAcks = 0;
    harness.state.bellRings = 0;
    harness.state.tick = 100;
    harness.controller.resetForNewWorld();
    harness.controller.poll();
    expect(harness.played).toEqual([]);
    harness.state.orderAcks = 1;
    harness.state.bellRings = 1;
    harness.controller.poll();
    expect(harness.played).toEqual(['town-bell', 'order-ack']);
  });

  it('does not announce what the loaded world already holds: its age, its research, its countdown, its result', () => {
    const harness = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 900, researched: 2, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null });
    harness.controller.poll();
    harness.state.age = 'castle-age';
    harness.state.researched = 20;
    harness.state.countdownActive = true;
    harness.state.outcome = 'victory';
    harness.controller.resetForNewWorld();
    harness.controller.poll();
    expect(harness.played).toEqual([]);
  });
});

describe('the mute switch', () => {
  it('silences every cue and persists the choice', () => {
    // From sound on, so muting is a change; the default is muted.
    const storage = soundOn();
    const played: GameAudioCue[] = [];
    const state: Deps = { attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null };
    const controller = createGameAudioController({
      humanPlayerId: 1,
      getCurrentAge: () => state.age,
      getMatchOutcome: () => state.outcome,
      getRecentAttacks: () => state.attacks,
      getResearchedCount: () => state.researched,
      getCountdownActive: () => state.countdownActive,
      getTownBellRings: () => state.bellRings,
      getOrderAcks: () => state.orderAcks,
      getPrimarySelection: () => state.selection,
      playCue: (cue) => played.push(cue),
      announce: () => {},
      storage: mapStorage(storage),
    });
    controller.setMuted(true);
    state.attacks = [hit(1, 10, 10)];
    state.tick = 1;
    controller.poll();
    expect(played).toEqual([]);
    expect(storage.get('aoe2.audio.muted')).toBe('1');
    // Mute silences the speaker, not the state machine: unmuting does not
    // replay the missed horn, but a fresh attack past the throttle sounds.
    controller.setMuted(false);
    controller.poll();
    expect(played).toEqual([]);
    state.attacks = [hit(900, 10, 10)];
    state.tick = 900;
    controller.poll();
    expect(played).toEqual(['town-under-attack']);
  });
});

// The owner's decision of 2026-11-05 (spec §14.5): "I dont want the game to be
// making any sound", then "Yes, start muted". The game starts muted for every
// player unless that player has turned the sound on, which the speaker toggle
// stores as '0'. Each case raises one of every cue the controller knows in one
// poll, so a default that let any single cue through shows here.
// BOUND: the controller's decision only; that the toggle starts off and keeps
// the player's choice across a reload is tests/browser/audio-starts-muted.spec.ts.
describe('the sound starts off', () => {
  const EVERY_CUE: GameAudioCue[] = [
    'town-under-attack', 'age-up', 'victory', 'research-complete',
    'countdown-started', 'town-bell', 'order-ack', 'select-villager',
  ];

  function startWith(storage: Pick<Storage, 'getItem' | 'setItem'>) {
    return makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null }, storage);
  }

  function raiseEveryCue(harness: ReturnType<typeof startWith>): void {
    // The first poll takes the starting state, which is never news.
    harness.controller.poll();
    harness.state.attacks = [hit(1, 10, 10)];
    harness.state.tick = 1;
    harness.state.age = 'feudal-age';
    harness.state.outcome = 'victory';
    harness.state.researched = 1;
    harness.state.countdownActive = true;
    harness.state.bellRings = 1;
    harness.state.orderAcks = 1;
    harness.state.selection = { id: 5, role: 'villager' };
    harness.controller.poll();
  }

  beforeEach(() => clearAttackWarning());

  it('starts muted for a player who never chose, plays no cue, and still says and marks an attack', () => {
    const stored = new Map<string, string>();
    const harness = startWith(mapStorage(stored));
    expect(harness.controller.isMuted()).toBe(true);
    raiseEveryCue(harness);
    expect(harness.played).toEqual([]);
    // The words and the mark are outside the mute switch, so the default
    // silences the horn and nothing a player reads.
    expect(harness.said).toEqual([ATTACK_WARNING_TEXT]);
    expect(getAttackWarning(1)).toMatchObject({ x: 10, y: 10 });
    // Starting muted is the default, not a choice: nothing is written.
    expect(stored.has('aoe2.audio.muted')).toBe(false);
  });

  it("plays every cue once the player has turned the sound on ('0')", () => {
    const harness = startWith(mapStorage(new Map([['aoe2.audio.muted', '0']])));
    expect(harness.controller.isMuted()).toBe(false);
    raiseEveryCue(harness);
    expect(harness.played).toEqual(EVERY_CUE);
  });

  for (const stored of ['1', '', 'true']) {
    it(`stays muted on a stored ${JSON.stringify(stored)}: only the toggle's own '0' turns the sound on`, () => {
      const harness = startWith(mapStorage(new Map([['aoe2.audio.muted', stored]])));
      expect(harness.controller.isMuted()).toBe(true);
      raiseEveryCue(harness);
      expect(harness.played).toEqual([]);
    });
  }

  it('starts muted when the storage cannot be read, and the toggle still turns the sound on', () => {
    const harness = startWith({
      getItem: () => { throw new Error('storage disabled'); },
      setItem: () => { throw new Error('storage disabled'); },
    });
    expect(harness.controller.isMuted()).toBe(true);
    raiseEveryCue(harness);
    expect(harness.played).toEqual([]);
    // A storage that throws never breaks the game: the choice holds for the
    // session and is just not remembered.
    harness.controller.setMuted(false);
    expect(harness.controller.isMuted()).toBe(false);
    harness.state.age = 'castle-age';
    harness.controller.poll();
    expect(harness.played).toEqual(['age-up']);
  });
});

describe('the research chime and the countdown bell', () => {
  it('dings once per completed research, never for pre-seeded techs', () => {
    const harness = makeController({ attacks: [], age: 'castle-age', outcome: null, tick: 0, researched: 12, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null });
    harness.controller.poll();
    expect(harness.played).toEqual([]);
    harness.state.researched = 13;
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.played).toEqual(['research-complete']);
    harness.state.researched = 15;
    harness.controller.poll();
    expect(harness.played).toEqual(['research-complete', 'research-complete']);
  });

  it('rings again when a different clock takes the lead without a quiet interval', () => {
    const h = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0,
      countdownActive: 'wonder:1', bellRings: 0, orderAcks: 0, selection: null });
    h.controller.resetForNewWorld();
    h.controller.poll();
    expect(h.played).toEqual([]);
    h.state.countdownActive = 'relic:2';
    h.controller.poll();
    h.controller.poll();
    expect(h.played).toEqual(['countdown-started']);
    h.state.countdownActive = 'relic:3';
    h.controller.poll();
    h.controller.poll();
    expect(h.played).toEqual(['countdown-started', 'countdown-started']);
  });

  it('rings when a wonder or relic countdown begins, once per activation', () => {
    const harness = makeController({ attacks: [], age: 'imperial-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null });
    harness.controller.poll();
    harness.state.countdownActive = true;
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.played).toEqual(['countdown-started']);
    harness.state.countdownActive = false;
    harness.controller.poll();
    harness.state.countdownActive = true;
    harness.controller.poll();
    expect(harness.played).toEqual(['countdown-started', 'countdown-started']);
  });
});

describe('the town bell peal', () => {
  it('rings once per successful ring, never on boot', () => {
    const harness = makeController({ attacks: [], age: 'feudal-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 2, orderAcks: 0, selection: null });
    harness.controller.poll();
    expect(harness.played).toEqual([]);
    harness.state.bellRings = 3;
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.played).toEqual(['town-bell']);
  });
});

describe('the order ack', () => {
  it('clicks once per gesture batch, never on boot', () => {
    const harness = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 5, selection: null });
    harness.controller.poll();
    expect(harness.played).toEqual([]);
    harness.state.orderAcks = 8;
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.played).toEqual(['order-ack']);
  });
});

describe('selection chirps', () => {
  it('chirps the role once per NEW selection, silent on reselect and on clear', () => {
    const harness = makeController({ attacks: [], age: 'dark-age', outcome: null, tick: 0, researched: 0, countdownActive: false, bellRings: 0, orderAcks: 0, selection: null });
    harness.controller.poll();
    harness.state.selection = { id: 5, role: 'villager' };
    harness.controller.poll();
    harness.controller.poll();
    expect(harness.played).toEqual(['select-villager']);
    harness.state.selection = { id: 9, role: 'cavalry' };
    harness.controller.poll();
    expect(harness.played).toEqual(['select-villager', 'select-military']);
    harness.state.selection = null;
    harness.controller.poll();
    harness.state.selection = { id: 9, role: 'monk' };
    harness.controller.poll();
    expect(harness.played).toEqual(['select-villager', 'select-military', 'select-monk']);
  });
});

describe('the birdsong scheduler', () => {
  it('spaces chirps 6-14 seconds apart, reproducibly', async () => {
    const { nextBirdTimeMs } = await import('../../src/audio/proceduralAmbience');
    let at = 0;
    for (let i = 0; i < 20; i += 1) {
      const next = nextBirdTimeMs(at);
      expect(next - at).toBeGreaterThanOrEqual(6000);
      expect(next - at).toBeLessThanOrEqual(14000);
      expect(nextBirdTimeMs(at)).toBe(next);
      at = next;
    }
  });
});
