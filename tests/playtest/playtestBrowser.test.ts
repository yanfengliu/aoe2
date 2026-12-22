import { describe, expect, it } from 'vitest';
import { withPlaytestPage } from '../../scripts/playtest-browser.mjs';

function host() {
  const events: string[] = [];
  const controller = new AbortController();
  const { signal } = controller;
  const close = (name: string) => async () => {
    await Promise.resolve();
    events.push('close ' + name);
  };
  const context = { newPage: async () => 'page', close: close('context') };
  const browser = { newContext: async () => context, close: close('browser') };
  const server = { ready: Promise.resolve('http://127.0.0.1:12345'), close: close('server') };
  const open = () => server;
  const launch = async () => browser;
  return { events, controller, context, browser, server, options: { open, launch, signal } };
}

describe('the playtest page owns its browser, context and local server', () => {
  it('waits for shutdown after a match and after a play error', async () => {
    for (const fail of [false, true]) {
      const { options, events } = host();
      const play = withPlaytestPage(options, async (page: string, url: string) => {
        expect(page).toBe('page');
        expect(url).toBe('http://127.0.0.1:12345');
        if (fail) throw new Error('play failed');
        return 'won';
      });
      if (fail) await expect(play).rejects.toThrow('play failed');
      else await expect(play).resolves.toBe('won');
      expect(events).toEqual(['close context', 'close browser', 'close server']);
    }
  });

  it('stops a server interrupted before it has begun listening', async () => {
    const { options, server, controller, events } = host();
    server.ready = new Promise(() => {});
    const task = withPlaytestPage(options, async () => {});
    controller.abort(new Error('interrupted'));
    await expect(task).rejects.toThrow('interrupted');
    expect(events).toEqual(['close server']);
  });

  it('retains ownership of a browser that finishes launching after a signal', async () => {
    const { options, browser, controller, events } = host();
    options.launch = async () => {
      controller.abort(new Error('interrupted'));
      return browser;
    };
    await expect(withPlaytestPage(options, async () => {})).rejects.toThrow('interrupted');
    expect(events).toEqual(['close browser', 'close server']);
  });

  it('interrupts a hanging match and still releases everything if a context fails to close', async () => {
    const { options, context, controller, events } = host();
    context.close = async () => { throw new Error('context disconnected'); };
    await expect(withPlaytestPage(options, () => {
      controller.abort(new Error('interrupted'));
      return new Promise(() => {});
    })).rejects.toThrow();
    expect(events).toEqual(['close browser', 'close server']);
  });
});
