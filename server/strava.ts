/**
 * Strava sign-in and upload. Runs only in the local server: the client secret and
 * the tokens never reach the browser and are never logged.
 * Written against web standard Request/Response so it can be tested directly.
 */

const OAUTH = 'https://www.strava.com/oauth';
/** Strava has announced https://api-v3.strava.com as the new base from 4 January 2027. */
const API = 'https://www.strava.com/api/v3';

const STATE_LIFETIME = 10 * 60_000;
const MAX_UPLOAD = 15 * 1024 * 1024;
const POLL_TRIES = 20;

export interface StravaConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch seconds. */
  expiresAt: number;
  athlete: string;
}

export interface TokenStore {
  load(): Promise<Tokens | null>;
  save(tokens: Tokens): Promise<void>;
  clear(): Promise<void>;
}

export interface Deps {
  fetch?: typeof fetch;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

/** A problem with a message that is safe to show the rider. */
class Problem extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

/** The tab opened for sign-in ends here. The text is fixed: nothing from the request is echoed. */
const page = (title: string, text: string, status = 200) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><title>${title}</title>
<body style="background:#140a2e;color:#f4ecff;font:16px ui-monospace,Menlo,monospace;padding:3rem">
<h1 style="color:#ffe14d">${title}</h1><p>${text}</p></body>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );

/** Strava error strings may contain markup. */
const plain = (s: string) => s.replace(/<[^>]*>/g, '').trim().slice(0, 200);

/**
 * Stands in while there are no keys, so the app works without Strava.
 * `hint` tells the rider where the keys go.
 */
export function notConfigured(hint: string) {
  return async function handle(request: Request): Promise<Response | null> {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/auth/strava/') && !path.startsWith('/api/strava/')) return null;
    if (path === '/api/strava/status') return json({ configured: false, connected: false, athlete: '', hint });
    const message = `Strava not configured. ${hint}`;
    return path.startsWith('/api/') ? json({ error: message }, 503) : page('Strava not configured', hint, 503);
  };
}

/** The rider whose sign-in keeps the original token file. */
export const FIRST_RIDER = 'rider-1';

export function createStravaHandler(config: StravaConfig, storeFor: (rider: string) => TokenStore, deps: Deps = {}) {
  const http = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const redirect = new URL(config.redirectUri);
  const states = new Map<string, { expires: number; rider: string }>();
  const refreshing = new Map<string, Promise<Tokens>>();

  async function tokenRequest(params: Record<string, string>): Promise<Response> {
    return http(`${OAUTH}/token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...params }),
    });
  }

  async function refresh(store: TokenStore, old: Tokens): Promise<Tokens> {
    const res = await tokenRequest({ grant_type: 'refresh_token', refresh_token: old.refreshToken });
    if (res.status === 400 || res.status === 401) {
      await store.clear();
      throw new Problem('Strava sign-in has expired. Connect Strava again.', 401);
    }
    if (!res.ok) throw new Problem(`Strava could not renew the sign-in (HTTP ${res.status}). Try again.`);
    const body = await res.json();
    // The refresh token rotates and the old one dies at once, so save before use.
    const next = {
      accessToken: String(body.access_token),
      refreshToken: String(body.refresh_token),
      expiresAt: Number(body.expires_at),
      athlete: old.athlete,
    };
    await store.save(next);
    return next;
  }

  async function accessToken(rider: string): Promise<string> {
    const store = storeFor(rider);
    const tokens = await store.load();
    if (!tokens) throw new Problem('Strava is not connected.', 401);
    if (tokens.expiresAt * 1000 - now() > 5 * 60_000) return tokens.accessToken;
    let pending = refreshing.get(rider);
    if (!pending) {
      pending = refresh(store, tokens).finally(() => refreshing.delete(rider));
      refreshing.set(rider, pending);
    }
    return (await pending).accessToken;
  }

  async function login(rider: string): Promise<Response> {
    for (const [state, entry] of states) if (entry.expires < now()) states.delete(state);
    const state = crypto.randomUUID();
    states.set(state, { expires: now() + STATE_LIFETIME, rider });
    const url = new URL(`${OAUTH}/authorize`);
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      // Always ask, so a rider sees which Strava account the browser is signed in to.
      approval_prompt: 'force',
      scope: 'activity:write',
      state,
    }).toString();
    return new Response(null, { status: 302, headers: { location: url.toString(), 'cache-control': 'no-store' } });
  }

  async function callback(query: URLSearchParams): Promise<Response> {
    const state = query.get('state') ?? '';
    const entry = states.get(state);
    states.delete(state);
    if (!entry || entry.expires < now()) {
      return page('Sign-in expired', 'Close this tab and press CONNECT STRAVA again.', 400);
    }
    if (query.get('error')) return page('Not connected', 'You did not authorize the app. Close this tab.');
    if (!(query.get('scope') ?? '').split(/[ ,]+/).includes('activity:write')) {
      return page('Upload permission missing', 'Connect again and leave the upload box ticked.', 400);
    }
    const res = await tokenRequest({ grant_type: 'authorization_code', code: query.get('code') ?? '' });
    if (!res.ok) {
      return page('Not connected', `Strava refused the sign-in (HTTP ${res.status}). Check the client ID and secret.`, 502);
    }
    const body = await res.json();
    await storeFor(entry.rider).save({
      accessToken: String(body.access_token),
      refreshToken: String(body.refresh_token),
      expiresAt: Number(body.expires_at),
      athlete: [body.athlete?.firstname, body.athlete?.lastname].filter(Boolean).join(' '),
    });
    return page('Strava connected', 'Close this tab and go back to SPANDEX CLIMB.');
  }

  async function upload(request: Request, query: URLSearchParams, rider: string): Promise<Response> {
    const store = storeFor(rider);
    const bytes = new Uint8Array(await request.arrayBuffer());
    const isFit = bytes.length > 14 && String.fromCharCode(...bytes.subarray(8, 12)) === '.FIT';
    if (!isFit || bytes.length > MAX_UPLOAD) throw new Problem('That is not a FIT file.', 400);

    const token = await accessToken(rider);
    const authorization = { authorization: `Bearer ${token}` };
    const externalId = (query.get('externalId') ?? 'ride').replace(/[^\w-]/g, '').slice(0, 80);
    const form = new FormData();
    form.set('file', new Blob([bytes]), `${externalId}.fit`);
    form.set('data_type', 'fit');
    form.set('sport_type', 'VirtualRide');
    form.set('trainer', '1');
    form.set('external_id', externalId);
    form.set('name', (query.get('name') ?? '').slice(0, 120) || 'SPANDEX CLIMB ride');
    const description = query.get('description')?.slice(0, 1000);
    if (description) form.set('description', description);

    const check = async (res: Response) => {
      if (res.status === 401) {
        await store.clear();
        throw new Problem('Strava no longer accepts the sign-in. Connect Strava again.', 401);
      }
      if (res.status === 429) throw new Problem('Strava rate limit reached. Try again in 15 minutes.', 429);
      const body = await res.json().catch(() => ({}));
      const error = body.error ? plain(String(body.error)) : '';
      if (error) return { body, error };
      if (!res.ok) throw new Problem(`Strava rejected the upload (HTTP ${res.status}).`);
      return { body, error };
    };

    let result = await check(await http(`${API}/uploads`, { method: 'POST', headers: authorization, body: form }));
    const uploadId = String(result.body.id_str ?? result.body.id ?? '');
    for (let i = 0; ; i++) {
      if (result.error) {
        // The raw text holds the link to the existing activity.
        const duplicate = /duplicate of\D*(\d+)/i.exec(String(result.body.error));
        if (duplicate) return json({ state: 'duplicate', activityId: duplicate[1] });
        throw new Problem(`Strava: ${result.error}`);
      }
      if (result.body.activity_id) return json({ state: 'done', activityId: String(result.body.activity_id) });
      if (!uploadId || i >= POLL_TRIES) return json({ state: 'processing' });
      await wait(1000); // Strava asks for at most one poll a second.
      result = await check(await http(`${API}/uploads/${encodeURIComponent(uploadId)}`, { headers: authorization }));
    }
  }

  async function disconnect(rider: string): Promise<Response> {
    const store = storeFor(rider);
    const tokens = await store.load();
    let revoked = true;
    if (tokens) {
      try {
        const res = await http(`${OAUTH}/revoke`, {
          method: 'POST',
          headers: { authorization: `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}` },
          body: new URLSearchParams({ token: tokens.refreshToken, token_type_hint: 'refresh_token' }),
        });
        revoked = res.ok;
      } catch {
        revoked = false;
      }
      await store.clear();
    }
    return json({ revoked });
  }

  /** Returns null for requests that are not ours. */
  return async function handle(request: Request): Promise<Response | null> {
    const url = new URL(request.url);
    const path = url.pathname;
    const isCallback = path === redirect.pathname;
    if (!isCallback && !path.startsWith('/auth/strava/') && !path.startsWith('/api/strava/')) return null;

    // Only the app's own address: this blocks DNS rebinding from other sites.
    if (request.headers.get('host') !== redirect.host) {
      return json({ error: `Open the app at ${redirect.origin}` }, 403);
    }
    // Vite's own CORS rules admit every localhost port, so check the caller here.
    const origin = request.headers.get('origin');
    if (path.startsWith('/api/') && origin !== null && origin !== redirect.origin) {
      return json({ error: 'Forbidden' }, 403);
    }
    // The rider id ends up in a file name, so its alphabet is restricted.
    const rider = url.searchParams.get('rider') ?? FIRST_RIDER;
    if (!/^[a-z0-9-]{1,40}$/.test(rider)) return json({ error: 'Unknown rider' }, 400);
    try {
      if (request.method === 'GET') {
        if (isCallback) return await callback(url.searchParams);
        if (path === '/auth/strava/login') return await login(rider);
        if (path === '/api/strava/status') {
          const tokens = await storeFor(rider).load();
          return json({ configured: true, connected: !!tokens, athlete: tokens?.athlete ?? '' });
        }
      }
      if (request.method === 'POST') {
        // Other sites, including other localhost ports, may not act for the rider.
        if (request.headers.get('origin') !== redirect.origin) return json({ error: 'Forbidden' }, 403);
        if (path === '/api/strava/upload') return await upload(request, url.searchParams, rider);
        if (path === '/api/strava/disconnect') return await disconnect(rider);
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      // Unknown errors are not forwarded: they could quote a request.
      const problem = e instanceof Problem ? e : new Problem('Could not reach Strava. Check your connection and try again.');
      return isCallback ? page('Not connected', problem.message, problem.status) : json({ error: problem.message }, problem.status);
    }
  };
}
