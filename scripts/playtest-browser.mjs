// Keep Vite's process-level signal handlers out of the browser owner.
// The ready URL comes from our worker's listening socket, never a port probe.
import { Worker } from 'node:worker_threads';
import { setTimeout as delay } from 'node:timers/promises';

export function openPlaytestServer(useDev) {
  const worker = new Worker(new URL('./playtest-vite.mjs', import.meta.url), {
    workerData: { useDev }, execArgv: [],
  });
  const exited = new Promise(resolve => worker.once('exit', resolve));
  const ready = new Promise((resolve, reject) => {
    worker.once('message', resolve);
    worker.once('error', reject);
    exited.then(code => reject(new Error(`Vite exited during startup (code ${code})`)));
  });
  return {
    ready,
    async close() {
      worker.postMessage('close');
      const exit = await Promise.race([exited, delay(5000, null, { ref: false })]);
      if (exit === null) await worker.terminate();
    },
  };
}

async function interruptible(signal, work) {
  signal.throwIfAborted();
  let onAbort;
  const interrupted = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([interrupted, Promise.resolve().then(work)]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

export async function withPlaytestPage({ open, launch, signal }, play) {
  signal.throwIfAborted();
  const server = open();
  try {
    const startup = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
    const url = await interruptible(startup, () => server.ready);
    signal.throwIfAborted();
    // Do not race acquisition against the signal. A late handle would be
    // lost before finally had a chance to close it.
    const browser = await launch();
    try {
      signal.throwIfAborted();
      const context = await browser.newContext();
      try {
        signal.throwIfAborted();
        const page = await context.newPage();
        return await interruptible(signal, () => play(page, url));
      } finally {
        await context.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}
