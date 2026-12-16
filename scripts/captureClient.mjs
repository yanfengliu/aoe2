import { Agent, get } from 'node:http';

// A long screenshot sweep on Windows can run out of outgoing ports. In
// this opt-in mode only, send the freshness check and every page GET to
// the real preview over one dedicated local socket. Routing disables
// Chromium's HTTP cache. Never use this for timings or the browser suite.
export function captureClient(previewPort, value) {
  if (value === undefined) return null;
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1024 || port >= 49152 || port === previewPort) {
    throw new Error('CAPTURE_CLIENT_PORT must be a separate local port in the range 1024-49151.');
  }
  const origin = new URL(`http://127.0.0.1:${previewPort}`).origin;
  const agent = new Agent({ keepAlive: true, maxSockets: 1, maxTotalSockets: 1 });
  let failed;

  async function read(url, headers = {}) {
    const target = new URL(url);
    if (target.origin !== origin || target.username || target.password) throw new Error('Expected the preview origin');
    const forwarded = Object.fromEntries(Object.entries(headers)
      .filter(([name]) => ['accept', 'accept-language', 'range'].includes(name)));
    return new Promise((resolve, reject) => {
      const req = get({
        host: '127.0.0.1', port: previewPort, path: target.pathname + target.search,
        localAddress: '127.0.0.1', localPort: port, agent,
        headers: { ...forwarded, 'accept-encoding': 'identity' },
      }, response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () => {
          const sent = { ...response.headers };
          for (const key of ['connection', 'keep-alive', 'transfer-encoding']) delete sent[key];
          if (!response.complete) return reject(new Error('Incomplete Vite response'));
          resolve({ body: Buffer.concat(chunks), headers: sent, status: response.statusCode });
        });
      });
      req.setTimeout(15_000, () => req.destroy(new Error('Vite preview timed out')));
      req.on('error', reject);
    });
  }

  async function attach(context) {
    await context.route(`${origin}/**`, async route => {
      const request = route.request();
      try {
        if (request.method() !== 'GET') throw new Error('Expected a GET for a screenshot');
        await route.fulfill(await read(request.url(), request.headers()));
      } catch (error) {
        failed ??= error;
        await route.abort('failed').catch(() => {});
      }
    });
  }

  return {
    read, attach,
    check() { if (failed) throw failed; },
    close() { agent.destroy(); },
  };
}

export async function verifyCapturePreview(previewPort, localHtml, client) {
  const url = `http://127.0.0.1:${previewPort}/`;
  let servedHtml;
  try {
    const response = client ? await client.read(url) : await fetch(url);
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    servedHtml = client ? response.body.toString('utf8') : await response.text();
  } catch (error) {
    throw new Error(
      `No vite preview answered on port ${previewPort} (${error.message}). Start one from this `
      + `checkout (npm run preview -- --host 127.0.0.1 --port ${previewPort} --strictPort) or set `
      + 'PREVIEW_PORT to the port of the one that is running.',
    );
  }
  // Compare both the JavaScript and CSS content hashes. A different
  // checkout can have the same JavaScript after a style-only change.
  const bundleOf = (html) => [...new Set(html.match(/assets\/[\w.-]+/g) ?? [])].sort().join(' ');
  const localBundle = bundleOf(localHtml);
  const servedBundle = bundleOf(servedHtml);
  if (!localBundle || servedBundle !== localBundle) {
    throw new Error(
      `The preview on port ${previewPort} serves [${servedBundle || 'no hashed assets'}] but this `
      + `checkout's dist/ holds [${localBundle}]: another checkout's (or a stale) vite preview holds `
      + 'the port. Restart it from this checkout, or capture with PREVIEW_PORT=<its port>.',
    );
  }
}
