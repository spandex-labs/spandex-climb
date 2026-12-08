import { withKeyForm, readKeys as readKeyFile } from '../server/keys';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_PORT, readKeys, readPort, writeKeys } from '../electron/config.ts';
import { startAppServer } from '../electron/server.ts';

const root = mkdtempSync(join(tmpdir(), 'spandex-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const secret = 'a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0';

describe('desktop app', () => {
  it('keeps the Strava keys in the user-data folder, readable by the owner only', () => {
    const data = join(root, 'data');
    expect(readKeys(data)).toBeNull();
    expect(writeKeys(data, 'abc', secret)).not.toBe('');
    expect(writeKeys(data, '12345', 'two\nlines')).not.toBe('');
    expect(writeKeys(data, ' 12345 ', secret)).toBe('');
    expect(readKeys(data)).toEqual({ clientId: '12345', clientSecret: secret });
    if (process.platform !== 'win32') expect(statSync(join(data, '.env')).mode & 0o777).toBe(0o600);
  });

  it('uses a fixed port unless config.json names another', () => {
    const data = join(root, 'port');
    mkdirSync(data);
    expect(readPort(data)).toBe(DEFAULT_PORT);
    writeFileSync(join(data, 'config.json'), '{"port": 47911}');
    expect(readPort(data)).toBe(47911);
    writeFileSync(join(data, 'config.json'), '{"port": 80}');
    expect(readPort(data)).toBe(DEFAULT_PORT);
  });

  it('serves the built app and Strava, and nothing outside the build', async () => {
    const dist = join(root, 'dist');
    const data = join(root, 'serve');
    mkdirSync(dist);
    writeFileSync(join(dist, 'index.html'), '<title>app</title>');
    writeFileSync(join(root, 'outside.txt'), 'private');
    const port = 47000 + Math.floor(Math.random() * 700);
    const server = await startAppServer({ dist, data, port });
    const get = (path: string) => fetch(`http://localhost:${port}${path}`, { redirect: 'manual' });
    try {
      expect(await (await get('/?debug')).text()).toContain('app');
      expect((await get('/%2e%2e%2foutside.txt')).status).toBe(404);
      expect(await (await get('/api/strava/status')).json()).toMatchObject({ configured: false, connected: false });
      expect((await get('/auth/strava/login')).status).toBe(503);

      writeKeys(data, '12345', secret);
      server.reload();
      expect(await (await get('/api/strava/status')).json()).toEqual({ configured: true, connected: false, athlete: '' });
      const login = (await get('/auth/strava/login')).headers.get('location')!;
      expect(new URL(login).searchParams.get('redirect_uri')).toBe(`http://localhost:${port}/auth/strava/callback`);
      expect(login).not.toContain(secret);
      // A taken port is an error, not a silent move to another address.
      await expect(startAppServer({ dist, data, port })).rejects.toThrow();
    } finally {
      server.close();
    }
    expect(readFileSync(join(data, '.env'), 'utf8')).toContain(secret);
  });
});

describe('Strava key form on the local server', () => {
  const path = join(root, 'form', '.env.strava-keys');
  let builds = 0;
  const handle = withKeyForm({
    path,
    origin: 'http://localhost:5173',
    current: () => readKeyFile(path),
    build: () => {
      builds++;
      return async () => null;
    },
  });
  const ask = async (method: string, origin: string | null, body?: object) => {
    const headers: Record<string, string> = { host: 'localhost:5173' };
    if (origin) headers.origin = origin;
    const res = (await handle(new Request('http://localhost:5173/api/strava/keys', { method, headers, body: body && JSON.stringify(body) })))!;
    return { status: res.status, text: await res.text() };
  };

  it('saves keys from the app only, and never gives the secret back', async () => {
    const keys = { clientId: '42', clientSecret: secret };
    expect((await ask('POST', 'http://localhost:3000', keys)).status).toBe(403);
    expect((await ask('POST', null, keys)).status).toBe(403);
    expect((await ask('POST', 'http://localhost:5173', { clientId: 'x', clientSecret: secret })).status).toBe(400);
    expect(readKeyFile(path)).toBeNull();
    expect((await ask('POST', 'http://localhost:5173', keys)).status).toBe(200);
    expect(readKeyFile(path)).toEqual(keys);
    expect(builds).toBe(2);
    const read = await ask('GET', null);
    expect(JSON.parse(read.text)).toEqual({ clientId: '42', configured: true });
    expect(read.text).not.toContain(secret);
  });
});
