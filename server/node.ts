/** Node side of the Strava handler, shared by the Vite server and the desktop app. */
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { TokenStore } from './strava.ts';

const MAX_BODY = 16 * 1024 * 1024;

export function fileStore(path: string): TokenStore {
  return {
    async load() {
      try {
        return JSON.parse(await readFile(path, 'utf8'));
      } catch {
        return null;
      }
    },
    async save(tokens) {
      await writeFile(`${path}.new`, JSON.stringify(tokens), { mode: 0o600 });
      await rename(`${path}.new`, path);
    },
    async clear() {
      await rm(path, { force: true });
    },
  };
}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  let size = 0;
  if (req.method === 'POST') {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) throw new Error('Request too large');
      chunks.push(chunk);
    }
  }
  const headers = new Headers();
  for (const name of ['host', 'origin']) {
    const value = req.headers[name];
    if (typeof value === 'string') headers.set(name, value);
  }
  return new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers,
    body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
  });
}

export const isStravaPath = (url: string) => /^\/(auth|api)\/strava\//.test(url);

/** Answers a Node request with a web-standard handler; `next` takes what it declines. */
export function respond(
  handle: (request: Request) => Promise<Response | null>,
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  void (async () => {
    const reply = await handle(await toRequest(req));
    if (!reply) return next();
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    res.end(Buffer.from(await reply.arrayBuffer()));
  })().catch(() => {
    res.writeHead(500);
    res.end();
  });
}
