/** Hooks the Strava handler into `npm run dev` and `npm run preview`. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';
import { readKeys, withKeyForm } from './keys.ts';
import { fileStore, isStravaPath, respond } from './node.ts';
import { createStravaHandler, FIRST_RIDER, notConfigured } from './strava.ts';

export function strava(root: string): Plugin {
  let mode = 'development';

  const install = (server: { middlewares: { use(fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void): void } }) => {
    const env = loadEnv(mode, root, 'STRAVA_');
    const value = (name: string) => env[name]?.trim() ?? '';
    const redirectUri = value('STRAVA_REDIRECT_URI') || 'http://localhost:5173/auth/strava/callback';
    // Keys typed under SETTINGS win over .env. The `.env.` prefix matters: git ignores it and Vite refuses to serve it.
    const saved = `${root}.env.strava-keys`;
    const current = () => {
      const fromFile = readKeys(saved);
      if (fromFile) return fromFile;
      const clientId = value('STRAVA_CLIENT_ID');
      const clientSecret = value('STRAVA_CLIENT_SECRET');
      return clientId && clientSecret ? { clientId, clientSecret } : null;
    };
    // Never log the values.
    if (!current()) console.log('Strava not configured, uploads are off. To turn them on, use SETTINGS → CONNECT → STRAVA KEYS in the app.');

    const handle = withKeyForm({
      path: saved,
      origin: new URL(redirectUri).origin,
      current,
      build: () => {
        const keys = current();
        if (!keys) return notConfigured('Add your own keys under SETTINGS → CONNECT → STRAVA KEYS.');
        // One token file per rider.
        return createStravaHandler({ ...keys, redirectUri }, (rider) =>
          fileStore(`${root}.env.strava-tokens${rider === FIRST_RIDER ? '' : `-${rider}`}`));
      },
    });

    server.middlewares.use((req, res, next) => {
      if (!isStravaPath(req.url ?? '')) return next();
      respond(handle, req, res, next);
    });
  };

  return {
    name: 'strava',
    // Servers only. Strava is optional: without keys the app runs and says so under SETTINGS.
    apply: (_config, env) => env.command === 'serve' && env.mode !== 'test',
    configResolved(config) {
      mode = config.mode;
    },
    configureServer: install,
    configurePreviewServer: install,
  };
}
