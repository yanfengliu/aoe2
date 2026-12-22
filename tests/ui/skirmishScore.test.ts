import { describe, expect, it, vi } from 'vitest';
import { createScoreClock } from '../../src/audio/scoreClock';
import { scoreBar } from '../../src/audio/skirmishScore';
import { createMatchMusic } from '../../src/audio/matchMusic';
import { createEnsemble } from '../../src/audio/scoreVoices';

vi.mock('../../src/audio/scoreVoices', () => ({
  createEnsemble: vi.fn(() => ({ note: vi.fn(), dispose: vi.fn() })),
}));

describe('The Ford at First Light', () => {
  it('keeps the same bar lines under either arrangement over a long match', () => {
    const leads = new Set<string>();
    let seconds = 0;
    let valid = true;
    let quiet = 0;
    let full = 0;
    for (let i = 0; i < 512; i++) {
      const peace = scoreBar(i, false);
      const alarm = scoreBar(i, true);
      if (i < 192) {
        if (i % 16 === 0) leads.add(JSON.stringify(peace.notes.filter(n => n.velocity > 0.48).map(n => [n.voice, n.pitch])));
        seconds += peace.seconds;
        if (peace.notes.length <= 5) quiet++;
        if (peace.notes.length >= 10) full++;
      }
      expect(alarm.seconds).toBe(peace.seconds);
      expect(peace.notes.some(n => n.voice === 'drum')).toBe(false);
      expect(alarm.notes.some(n => n.voice === 'drum')).toBe(true);
      for (const bar of [peace, alarm]) {
        valid &&= bar.notes.length < 28 && bar.seconds >= 1.7 && bar.seconds <= 3
          && bar.notes.every(n => n.at >= 0 && n.at < bar.seconds && n.duration > 0 && n.duration < 5
            && n.velocity > 0 && n.velocity <= 1 && n.pitch >= 28 && n.pitch <= 93);
      }
    }
    expect(valid).toBe(true);
    expect(quiet).toBeGreaterThan(17);
    expect(full).toBeGreaterThan(31);
    expect(leads.size).toBeGreaterThan(9);
    expect(seconds).toBeGreaterThan(400);
  });

  it('changes colour on the next bar and keeps time through a raid and release', () => {
    const play = vi.fn(() => 2.1);
    const clock = createScoreClock(play);
    clock.step(5);
    clock.raid(5.01);
    clock.step(5.015);
    expect(play.mock.calls).toEqual([[0, false, 5.04]]);
    for (let t = 5.1; t < 24; t += 0.1) clock.step(t);
    expect(play).toHaveBeenNthCalledWith(2, 1, true, expect.closeTo(7.14));
    expect(play).toHaveBeenLastCalledWith(9, false, expect.closeTo(23.94));
  });

  it('a stalled tab starts just one bar and a new world forgets the battle', () => {
    const play = vi.fn(() => 2);
    const clock = createScoreClock(play);
    clock.step(0);
    clock.raid(89);
    clock.step(90);
    clock.step(90.1);
    clock.reset();
    clock.step(91);
    expect(play.mock.calls).toEqual([[0, false, 0.04], [1, true, 90.04], [0, false, 91.04]]);
  });
});

function rig() {
  vi.mocked(createEnsemble).mockClear();
  const gain = { value: 1, setTargetAtTime: vi.fn() };
  const bus = { gain, connect: vi.fn(), disconnect: vi.fn() };
  const context = { currentTime: 0, createGain: () => bus, destination: {} };
  const music = createMatchMusic(context as unknown as AudioContext);
  return { context, gain, music, bus };
}

describe('the live score leaves room for play', () => {
  it('renders nothing at zero, ducks under priority cues, and fades on any result', () => {
    const { music, context, gain } = rig();
    music.tick(0, false);
    expect(createEnsemble).not.toHaveBeenCalled();
    music.tick(60, false);
    const players = vi.mocked(createEnsemble).mock.results[0]!.value;
    expect(players.note).toHaveBeenCalled();
    expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0.6, 0, expect.any(Number));
    music.cue('order-ack');
    music.tick(60, false);
    expect(gain.setTargetAtTime).toHaveBeenCalledTimes(1);
    music.cue('town-under-attack');
    music.tick(60, false);
    expect(gain.setTargetAtTime.mock.calls.at(-1)![0]).toBeLessThan(0.2);
    context.currentTime = 1.5;
    music.tick(60, false);
    expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0.6, 1.5, expect.any(Number));
    music.tick(60, true);
    expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 1.5, expect.any(Number));
    context.currentTime = 20;
    music.tick(60, true);
    expect(players.dispose).toHaveBeenCalledTimes(1);
    expect(createEnsemble).toHaveBeenCalledTimes(1);
  });

  it('drops queued notes on a load and releases the graph on teardown', () => {
    const { music, bus } = rig();
    music.battle();
    music.tick(100, false);
    const first = vi.mocked(createEnsemble).mock.results[0]!.value;
    expect(first.note).toHaveBeenCalledWith(expect.objectContaining({ voice: 'drum' }), expect.any(Number));
    music.reset();
    expect(first.dispose).toHaveBeenCalledOnce();
    music.tick(100, false);
    const next = vi.mocked(createEnsemble).mock.results[1]!.value;
    expect(next.note).not.toHaveBeenCalledWith(expect.objectContaining({ voice: 'drum' }), expect.any(Number));
    music.dispose();
    expect(next.dispose).toHaveBeenCalledOnce();
    expect(bus.disconnect).toHaveBeenCalledOnce();
  });
});
