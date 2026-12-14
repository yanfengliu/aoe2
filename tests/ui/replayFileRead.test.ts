// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { createReplayLoadDialog } from '../../src/ui/replay/replayLoadDialog';

// Bound: exercise the DOM change event and a controlled file read. The replay
// controller is a spy. This is about when the dialog hands it a complete file.
const bundle = {
  schemaVersion: 1, metadata: { sessionId: 'file', startTick: 0, endTick: 1 },
  initialSnapshot: {}, ticks: [{ tick: 1, metrics: null }], commands: [], executions: [], failures: [],
  snapshots: [], markers: [], attachments: [],
};
const json = JSON.stringify(bundle);

async function open() {
  const host = document.createElement('div');
  document.body.append(host);
  const enterReplay = vi.fn();
  const showToast = vi.fn();
  const handle = createReplayLoadDialog({
    host, replayController: { mode: 'live', enterReplay }, toast: { showToast },
    recording: {
      bundle: () => null, listPriorSessions: async () => [],
      loadPriorSessionBundle: async () => { throw new Error('not used'); },
    },
  });
  await handle.open();
  host.querySelector<HTMLButtonElement>('[data-source="file"]')!.click();
  const input = host.querySelector<HTMLInputElement>('input[type=file]')!;
  const choose = (file: File) => {
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change'));
  };
  return { host, handle, choose, enterReplay, showToast };
}

function delayedFile() {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const file = new File([json, ' '.repeat(5 * 1024 * 1024)], 'long.json');
  const slice = file.slice.bind(file);
  const slices = vi.spyOn(file, 'slice').mockImplementation((start, end) => {
    const part = slice(start, end);
    const read = part.arrayBuffer.bind(part);
    vi.spyOn(part, 'arrayBuffer').mockImplementation(() => gate.then(read));
    return part;
  });
  vi.spyOn(file, 'text').mockImplementation(() => gate.then(() => json));
  return { file, release, slices };
}

describe('replay file selection', () => {
  it('uses bounded reads and waits for the entire JSON document before entering replay', async () => {
    const { choose, enterReplay, handle, showToast } = await open();
    const { file, slices, release } = delayedFile();
    choose(file);
    expect(enterReplay).not.toHaveBeenCalled();
    release();
    await vi.waitFor(() => expect(enterReplay).toHaveBeenCalledWith(bundle));
    expect(slices.mock.calls.length).toBeGreaterThan(1);
    expect(file.text).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
    expect(handle.isOpen()).toBe(false);
    handle.dispose();
  });

  it.each(['cancel', 'dispose', 'tab', 'replace'] as const)('stops the old read after %s', async (action) => {
    const { host, handle, choose, enterReplay, showToast } = await open();
    const { file, release, slices } = delayedFile();
    choose(file);
    if (action === 'cancel') handle.close();
    if (action === 'dispose') handle.dispose();
    if (action === 'tab') host.querySelector<HTMLButtonElement>('[data-source="prior"]')!.click();
    if (action === 'replace') choose(new File([json + ' garbage'], 'bad.json'));
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(enterReplay).not.toHaveBeenCalled();
    expect(slices).toHaveBeenCalledTimes(1);
    if (action === 'replace') {
      expect(showToast).toHaveBeenCalledWith('Invalid bundle file: invalid JSON');
      expect(handle.isOpen()).toBe(true);
    } else {
      expect(showToast).not.toHaveBeenCalled();
    }
    handle.dispose();
  });
});

describe('a failure after the first slice', () => {
  it.each(['syntax', 'read'] as const)('rejects a late %s error without applying a valid prefix', async (failure) => {
    const { choose, handle, enterReplay, showToast } = await open();
    const file = new File([json, ' '.repeat(5 * 1024 * 1024), '!'], 'bad.json');
    const slice = file.slice.bind(file);
    vi.spyOn(file, 'slice').mockImplementation((start, end) => {
      const part = slice(start, end);
      if (failure === 'read' && start) vi.spyOn(part, 'arrayBuffer').mockRejectedValue(new Error('offline'));
      return part;
    });
    choose(file);
    await vi.waitFor(() => expect(showToast).toHaveBeenCalledWith(
      failure === 'read' ? 'Could not read file: offline' : 'Invalid bundle file: invalid JSON',
    ));
    expect(enterReplay).not.toHaveBeenCalled();
    expect(handle.isOpen()).toBe(true);
    handle.dispose();
  });
});

const timed = {
  ...bundle, metadata: {
    ...bundle.metadata, registration: { systems: [{ name: 'prototypeScoreTimer' }] },
  }, initialSnapshot: { config: { seed: 'default-seed' } },
};

async function selectTimedFile() {
  const ui = await open();
  ui.choose(new File([JSON.stringify(timed)], '<em>timer</em>.json'));
  const form = ui.host.querySelector<HTMLFormElement>('[data-testid="replay-score-timer"]')!;
  await vi.waitFor(() => expect(form?.hidden).toBe(false));
  const ticks = form.querySelector('input')!;
  const start = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  return { ...ui, form, ticks, start };
}

it('asks once for the original tick limit on custom timed files', async () => {
  const { form, ticks, start, handle, enterReplay, showToast } = await selectTimedFile();
  expect(form.textContent).toContain('<em>timer</em>.json');
  expect(form.querySelector('em')).toBeNull();
  const input = (value: string) => {
    ticks.value = value;
    ticks.dispatchEvent(new Event('input'));
  };
  for (const value of ['', '0', '-42', '1e3', '30.2', '9007199254740992']) {
    input(value);
    expect(start.disabled).toBe(true);
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(enterReplay).not.toHaveBeenCalled();
  }
  input('371');
  expect(form.querySelector('output')!.textContent).toBe('00:37.1');
  input('20000');
  expect(form.querySelector('output')!.textContent).toContain('33:20');
  expect(start.disabled).toBe(false);
  start.click();
  expect(enterReplay).toHaveBeenCalledExactlyOnceWith(timed, 0, { gameLength: 20000 });
  expect(handle.isOpen()).toBe(false);
  expect(showToast).not.toHaveBeenCalled();
  handle.dispose();
});

it.each(['tab', 'cancel', 'dispose', 'replace'] as const)('forgets a pending timed file on %s', async action => {
  const { host, handle, choose, enterReplay, ticks, form } = await selectTimedFile();
  if (action === 'tab') host.querySelector<HTMLButtonElement>('[data-source="prior"]')!.click();
  if (action === 'cancel') { handle.close(); await handle.open(); }
  if (action === 'dispose') handle.dispose();
  if (action === 'replace') choose(new File([json], 'ordinary.json'));
  expect(form.hidden).toBe(true);
  ticks.value = '20000';
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  if (action === 'replace') {
    await vi.waitFor(() => expect(enterReplay).toHaveBeenCalledExactlyOnceWith(bundle));
  } else {
    expect(enterReplay).not.toHaveBeenCalled();
  }
  if (action !== 'dispose') handle.dispose();
});

it.each(['30', '60'])('offers the fixed default and accepts the original limit of %s', async value => {
  const { host, handle, choose, enterReplay } = await open();
  const fixed = { ...timed, initialSnapshot: { config: { seed: 'score-timer-victory-fixture' } } };
  choose(new File([JSON.stringify(fixed)], 'fixed.json'));
  const form = host.querySelector<HTMLFormElement>('[data-testid="replay-score-timer"]')!;
  await vi.waitFor(() => expect(form.hidden).toBe(false));
  const ticks = form.querySelector('input')!;
  expect(ticks.value).toBe('30');
  expect(form.querySelector('output')!.textContent).toBe('00:03');
  if (value !== ticks.value) {
    ticks.value = value;
    ticks.dispatchEvent(new Event('input'));
  }
  form.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
  expect(enterReplay).toHaveBeenCalledExactlyOnceWith(fixed, 0, { gameLength: Number(value) });
  handle.dispose();
});
