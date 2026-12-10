/**
 * The optional Intervals.icu connection. The browser talks to intervals.icu itself,
 * with the rider's own athlete ID and API key, and only when a button asks it to.
 * The key stays in this browser's storage: it is not part of settings or backups,
 * and is never put in a message or the console.
 */
import { buildTimeline } from '../workout/segments';
import type { Ride, Workout } from '../workout/types';
import { parseZwo, writeZwo } from '../workout/zwo';
import { safeFilename } from './download';
import { encodeFit } from './fit';

export const API = 'https://intervals.icu/api/v1';
const KEY = 'spandex-climb.intervals';
const TIMEOUT = 30_000;
/** Far more than any real workout. */
const MAX_FILE = 1_000_000;
const MAX_SECONDS = 24 * 3600;

export interface Account {
  athleteId: string;
  apiKey: string;
  /** The athlete's name, so a rider can see where things are going. */
  name: string;
}

export interface PlannedEvent {
  id: number;
  date: string;
  name: string;
  /** Seconds, when Intervals.icu says. */
  duration: number;
}

const isAthleteId = (id: string) => /^i?\d{1,12}$/.test(id);

/** One account per rider, as with Strava: a second rider's rides must not land in the first's. */
function accounts(): Record<string, Account> {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

export function intervalsAccount(rider: string): Account | null {
  const account = accounts()[rider];
  return account && isAthleteId(account.athleteId ?? '') && account.apiKey ? account : null;
}

export function disconnectIntervals(rider: string): void {
  const all = accounts();
  delete all[rider];
  if (Object.keys(all).length) localStorage.setItem(KEY, JSON.stringify(all));
  else localStorage.removeItem(KEY);
}

async function call(account: Account, path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...init.headers, authorization: `Basic ${btoa(`API_KEY:${account.apiKey}`)}` },
    signal: AbortSignal.timeout(TIMEOUT),
  }).catch(() => null);
  if (!res) throw new Error('Could not reach intervals.icu. Check your internet connection and try again.');
  if (res.status === 401 || res.status === 403) throw new Error('Intervals.icu did not accept that athlete ID and API key.');
  if (res.status === 404) throw new Error('Intervals.icu could not find that. Check the athlete ID.');
  if (res.status === 429) throw new Error('Intervals.icu asks to slow down. Try again in a few minutes.');
  if (!res.ok) throw new Error(`Intervals.icu answered with an error (HTTP ${res.status}).`);
  return res;
}

const athlete = (account: Account) => `/athlete/${encodeURIComponent(account.athleteId)}`;

/** Tries the details against Intervals.icu and keeps them only if they work. */
export async function connectIntervals(rider: string, athleteId: string, apiKey: string): Promise<Account> {
  const account = { athleteId: athleteId.trim(), apiKey: apiKey.trim(), name: '' };
  if (!isAthleteId(account.athleteId)) throw new Error('The athlete ID looks like i12345.');
  if (!/^[\x21-\x7e]{1,200}$/.test(account.apiKey)) throw new Error('Paste the API key from Intervals.icu.');
  const body = await (await call(account, athlete(account))).json().catch(() => null);
  account.name = typeof body?.name === 'string' ? body.name.slice(0, 60) : '';
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...accounts(), [rider]: account }));
  } catch {
    throw new Error('The key could not be stored: browser storage is not available.');
  }
  return account;
}

/** Intervals.icu recognises a file it already has, so sending twice is harmless. */
export async function uploadRide(account: Account, ride: Ride, name: string, description: string): Promise<{ duplicate: boolean; activityId: string }> {
  const query = new URLSearchParams({ name, description, external_id: ride.id });
  const form = new FormData();
  form.set('file', new Blob([encodeFit(ride)]), `${safeFilename(ride.id)}.fit`);
  const res = await call(account, `${athlete(account)}/activities?${query}`, { method: 'POST', body: form });
  const body = await res.json().catch(() => null);
  const id = String(body?.activities?.[0]?.id ?? body?.id ?? '');
  // 201 means something new was made; 200 means it was all there already.
  return { duplicate: res.status !== 201, activityId: /^i?\d+$/.test(id) ? id : '' };
}

function base64(text: string): string {
  return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(''));
}

/** Puts a workout on the rider's Intervals.icu calendar. Sent again for the same day, it replaces itself. */
export async function sendWorkout(account: Account, workout: Workout, date: string): Promise<void> {
  await call(account, `${athlete(account)}/events?upsertOnUid=true`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      category: 'WORKOUT',
      type: 'Ride',
      start_date_local: `${date}T00:00:00`,
      uid: `spandex-climb-${workout.id}-${date}`,
      name: workout.name,
      filename: `${safeFilename(workout.name)}.zwo`,
      file_contents_base64: base64(writeZwo(workout)),
    }),
  });
}

/** Planned workouts between two dates, both included. */
export async function plannedWorkouts(account: Account, oldest: string, newest: string): Promise<PlannedEvent[]> {
  const query = new URLSearchParams({ oldest, newest, category: 'WORKOUT' });
  const body = await (await call(account, `${athlete(account)}/events?${query}`)).json().catch(() => null);
  if (!Array.isArray(body)) throw new Error('Intervals.icu sent something unexpected.');
  return body
    .filter((e) => Number.isInteger(e?.id) && typeof e.start_date_local === 'string')
    .map((e) => ({
      id: e.id as number,
      date: String(e.start_date_local).slice(0, 10),
      name: typeof e.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 80) : 'Workout',
      duration: Number.isFinite(e.moving_time) ? e.moving_time : 0,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** One planned workout, ready to ride. The id is fixed, so fetching it again replaces the copy. */
export async function downloadWorkout(account: Account, event: PlannedEvent): Promise<{ workout: Workout; warnings: string[] }> {
  const text = await (await call(account, `${athlete(account)}/events/${event.id}/download.zwo`)).text();
  if (text.length > MAX_FILE) throw new Error('That workout file is too large.');
  const { workout, warnings } = parseZwo(text);
  const { total, segments } = buildTimeline(workout);
  if (!segments.length || !(total > 0) || total > MAX_SECONDS) throw new Error('That workout has no usable length.');
  return { workout: { ...workout, id: `intervals-${event.id}`, name: event.name }, warnings };
}
