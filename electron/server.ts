/** The desktop app's own web server: the built app plus Strava, on localhost only. */
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join, resolve, sep } from 'node:path';
import { fileStore, isStravaPath, respond } from '../server/node.ts';
import { createStravaHandler, FIRST_RIDER, notConfigured } from '../server/strava.ts';
import { readKeys } from './config.ts';

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  png: 'image/png',
  svg: 'image/svg+xml',
};

const POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://intervals.icu";

export interface AppServer {
  /** Call after the Strava keys have changed. */
  reload(): void;
  close(): void;
}

export async function startAppServer(options: { dist: string; data: string; port: number }): Promise<AppServer> {
  const { data, port } = options;
  const dist = resolve(options.dist);
  const build = () => {
    const keys = readKeys(data);
    if (!keys) return notConfigured('Add your own keys under SETTINGS → CONNECT → STRAVA KEYS.');
    return createStravaHandler(
      { ...keys, redirectUri: `http://localhost:${port}/auth/strava/callback` },
      (rider) => fileStore(join(data, `strava-tokens${rider === FIRST_RIDER ? '' : `-${rider}`}.json`)),
    );
  };
  let strava = build();

  const plain = (res: ServerResponse, status: number, type: string, body: string) => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  };

  const file = async (req: IncomingMessage, res: ServerResponse) => {
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    } catch {
      return plain(res, 400, 'text/plain', 'Bad request');
    }
    const target = resolve(dist, `.${path === '/' ? '/index.html' : path}`);
    if (req.method !== 'GET' || !target.startsWith(dist + sep)) return plain(res, 404, 'text/plain', 'Not found');
    try {
      const body = await readFile(target);
      res.writeHead(200, {
        'content-type': TYPES[target.slice(target.lastIndexOf('.') + 1)] ?? 'application/octet-stream',
        'content-security-policy': POLICY,
        'cache-control': 'no-cache',
      });
      res.end(body);
    } catch {
      plain(res, 404, 'text/plain', 'Not found');
    }
  };

  const listener = (req: IncomingMessage, res: ServerResponse) => {
    if (!isStravaPath(req.url ?? '')) return void file(req, res);
    respond(strava, req, res, () => void file(req, res));
  };

  const listen = (host: string) =>
    new Promise<Server | null>((done, fail) => {
      const server = createServer(listener);
      server.once('error', (e: NodeJS.ErrnoException) =>
        // A machine without IPv6 is fine; a port that is taken is not.
        e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT' ? done(null) : fail(e));
      server.listen(port, host, () => done(server));
    });

  // "localhost" may mean either address, so answer on both and nowhere else.
  const servers: Server[] = [];
  const close = () => servers.forEach((s) => {
    s.closeAllConnections();
    s.close();
  });
  try {
    for (const host of ['127.0.0.1', '::1']) {
      const server = await listen(host);
      if (server) servers.push(server);
    }
  } catch (e) {
    close();
    throw e;
  }
  return { reload: () => (strava = build()), close };
}
