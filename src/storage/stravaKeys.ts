/** Reading and saving the rider's own Strava keys, in the desktop app or through the local server. */
import { desktop } from '../desktop';

export interface KeyStore {
  /** The secret itself is never given to the page. */
  strava(): Promise<{ clientId: string; configured: boolean } | null>;
  /** Resolves to a message if the keys were refused, else ''. */
  saveStrava(clientId: string, clientSecret: string): Promise<string>;
}

const localServer: KeyStore = {
  async strava() {
    const res = await fetch('/api/strava/keys').catch(() => null);
    return res?.ok ? res.json().catch(() => null) : null;
  },
  async saveStrava(clientId, clientSecret) {
    const res = await fetch('/api/strava/keys', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    }).catch(() => null);
    if (res?.ok) return '';
    const body = await res?.json().catch(() => null);
    return body?.error ?? 'The keys could not be saved: is the app server running?';
  },
};

export const keyStore = (): KeyStore => desktop() ?? localServer;
