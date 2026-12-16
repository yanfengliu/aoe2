import { describe, expect, it } from 'vitest';
import { captureClient, verifyCapturePreview } from '../../scripts/captureClient.mjs';

describe('the optional single-connection screenshot reader', () => {
  it('leaves normal captures on native browser requests', () => {
    expect(captureClient(4173, undefined)).toBeNull();
  });

  it.each(['', 'bad', '80', '0', '63423', '65536', '1e4', '4173'])('rejects an unsafe or ambiguous source port %s', value => {
    expect(() => captureClient(4173, value)).toThrow(/CAPTURE_CLIENT_PORT/);
  });

  it('requires current JavaScript and CSS and a successful response even when the client port is fixed', async () => {
    const markup = '<script src="/assets/app-a.js"></script><link href="/assets/ui-b.css">';
    function check(body: string, status = 200, local = markup) {
      return verifyCapturePreview(4173, local, {
        async read(url: string) {
          expect(url).toBe('http://127.0.0.1:4173/');
          return { body: Buffer.from(body), status };
        },
      });
    }
    await expect(check(markup)).resolves.toBeUndefined();
    await expect(check(markup.replace('app-a', 'app-c'))).rejects.toThrow(/stale/);
    await expect(check(markup.replace('ui-b', 'ui-c'))).rejects.toThrow(/stale/);
    await expect(check(markup, 404)).rejects.toThrow(/status 404/);
    await expect(check('', 200, '')).rejects.toThrow(/no hashed assets/);
  });

  it('only accepts the checkout preview origin, including its port', async () => {
    const client = captureClient(4173, '18599')!;
    try {
      for (const url of ['https://127.0.0.1:4173/', 'http://localhost:4173/', 'http://127.0.0.1:4172/']) {
        await expect(client.read(url)).rejects.toThrow(/preview origin/);
      }
    } finally {
      client.close();
    }
  });
});
