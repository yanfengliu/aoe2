import { beforeEach, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { captureSetupMap } from '../../scripts/captureSetupMap.mjs';

vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));

const url = 'http://127.0.0.1:4173/';
const picture = url + 'scenes/arena.webp';
const body = Buffer.from([254, 11, 0, 128]);

function fixture() {
  const get = vi.fn(async () => ({ ok: () => true, body: async () => body }));
  const screenshot = vi.fn();
  const picker = {
    locator: () => ({ evaluateAll: async () => ['arena'] }),
    selectOption: vi.fn(),
    evaluate: async () => picture,
  };
  const page = { goto: vi.fn(), locator: () => picker, url: () => url, evaluate: vi.fn(), request: { get }, screenshot };
  const read = vi.fn(async () => ({ status: 200, body }));
  return { page, get, screenshot, read };
}

beforeEach(() => {
  vi.mocked(readFile).mockReset().mockResolvedValue(body);
});

it('uses the capture socket for the map freshness check too', async () => {
  const { page, get, screenshot, read } = fixture();
  await captureSetupMap(page, 4173, 'arena', 'setup.png', { read });
  expect(read).toHaveBeenCalledExactlyOnceWith(picture);
  expect(get).not.toHaveBeenCalled();
  expect(readFile).toHaveBeenCalledWith('public/scenes/arena.webp');
  expect(readFile).toHaveBeenCalledWith('dist/scenes/arena.webp');
  expect(screenshot).toHaveBeenCalledOnce();
});

it('keeps the ordinary Playwright request when no capture socket is selected', async () => {
  const { page, get, screenshot } = fixture();
  await captureSetupMap(page, 4173, 'arena', 'setup.png');
  expect(get).toHaveBeenCalledExactlyOnceWith(picture);
  expect(screenshot).toHaveBeenCalledOnce();
});

it.each(['error', 'old preview', 'old build'])('rejects %s before taking a screenshot', async (fault) => {
  const { page, read, get, screenshot } = fixture();
  if (fault === 'old build') vi.mocked(readFile).mockResolvedValueOnce(body).mockResolvedValueOnce(Buffer.from('old'));
  else read.mockResolvedValueOnce(fault === 'error' ? { body, status: 404 } : { body: Buffer.from('old'), status: 200 });
  await expect(captureSetupMap(page, 4173, 'arena', 'setup.png', { read })).rejects.toThrow(/stale/);
  expect(get).not.toHaveBeenCalled();
  expect(screenshot).not.toHaveBeenCalled();
});
