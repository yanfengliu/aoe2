import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SessionRecorder, World } from 'civ-engine';
import { describe, expect, it, vi } from 'vitest';

import { readBundleFile } from '../../src/game/playtest/bundleIo';
import { BUNDLE_READ_BYTES, createBundleJsonReader } from '../../src/game/recording/bundleJson';
import { readSessionBundleFile } from '../../src/game/replay/parseSessionBundleFile';
import { createRecordingService } from '../../src/game/recording/RecordingService';

// Bound: simulate a much smaller string limit at the recording service and
// exercise the actual JSON file readers. The Node bundleIo gate covers V8's
// real limit. These fixtures do not exercise a browser's download manager.
describe('session JSON file boundaries', () => {
  it('exports a recording larger than the string limit as ordinary compact JSON', async () => {
    const world = new World({ gridWidth: 4, gridHeight: 4, tps: 30, positionKey: 'position' });
    const service = createRecordingService({ world, inMemoryOnly: true });
    await service.start();
    try {
      world.step();
      const original = service.bundle()!;
      const note = 'x'.repeat(64 * 1024);
      const ticks = Array.from({ length: 80 }, (_, tick) => ({ ...original.ticks[0]!, note, tick }));
      const bundle = { ...original, ticks };
      const expected = JSON.stringify(bundle);
      vi.spyOn(SessionRecorder.prototype, 'toBundle').mockReturnValue(bundle);
      const stringify = JSON.stringify;
      const cap = 128 * 1024;
      vi.spyOn(JSON, 'stringify').mockImplementation((value: unknown) => {
        const text = stringify(value);
        if (text?.length > cap) throw new RangeError('Invalid string length');
        return text;
      });
      expect(() => JSON.stringify(bundle)).toThrow(RangeError);
      const blob = await service.exportBundle();
      expect(blob.type).toBe('application/json');
      expect(blob.size).toBeGreaterThan(cap);
      expect(await blob.text()).toBe(expected);
      const parse = JSON.parse;
      vi.spyOn(JSON, 'parse').mockImplementation((text: string) => {
        if (text.length > cap) throw new RangeError('Invalid string length');
        return parse(text);
      });
      expect(() => JSON.parse(expected)).toThrow(RangeError);
      expect(await readSessionBundleFile(blob)).toEqual({ ok: true, bundle });
    } finally {
      vi.restoreAllMocks();
      await service.stop();
    }
  });

  it('rejects extra and missing separators and keeps own keys like JSON.parse', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aoe2-bundle-json-'));
    const path = join(dir, 'recording.json');
    try {
      const read = (text: string) => {
        writeFileSync(path, text);
        return readBundleFile(path);
      };
      for (const invalid of [
        '{,"a":1}', '{"a":1,}', '{"a":1,,"b":2}', '{"a":1 "b":2}', '{"a":[] "b":2}',
        '{"a":[,1]}', '{"a":[1,]}', '{"a":[1,,2]}', '{"a":[1 2]}', '{"a":[{}{}]}',
        '{"a":}', '{"a":[1]}{}', '{"a":true false}', '{"a":[[1,]]}', '{"a":01}',
      ]) {
        expect(() => JSON.parse(invalid), invalid).toThrow();
        expect(() => read(invalid), invalid).toThrow();
      }
      const text = '{"__proto__":{"ticks":[]},"constructor":true,"duplicate":true,"duplicate":[2]}';
      const actual = read(text);
      expect(Object.getPrototypeOf(actual)).toBe(Object.prototype);
      expect(Object.hasOwn(actual, '__proto__')).toBe(true);
      expect('ticks' in actual).toBe(false);
      expect(actual).toStrictEqual(JSON.parse(text));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

const session = {
  schemaVersion: 1,
  metadata: { sessionId: 'demo', startTick: 0, endTick: 1 },
  initialSnapshot: { nested: [true, false, null, { text: 'stray " [ ] } \\' }] },
  ticks: [{ tick: 1, metrics: { durationMs: { total: 1e-10 } } }], commands: [], executions: [],
  failures: [], snapshots: [], markers: [], attachments: [],
};

describe('UTF-8 file import', () => {
  it('reads a pretty-printed Blob with a four-byte character split between slices', async () => {
    const prefix = '\ufeff{\n  "label": "';
    const label = 'x'.repeat(BUNDLE_READ_BYTES - new TextEncoder().encode(prefix).length - 2) + '🧭';
    const bundle = { label, ...session };
    const file = new Blob(['\ufeff', JSON.stringify(bundle, null, 2)]);
    const split = await file.slice(BUNDLE_READ_BYTES - 2, BUNDLE_READ_BYTES + 2).text();
    expect(split).toBe('🧭');
    expect(await readSessionBundleFile(file)).toEqual({ ok: true, bundle });
  });

  it('agrees with native parsing at every byte boundary, including escapes, keys and nested values', () => {
    const bundle = {
      ...session, '漢字🧭"\\': ['\\', '\n', '🧭', [true, 2, null], '\u0000', '\ud800'],
      last: 23,
    };
    const text = JSON.stringify(bundle, null, 2);
    const reader = createBundleJsonReader('byte-by-byte');
    const reusable = new Uint8Array(1);
    for (const byte of new TextEncoder().encode(text)) {
      reusable[0] = byte;
      reader.push(reusable);
      reusable[0] = 0;
    }
    expect(reader.finish()).toStrictEqual(JSON.parse(text));
  });

  it.each(['small', 'large'])('checks syntax, encoding and required own fields on a %s file', async (size) => {
    const padding = size === 'large' ? ' '.repeat(BUNDLE_READ_BYTES) : '';
    const read = (...parts: BlobPart[]) => readSessionBundleFile(new Blob([padding, ...parts]));
    const json = JSON.stringify(session);
    const invalid = { ok: false, reason: 'invalid JSON' };
    expect(await read(json.slice(0, -1))).toEqual(invalid);
    expect(await read(json + ' {}')).toEqual(invalid);
    expect(await read(json.slice(0, -1) + ',}')).toEqual(invalid);
    expect(await read('{"label":"', new Uint8Array([0xc0, 0xff]), '",', json.slice(1))).toEqual(invalid);
    const { metadata, ...rest } = session;
    expect(await read(JSON.stringify({ ...rest, ['__proto__']: { metadata } }))).toEqual({
      ok: false, reason: 'missing field metadata',
    });
  });
});
