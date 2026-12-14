import type { SessionBundle } from 'civ-engine';
import { bundleJsonBlob } from './bundleJson';

// Per DESIGN §5: re-embedding procedure converts sidecar-stored
// attachments to dataUrl-embedded ones so the exported JSON Blob is
// self-contained.
export async function reembedBundle(
  bundle: SessionBundle,
  readBytes: (id: string) => Uint8Array | Promise<Uint8Array>,
): Promise<Blob> {
  const rewritten = { ...bundle, attachments: [...bundle.attachments] };
  for (let i = 0; i < rewritten.attachments.length; i += 1) {
    const desc = rewritten.attachments[i];
    if ('dataUrl' in desc.ref) continue;
    if ('sidecar' in desc.ref) {
      const bytes = await readBytes(desc.id);
      const b64 = bytesToBase64(bytes);
      rewritten.attachments[i] = {
        id: desc.id,
        mime: desc.mime,
        sizeBytes: desc.sizeBytes,
        ref: { dataUrl: `data:${desc.mime};base64,${b64}` },
      };
    }
  }
  return bundleJsonBlob(rewritten);
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  // Node fallback for vitest tests in node env.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Buffer } = require('node:buffer') as { Buffer: typeof globalThis.Buffer };
  return Buffer.from(bytes).toString('base64');
}
