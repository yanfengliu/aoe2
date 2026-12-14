// The browser and the Node playtest tools exchange ordinary UTF-8 JSON.
// A match can exceed V8's maximum string length. Only a single top-level
// value or a single entry of a top-level array must fit in a JS string.
// The parsed bundle itself still has to fit in memory.
export const BUNDLE_READ_BYTES = 1024 * 1024;

function* fragments(bundle: object): Generator<string> {
  yield '{';
  let separator = '';
  for (const [key, value] of Object.entries(bundle)) {
    const array = Array.isArray(value);
    const encoded = array ? '[' : JSON.stringify(value);
    if (encoded === undefined) continue;
    yield separator + JSON.stringify(key) + ':' + encoded;
    separator = ',';
    if (!array) continue;
    for (let i = 0; i < value.length; i++) {
      // Array holes and undefined entries are null in JSON.
      yield (i ? ',' : '') + (JSON.stringify(value[i]) ?? 'null');
    }
    yield ']';
  }
  yield '}';
}

// Batch tiny fragments, including the worst case of an array of scalars.
// A large snapshot can exceed the target on its own. Splitting the strings
// mid-codepoint would corrupt the UTF-8 output of separate Blob parts.
export function* bundleJsonChunks(bundle: object): Generator<string> {
  const pending: string[] = [];
  let chars = 0;
  for (const text of fragments(bundle)) {
    pending.push(text);
    chars += text.length;
    if (chars >= 1024 * 1024 || pending.length >= 4096) {
      yield pending.join('');
      pending.length = 0;
      chars = 0;
    }
  }
  if (pending.length) yield pending.join('');
}

export async function bundleJsonBlob(bundle: object): Promise<Blob> {
  // Hand completed strings off to native Blob storage as we go. Compact the
  // handles too, so even very long matches keep a bounded JS parts list.
  let parts: Blob[] = [];
  let chars = 0;
  for (const text of bundleJsonChunks(bundle)) {
    parts.push(new Blob([text]));
    if (parts.length === 64) parts = [new Blob(parts)];
    chars += text.length;
    if (chars >= 8 * 1024 * 1024) {
      chars = 0;
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  return new Blob(parts, { type: 'application/json' });
}

const QUOTE = 0x22;
const COMMA = 0x2c;
const COLON = 0x3a;
const BACKSLASH = 0x5c;
const LEFT_BRACE = 0x7b;
const RIGHT_BRACE = 0x7d;
const LEFT_BRACKET = 0x5b;
const RIGHT_BRACKET = 0x5d;

function isWhitespace(byte: number): boolean {
  return byte === 0x20 || byte === 0x0a || byte === 0x09 || byte === 0x0d;
}

type State = 'root' | 'firstKey' | 'needKey' | 'key' | 'colon' | 'needValue'
  | 'firstElement' | 'needElement' | 'value' | 'separator' | 'done';

// JSON delimiters are ASCII, so a UTF-8 continuation byte can never be
// mistaken for one. Decode and parse each complete piece independently.
// The caller can reuse the input buffer as soon as push() returns.
export function createBundleJsonReader(
  label: string,
  prepareItem?: (key: string, value: unknown, depth: number) => unknown,
) {
  // Assignment must create an own data property even for "__proto__".
  const result: Record<string, unknown> = Object.create(null);
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let state: State = 'root';
  let key = '';
  let array: unknown[] | null = null;
  let depth = 0;
  let itemDepth = 0;
  let inString = false;
  let escaped = false;
  let carried = '';
  let offset = 0;

  function fail(at: number, reason: string): never {
    throw new SyntaxError(label + ': ' + reason + ' at byte ' + (offset + at));
  }

  function push(bytes: Uint8Array): void {
    let start = state === 'key' || state === 'value' ? 0 : -1;
    function decode(end: number, stream: boolean): string {
      try {
        return decoder.decode(bytes.subarray(start, end), { stream });
      } catch {
        return fail(end, 'invalid UTF-8 in bundle JSON');
      }
    }
    function parse(end: number): unknown {
      const text = carried + decode(end, false);
      carried = '';
      start = -1;
      try {
        return JSON.parse(text);
      } catch {
        return fail(end, 'invalid JSON in bundle');
      }
    }

    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i];
      if (state === 'key' || inString) {
        if (escaped) escaped = false;
        else if (c === BACKSLASH) escaped = true;
        else if (c === QUOTE) {
          if (state === 'key') {
            key = parse(i + 1) as string;
            state = 'colon';
          } else inString = false;
        }
        continue;
      }
      if (state === 'value') {
        // Leave the outer delimiter for the separator check below. Native
        // JSON.parse validates nesting, escapes and scalar syntax.
        if (depth === 0 && (c === COMMA || c === RIGHT_BRACKET || c === RIGHT_BRACE || isWhitespace(c))) {
          const value = parse(i);
          if (array !== null) array.push(prepareItem ? prepareItem(key, value, itemDepth) : value);
          else result[key] = value;
          state = 'separator';
        } else {
          if (c === QUOTE) inString = true;
          else if (c === LEFT_BRACE || c === LEFT_BRACKET) {
            depth++;
            if (depth > itemDepth) itemDepth = depth;
          } else if (c === RIGHT_BRACE || c === RIGHT_BRACKET) depth--;
          continue;
        }
      }
      if (isWhitespace(c)) continue;
      switch (state) {
        case 'root':
          if (c !== LEFT_BRACE) fail(i, 'expected the opening "{" of a bundle object');
          state = 'firstKey';
          break;
        case 'firstKey':
        case 'needKey':
          if (state === 'firstKey' && c === RIGHT_BRACE) { state = 'done'; break; }
          if (c !== QUOTE) fail(i, 'expected a property name');
          start = i;
          state = 'key';
          break;
        case 'colon':
          if (c !== COLON) fail(i, 'expected ":" after property name');
          state = 'needValue';
          break;
        case 'needValue':
        case 'firstElement':
        case 'needElement':
          if (state === 'needValue' && c === LEFT_BRACKET) {
            array = [];
            result[key] = array;
            state = 'firstElement';
          } else if (state === 'firstElement' && c === RIGHT_BRACKET) {
            array = null;
            state = 'separator';
          } else {
            start = i;
            itemDepth = 0;
            state = 'value';
            i--; // Process this byte as the first byte of the value.
          }
          break;
        case 'separator':
          if (c === COMMA) state = array === null ? 'needKey' : 'needElement';
          else if (array !== null && c === RIGHT_BRACKET) array = null;
          else if (array === null && c === RIGHT_BRACE) state = 'done';
          else fail(i, 'expected a comma or closing delimiter');
          break;
        case 'done':
          fail(i, 'expected end of file after the bundle object');
      }
    }
    // Stream just the unfinished piece, including a partial UTF-8 sequence.
    if (start >= 0) carried += decode(bytes.length, true);
    offset += bytes.length;
  }

  function finish(): Record<string, unknown> {
    if (state !== 'done') fail(0, 'truncated bundle JSON');
    return { ...result };
  }
  return { push, finish };
}
