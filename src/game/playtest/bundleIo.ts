import { Buffer } from 'node:buffer';
import { closeSync, openSync, readSync, writeSync } from 'node:fs';
import type { SessionBundle } from 'civ-engine';

import { BUNDLE_READ_BYTES, bundleJsonChunks, createBundleJsonReader } from '../recording/bundleJson';

// Bundle files are written and read WITHOUT ever holding the whole document as
// one JavaScript string.
//
// `JSON.stringify` and `JSON.parse` both operate on a single string, and V8
// caps a string at `buffer.constants.MAX_STRING_LENGTH` (536,870,888 chars on
// Node 24 / 64-bit). A recorded playtest crosses that: measured on
// 2026-09-03's 20,001-tick corpus bundle, `ticks[]` is 95.9% of the file at a
// mean 15.7 KB per tick entry (its `diff` 84%, `metrics` 16%), and entries grow
// as the match fills with units — 20,001 ticks is 313 MB, and the 30,000-tick
// default of `npm run playtest` lands past the cap. `JSON.stringify` then
// throws `RangeError: Invalid string length` AFTER the simulation has run, so
// the whole run is lost.

/**
 * Write a session bundle as JSON, streaming top-level values and array
 * elements one at a time. Equivalent to
 * `writeFileSync(path, JSON.stringify(bundle))` for strict-JSON input, minus
 * the whole-document string.
 */
export function writeBundleFile(path: string, bundle: unknown): void {
  if (typeof bundle !== 'object' || bundle === null || Array.isArray(bundle)) {
    throw new Error(
      `writeBundleFile(${path}): expected a bundle object, got `
        + `${bundle === null ? 'null' : Array.isArray(bundle) ? 'an array' : typeof bundle} — `
        + 'pass the object returned by SessionRecorder.toBundle().',
    );
  }
  const fd = openSync(path, 'w');
  try {
    for (const text of bundleJsonChunks(bundle)) writeAll(fd, text);
  } finally {
    closeSync(fd);
  }
}

function writeAll(fd: number, text: string): void {
  const buffer = Buffer.from(text, 'utf8');
  let offset = 0;
  // `writeSync` may write fewer bytes than asked; a short write must not
  // silently truncate the bundle.
  while (offset < buffer.length) {
    offset += writeSync(fd, buffer, offset, buffer.length - offset);
  }
}

export function readBundleFile<T = SessionBundle>(
  path: string,
  readerFor: (label: string) => ReturnType<typeof createBundleJsonReader> = createBundleJsonReader,
): T {
  const fd = openSync(path, 'r');
  try {
    const reader = readerFor(path);
    const buffer = Buffer.allocUnsafe(BUNDLE_READ_BYTES);
    for (;;) {
      const count = readSync(fd, buffer, 0, buffer.length, null);
      if (!count) break;
      reader.push(buffer.subarray(0, count));
    }
    return reader.finish() as T;
  } finally {
    closeSync(fd);
  }
}
