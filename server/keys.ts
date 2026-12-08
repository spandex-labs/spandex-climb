/**
 * The rider's own Strava keys, kept in a file on this computer and nowhere else.
 * Used by the desktop app and by the local server. Nothing here is ever logged.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Keys {
  clientId: string;
  clientSecret: string;
}

export function readKeys(path: string): Keys | null {
  let text = '';
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return null;
  }
  const values = new Map(
    text
      .split('\n')
      .map((line) => /^\s*(STRAVA_[A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line))
      .filter((m) => m !== null)
      .map((m) => [m[1], m[2]]),
  );
  const clientId = values.get('STRAVA_CLIENT_ID') ?? '';
  const clientSecret = values.get('STRAVA_CLIENT_SECRET') ?? '';
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** Returns a message for the rider if the values cannot be right, else ''. */
export function writeKeys(path: string, clientId: unknown, clientSecret: unknown): string {
  const id = String(clientId ?? '').trim();
  const secret = String(clientSecret ?? '').trim();
  if (!/^\d{1,12}$/.test(id)) return 'The client ID is a number, shown on your Strava API page.';
  if (!/^[A-Za-z0-9]{16,128}$/.test(secret)) return 'That does not look like a client secret. Copy it again.';
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.new`, `STRAVA_CLIENT_ID=${id}\nSTRAVA_CLIENT_SECRET=${secret}\n`, { mode: 0o600 });
  renameSync(`${path}.new`, path);
  return '';
}

type Handler = (request: Request) => Promise<Response | null>;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

/**
 * Adds `/api/strava/keys` to a Strava handler, for the local server's SETTINGS screen.
 * The secret goes in and never comes back; `build` makes a fresh handler after a change.
 */
export function withKeyForm(options: { path: string; origin: string; current(): Keys | null; build(): Handler }): Handler {
  let handle = options.build();
  const ours = new URL(options.origin);
  return async (request) => {
    if (new URL(request.url).pathname !== '/api/strava/keys') return handle(request);
    // Only the app's own page: not another site, not another localhost port.
    if (request.headers.get('host') !== ours.host) return json({ error: `Open the app at ${ours.origin}` }, 403);
    const origin = request.headers.get('origin');
    const keys = options.current();
    if (request.method === 'GET' && (origin === null || origin === ours.origin)) {
      return json({ clientId: keys?.clientId ?? '', configured: !!keys });
    }
    if (request.method !== 'POST' || origin !== ours.origin) return json({ error: 'Forbidden' }, 403);
    const body = (await request.json().catch(() => null)) as { clientId?: unknown; clientSecret?: unknown } | null;
    try {
      const problem = writeKeys(options.path, body?.clientId, body?.clientSecret);
      if (problem) return json({ error: problem }, 400);
    } catch {
      return json({ error: 'The keys could not be written to disk.' }, 500);
    }
    handle = options.build();
    return json({ configured: true });
  };
}
