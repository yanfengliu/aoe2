import { parentPort, workerData } from 'node:worker_threads';
import { createServer, preview } from 'vite';

const done = new Promise(resolve => parentPort.once('message', resolve));
// Ask the OS for a free preview port. The dev server also needs a stable
// HMR port, so fail immediately on a collision there.
const listen = { host: '127.0.0.1', port: workerData.useDev ? 5174 : 0, strictPort: true, open: false };
const server = workerData.useDev
  ? await createServer({ server: listen })
  : await preview({ preview: listen });
try {
  if (workerData.useDev) await server.listen();
  const { port } = server.httpServer.address();
  parentPort.postMessage(`http://127.0.0.1:${port}`);
  await done;
} finally {
  await server.close();
  parentPort.close();
}
