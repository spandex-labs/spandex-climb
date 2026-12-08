/** Browser side of the Strava connection. It only talks to the app's own server. */
import type { Ride } from '../workout/types';
import { encodeFit } from './fit';

const forRider = (rider: string) => new URLSearchParams({ rider }).toString();

/** The static web version: there is no server, so no Strava. */
export const HOSTED = import.meta.env.MODE === 'pages';

export const stravaLogin = (rider: string) => `/auth/strava/login?${forRider(rider)}`;

export interface StravaStatus {
  /** False while the app has no Strava keys; `hint` then says where to put them. */
  configured: boolean;
  hint?: string;
  connected: boolean;
  athlete: string;
}

export interface UploadResult {
  state: 'done' | 'duplicate' | 'processing';
  activityId?: string;
}

class NoServer extends Error {}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init).catch(() => null);
  const body = await res?.json().catch(() => null);
  if (!body) throw new NoServer('Strava needs the app server: start it with npm run dev.');
  if (!res!.ok) throw new Error(body.error ?? `Strava request failed (HTTP ${res!.status}).`);
  return body as T;
}

/** Null when no server answers, as on a static web host. */
export async function stravaStatus(rider: string): Promise<StravaStatus | null> {
  if (HOSTED) return null;
  try {
    return await call<StravaStatus>(`/api/strava/status?${forRider(rider)}`);
  } catch (e) {
    if (e instanceof NoServer) return null;
    throw e;
  }
}

export const stravaDisconnect = (rider: string) =>
  call<{ revoked: boolean }>(`/api/strava/disconnect?${forRider(rider)}`, { method: 'POST' });

export function stravaUpload(ride: Ride, rider: string, name: string, description: string): Promise<UploadResult> {
  const query = new URLSearchParams({ name, description, externalId: ride.id, rider });
  return call<UploadResult>(`/api/strava/upload?${query}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: encodeFit(ride),
  });
}
