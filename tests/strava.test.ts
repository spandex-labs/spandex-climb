import { describe, expect, it } from 'vitest';
import { createStravaHandler, notConfigured, type Tokens } from '../server/strava';

const SECRET = 'test-secret';
const ORIGIN = 'http://localhost:5173';
const config = { clientId: '42', clientSecret: SECRET, redirectUri: `${ORIGIN}/auth/strava/callback` };

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function setup(replies: Response[] = [], tokens: Tokens | null = null) {
  const calls: { url: string; init: RequestInit }[] = [];
  const memory = { tokens };
  /** Tokens of riders other than the first. */
  const others = new Map<string, Tokens | null>();
  let time = 1_000_000_000_000;
  const handle = createStravaHandler(
    config,
    (rider) =>
      rider === 'rider-1'
        ? {
            load: async () => memory.tokens,
            save: async (t: Tokens) => void (memory.tokens = t),
            clear: async () => void (memory.tokens = null),
          }
        : {
            load: async () => others.get(rider) ?? null,
            save: async (t: Tokens) => void others.set(rider, t),
            clear: async () => void others.delete(rider),
          },
    {
      now: () => time,
      wait: async () => {},
      fetch: (async (url: string, init: RequestInit) => {
        calls.push({ url: String(url), init });
        const next = replies.shift();
        if (!next) throw new Error(`unexpected ${url} ${SECRET}`);
        return next;
      }) as typeof fetch,
    },
  );
  const send = async (path: string, init: RequestInit & { origin?: string; host?: string } = {}) => {
    const headers: Record<string, string> = { host: init.host ?? 'localhost:5173' };
    if (init.method === 'POST') headers.origin = init.origin ?? ORIGIN;
    else if (init.origin) headers.origin = init.origin;
    const res = (await handle(new Request(ORIGIN + path, { ...init, headers })))!;
    return { status: res.status, location: res.headers.get('location'), text: await res.text() };
  };
  const login = async () => new URL((await send('/auth/strava/login')).location!);
  return { handle, send, login, calls, memory, others, later: (ms: number) => (time += ms) };
}

const fresh: Tokens = { accessToken: 'access', refreshToken: 'refresh', expiresAt: 2_000_000_000, athlete: 'A' };
const fit = () => {
  const bytes = new Uint8Array(20);
  bytes.set([...'.FIT'].map((c) => c.charCodeAt(0)), 8);
  return bytes;
};
const post = () => ({ method: 'POST', body: fit() });
const token = { access_token: 'new-access', refresh_token: 'new-refresh', expires_at: 2_000_000_000 };

describe('Strava sign-in', () => {
  it('redirects to Strava without exposing the secret', async () => {
    const { login } = setup();
    const url = await login();
    expect(url.origin + url.pathname).toBe('https://www.strava.com/oauth/authorize');
    expect(url.searchParams.get('scope')).toBe('activity:write');
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
    expect(url.toString()).not.toContain(SECRET);
  });

  it('exchanges the code and keeps the tokens on the server', async () => {
    const t = setup([reply({ ...token, athlete: { firstname: 'Ada', lastname: 'L' } })]);
    const state = (await t.login()).searchParams.get('state');
    const res = await t.send(`/auth/strava/callback?state=${state}&code=abc&scope=read,activity:write`);
    expect(res.status).toBe(200);
    expect(t.memory.tokens?.athlete).toBe('Ada L');
    expect(String(t.calls[0].init.body)).toContain('grant_type=authorization_code');
    const status = await t.send('/api/strava/status');
    expect(JSON.parse(status.text)).toEqual({ configured: true, connected: true, athlete: 'Ada L' });
    for (const text of [res.text, status.text]) expect(text).not.toMatch(/new-access|new-refresh|test-secret/);
  });

  it('rejects unknown, reused and expired state values', async () => {
    const t = setup([reply(token)]);
    expect((await t.send('/auth/strava/callback?state=forged&code=x&scope=activity:write')).status).toBe(400);
    const state = (await t.login()).searchParams.get('state');
    const url = `/auth/strava/callback?state=${state}&code=x&scope=activity:write`;
    expect((await t.send(url)).status).toBe(200);
    expect((await t.send(url)).status).toBe(400);
    const old = (await t.login()).searchParams.get('state');
    t.later(11 * 60_000);
    expect((await t.send(`/auth/strava/callback?state=${old}&code=x&scope=activity:write`)).status).toBe(400);
    expect(t.calls).toHaveLength(1);
  });

  it('needs the upload permission and handles a refusal', async () => {
    const t = setup();
    let state = (await t.login()).searchParams.get('state');
    expect((await t.send(`/auth/strava/callback?state=${state}&code=x&scope=read`)).status).toBe(400);
    state = (await t.login()).searchParams.get('state');
    expect((await t.send(`/auth/strava/callback?state=${state}&error=access_denied`)).text).toContain('did not authorize');
    expect(t.memory.tokens).toBeNull();
  });

  it('refuses other hosts and other origins, and ignores other paths', async () => {
    const t = setup([], fresh);
    expect((await t.send('/api/strava/status', { host: 'evil.example:5173' })).status).toBe(403);
    expect((await t.send('/api/strava/upload', { ...post(), origin: 'http://localhost:3000' })).status).toBe(403);
    expect((await t.send('/api/strava/disconnect', { method: 'POST', origin: 'https://evil.example' })).status).toBe(403);
    expect((await t.send('/api/strava/status', { origin: 'http://localhost:3000' })).status).toBe(403);
    expect(await t.handle(new Request(`${ORIGIN}/src/main.ts`))).toBeNull();
    expect(t.calls).toEqual([]);
    expect(t.memory.tokens).not.toBeNull();
  });
});

describe('Strava upload', () => {
  const accepted = () => reply({ id_str: '900', activity_id: null, error: null }, 201);

  it('uploads as an indoor virtual ride and polls until done', async () => {
    const t = setup([accepted(), reply({ activity_id: null, error: null }), reply({ activity_id: 12345, error: null })], fresh);
    const res = await t.send('/api/strava/upload?name=Sweet%20Spot&externalId=ride-1&description=ridden%20in%20Spandex%20Climb', post());
    expect(JSON.parse(res.text)).toEqual({ state: 'done', activityId: '12345' });
    const form = t.calls[0].init.body as FormData;
    expect(form.get('description')).toBe('ridden in Spandex Climb');
    expect([form.get('data_type'), form.get('sport_type'), form.get('trainer'), form.get('name'), form.get('external_id')]).toEqual([
      'fit', 'VirtualRide', '1', 'Sweet Spot', 'ride-1',
    ]);
    expect(t.calls[1].url).toBe('https://www.strava.com/api/v3/uploads/900');
  });

  it.each([
    'ride-1.fit duplicate of activity 777',
    "ride-1.fit duplicate of <a href='/activities/777' target='_blank'>Morning Ride</a>",
  ])('recognises a duplicate: %s', async (error) => {
    const t = setup([accepted(), reply({ error, activity_id: null })], fresh);
    expect(JSON.parse((await t.send('/api/strava/upload', post())).text)).toEqual({ state: 'duplicate', activityId: '777' });
  });

  it('shows other Strava errors without markup', async () => {
    const t = setup([reply({ error: '<b>bad file</b>' }, 400)], fresh);
    expect(JSON.parse((await t.send('/api/strava/upload', post())).text).error).toBe('Strava: bad file');
  });

  it('renews an expired token and saves the rotated refresh token', async () => {
    const t = setup([reply(token), accepted(), reply({ activity_id: 1 })], { ...fresh, expiresAt: 1 });
    expect((await t.send('/api/strava/upload', post())).status).toBe(200);
    expect(String(t.calls[0].init.body)).toContain('refresh_token=refresh');
    expect(t.memory.tokens?.refreshToken).toBe('new-refresh');
    expect(t.calls[1].init.headers).toEqual({ authorization: 'Bearer new-access' });
  });

  it('forgets a revoked sign-in but keeps it through a Strava outage', async () => {
    const revoked = setup([reply({}, 400)], { ...fresh, expiresAt: 1 });
    expect((await revoked.send('/api/strava/upload', post())).status).toBe(401);
    expect(revoked.memory.tokens).toBeNull();
    const outage = setup([reply({}, 503)], { ...fresh, expiresAt: 1 });
    expect((await outage.send('/api/strava/upload', post())).status).toBe(502);
    expect(outage.memory.tokens).not.toBeNull();
  });

  it('rejects non-FIT bodies and never forwards unknown errors', async () => {
    const t = setup([], fresh);
    expect((await t.send('/api/strava/upload', { method: 'POST', body: 'hello' })).status).toBe(400);
    const failed = await t.send('/api/strava/upload', post()); // fake fetch throws, quoting the secret
    expect(failed.status).toBe(502);
    expect(failed.text).not.toContain(SECRET);
  });

  it('revokes on disconnect and clears local tokens even if Strava fails', async () => {
    const t = setup([reply({})], fresh);
    expect(JSON.parse((await t.send('/api/strava/disconnect', { method: 'POST' })).text)).toEqual({ revoked: true });
    expect(t.calls[0].url).toBe('https://www.strava.com/oauth/revoke');
    expect(t.memory.tokens).toBeNull();
    const failing = setup([], fresh);
    expect(JSON.parse((await failing.send('/api/strava/disconnect', { method: 'POST' })).text)).toEqual({ revoked: false });
    expect(failing.memory.tokens).toBeNull();
  });
});

describe('Strava with two riders', () => {
  it('keeps each rider signed in separately', async () => {
    const t = setup([reply({ ...token, athlete: { firstname: 'Bea' } })], fresh);
    const login = new URL((await t.send('/auth/strava/login?rider=rider-abc')).location!);
    expect(login.searchParams.get('approval_prompt')).toBe('force');
    await t.send(`/auth/strava/callback?state=${login.searchParams.get('state')}&code=x&scope=activity:write`);
    expect(t.others.get('rider-abc')?.athlete).toBe('Bea');
    expect(t.memory.tokens).toEqual(fresh);
    expect(JSON.parse((await t.send('/api/strava/status?rider=rider-abc')).text).athlete).toBe('Bea');
    expect(JSON.parse((await t.send('/api/strava/status')).text).athlete).toBe('A');
    expect(JSON.parse((await t.send('/api/strava/status?rider=rider-new')).text).connected).toBe(false);
  });

  it('refuses a rider id that could escape the token folder', async () => {
    const t = setup();
    for (const rider of ['../.env', 'A B', '', 'x'.repeat(41)]) {
      expect((await t.send(`/api/strava/status?rider=${encodeURIComponent(rider)}`)).status).toBe(400);
    }
  });
});

describe('without Strava keys', () => {
  const handle = notConfigured('Add keys.');
  const ask = (path: string, method = 'GET') => handle(new Request(ORIGIN + path, { method }));

  it('says it is not configured and refuses the rest', async () => {
    const status = await ask('/api/strava/status?rider=rider-1');
    expect(status!.status).toBe(200);
    expect(await status!.json()).toEqual({ configured: false, connected: false, athlete: '', hint: 'Add keys.' });
    expect((await ask('/auth/strava/login'))!.status).toBe(503);
    expect(await (await ask('/api/strava/upload', 'POST'))!.json()).toEqual({ error: 'Strava not configured. Add keys.' });
    expect(await ask('/index.html')).toBeNull();
  });
});
