// Startet einen Vite-Entwicklungsserver für Tests und liefert die Adresse.
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function startServer(port = 0) {
  const server = await createServer({
    root,
    logLevel: 'error',
    server: { port: port || 5180 + Math.floor(Math.random() * 400), strictPort: false, host: '127.0.0.1' },
  });
  await server.listen();
  const addr = server.httpServer.address();
  const url = `http://127.0.0.1:${addr.port}`;
  return { url, close: () => server.close() };
}
