import { describe, expect, it, vi } from 'vitest';
import { installBrowserTestApi } from '../../src/app/bootstrap/browserTestApi';
import type { AoeVoxelGameView } from '../../src/app/AoeVoxelGameView';

// The installer must not need to read from the bridge/view to claim globals.
function install(target: Window) {
  return installBrowserTestApi(target, () => { throw new Error('unexpected read'); }, {} as AoeVoxelGameView, {
    replay: {
      getReplayMode: () => 'live', getReplayCurrentTick: () => 0,
      openReplayLoadDialog: () => undefined, seedPriorSession: async () => undefined,
    },
    getRecording: () => { throw new Error('unexpected recording read'); },
  });
}

const keys = ['__AOE2_TEST__', 'render_game_to_text', 'advanceTime'] as const;

// Follow the hook's own data properties (including its HMR metadata). A
// disposed instance left here keeps the previous bridge and view alive.
function retains(current: unknown, stale: unknown, seen = new Set<unknown>()): boolean {
  if (current === stale) return true;
  if (!current || seen.has(current) || (typeof current !== 'function' && typeof current !== 'object')) return false;
  seen.add(current);
  return Reflect.ownKeys(current).some((key) =>
    retains(Object.getOwnPropertyDescriptor(current, key)?.value, stale, seen));
}

describe('browser client ownership', () => {
  it.each(['advanceTime', 'render_game_to_text'] as const)('respects an existing read-only %s', (key) => {
    const target = {} as Window;
    const client = vi.fn();
    Object.defineProperty(target, key, { value: client, writable: false });
    const dispose = install(target);
    expect(target.__AOE2_TEST__).toBeDefined();
    expect(target[key]).toBe(client);
    const other = key === 'advanceTime' ? 'render_game_to_text' : 'advanceTime';
    expect(target[other]).toBeTypeOf('function');
    dispose();
    expect(target[key]).toBe(client);
    expect(target.__AOE2_TEST__).toBeUndefined();
    expect(target[other]).toBeUndefined();
  });

  it.each(['own', 'inherited'])('leaves an %s getter alone without invoking it', (scope) => {
    const client = {};
    const target = (scope === 'own' ? client : Object.create(client)) as Window;
    const get = vi.fn(() => { throw new Error('client is not ready'); });
    Object.defineProperty(client, 'advanceTime', { get, configurable: true });
    const dispose = install(target);
    expect(target.render_game_to_text).toBeTypeOf('function');
    dispose();
    expect(get).not.toHaveBeenCalled();
    expect(Object.getOwnPropertyDescriptor(client, 'advanceTime')?.get).toBe(get);
    expect(Object.hasOwn(target, 'advanceTime')).toBe(scope === 'own');
  });

  it('does not expose helpers for an API the application cannot install', () => {
    const target = {} as Window;
    const client = {};
    Object.defineProperty(target, '__AOE2_TEST__', { value: client, writable: false });
    const dispose = install(target);
    expect(target.__AOE2_TEST__).toBe(client);
    expect(target.render_game_to_text).toBeUndefined();
    expect(target.advanceTime).toBeUndefined();
    dispose();
    expect(target.__AOE2_TEST__).toBe(client);
  });

  it.each(['before', 'after'])('rolls back if the host throws %s publishing the last hook', (when) => {
    const prior = () => 'before';
    const target = new Proxy({ render_game_to_text: prior } as Window, {
      defineProperty(object, key, descriptor) {
        if (key === 'advanceTime') {
          if (when === 'after') Reflect.defineProperty(object, key, descriptor);
          throw new Error('host rejected hook');
        }
        return Reflect.defineProperty(object, key, descriptor);
      },
    });
    expect(() => install(target)).toThrow('host rejected hook');
    expect(target.__AOE2_TEST__).toBeUndefined();
    expect(target.render_game_to_text).toBe(prior);
    expect(target.advanceTime).toBeUndefined();
  });

  it('restores the original writable descriptor, including an explicitly undefined property', () => {
    const target = {} as Window;
    Object.defineProperty(target, 'advanceTime', { value: undefined, writable: true });
    const original = Object.getOwnPropertyDescriptor(target, 'advanceTime');
    const dispose = install(target);
    expect(target.advanceTime).toBeTypeOf('function');
    dispose();
    expect(Object.getOwnPropertyDescriptor(target, 'advanceTime')).toEqual(original);
  });

  it('releases the remaining globals if the client locks one installed property', () => {
    const target = {} as Window;
    const dispose = install(target);
    Object.defineProperty(target, 'advanceTime', { writable: false, configurable: false });
    dispose();
    expect(target.__AOE2_TEST__).toBeUndefined();
    expect(target.render_game_to_text).toBeUndefined();
  });

  it('unlinks disposed middle instances immediately, restoring the nearest surviving owner', () => {
    const target = {} as Window;
    const original = install(target);
    const originalValues = keys.map((key) => target[key]);
    let dispose = install(target);
    for (let i = 0; i < 5; i++) {
      const stale = keys.map((key) => target[key]);
      const next = install(target);
      dispose();
      dispose(); // already unlinked
      keys.forEach((key, index) => expect(retains(target[key], stale[index]), key).toBe(false));
      dispose = next;
    }
    dispose();
    keys.forEach((key, index) => expect(target[key]).toBe(originalValues[index]));
    original();
    keys.forEach((key) => expect(target[key]).toBeUndefined());
  });
});
