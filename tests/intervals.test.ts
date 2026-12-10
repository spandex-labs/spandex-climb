// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collectBackup, parseBackup } from '../src/storage/backup';
import {
  API,
  connectIntervals,
  disconnectIntervals,
  downloadWorkout,
  intervalsAccount,
  plannedWorkouts,
  sendWorkout,
  uploadRide,
} from '../src/storage/intervals';
import type { Ride, Workout } from '../src/workout/types';
import { writeZwo } from '../src/workout/zwo';

vi.mock('../src/storage/db', () => ({ listRides: async () => [], listWorkouts: async () => [], saveRide: async () => {}, saveWorkout: async () => {} }));

const KEY = 'test-key-123';
const account = { athleteId: 'i42', apiKey: KEY, name: 'Sam' };
const workout: Workout = { id: 'w1', name: 'Zürich <spin>', description: '', blocks: [{ type: 'steady', duration: 600, power: 0.7 }] };
const ride: Ride = {
  id: 'ride-1000',
  startTime: 1_000_000,
  name: 'Spin',
  ftp: 200,
  workoutId: 'w1',
  samples: [{ t: 1, time: 1_001_000, power: 200, cadence: 90, heartRate: null, speed: 8, distance: 8, target: null, segment: 0 }],
  summary: { duration: 1, distance: 8, avgPower: 200, normalizedPower: 200, maxPower: 200, tss: 0, intensity: 1, avgCadence: 90, avgHeartRate: 0, maxHeartRate: 0, kilojoules: 0.2, zoneSeconds: [0, 0, 0, 0, 0, 0, 0] },
} as Ride;

let calls: { url: URL; init: RequestInit; headers: Record<string, string> }[] = [];
function answer(...replies: (Response | Error)[]) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: new URL(url), init, headers: init.headers as Record<string, string> });
    const next = replies.shift()!;
    if (next instanceof Error) throw next;
    return next;
  }));
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  calls = [];
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('Intervals.icu connection', () => {
  it('is off until connected, and keeps details only if they work', async () => {
    expect(intervalsAccount('rider-1')).toBeNull();
    answer(json({}, 401));
    await expect(connectIntervals('rider-1', 'i42', KEY)).rejects.toThrow('did not accept');
    expect(intervalsAccount('rider-1')).toBeNull();
    answer(json({ name: 'Sam' }));
    await connectIntervals('rider-1', ' i42 ', KEY);
    expect(intervalsAccount('rider-1')).toEqual(account);
    expect(intervalsAccount('rider-2')).toBeNull();
    expect(calls.at(-1)!.url.href).toBe(`${API}/athlete/i42`);
    expect(atob(calls.at(-1)!.headers.authorization.replace('Basic ', ''))).toBe(`API_KEY:${KEY}`);
  });

  it('refuses an athlete ID that is not one, without asking anyone', async () => {
    answer();
    await expect(connectIntervals('rider-1', '../x', KEY)).rejects.toThrow('looks like');
    expect(calls).toHaveLength(0);
  });

  it('deletes the key on disconnect, and never puts it in a backup or an error', async () => {
    answer(json({ name: 'Sam' }));
    await connectIntervals('rider-1', 'i42', KEY);
    expect(JSON.stringify(await collectBackup())).not.toContain(KEY);
    answer(new Error(`boom ${KEY}`), json({ error: KEY }, 500));
    for (let i = 0; i < 2; i++) {
      const error = await plannedWorkouts(account, '2026-12-10', '2026-12-23').catch((e: Error) => e.message);
      expect(error).not.toContain(KEY);
    }
    disconnectIntervals('rider-1');
    expect(intervalsAccount('rider-1')).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain(KEY);
  });
});

describe('sending a ride', () => {
  it('posts the .fit file and tells a new activity from a duplicate', async () => {
    answer(json({ activities: [{ id: 'i900' }] }, 201), json({ activities: [{ id: 'i900' }] }, 200));
    expect(await uploadRide(account, ride, 'Evening spin', 'Notes')).toEqual({ duplicate: false, activityId: 'i900' });
    expect(await uploadRide(account, ride, 'Evening spin', '')).toEqual({ duplicate: true, activityId: 'i900' });
    const { url, init } = calls[0];
    expect(url.pathname).toBe('/api/v1/athlete/i42/activities');
    expect(url.searchParams.get('name')).toBe('Evening spin');
    expect(url.searchParams.get('description')).toBe('Notes');
    const file = (init.body as FormData).get('file') as File;
    expect(file.name).toBe('ride-1000.fit');
    expect(file.size).toBeGreaterThan(14);
  });

  it('explains a failure', async () => {
    answer(new Error('offline'), json({}, 429));
    await expect(uploadRide(account, ride, 'x', '')).rejects.toThrow('Could not reach');
    await expect(uploadRide(account, ride, 'x', '')).rejects.toThrow('slow down');
  });

  it('drops an odd activity id from an imported backup', () => {
    const file = JSON.stringify({ format: 'spandex-climb-backup', version: 1, rides: [{ ...ride, intervalsId: '1/../x' }] });
    expect(parseBackup(file).rides[0].intervalsId).toBeUndefined();
  });
});

describe('planned workouts', () => {
  it('puts a workout on the calendar as a .zwo for the chosen day', async () => {
    answer(json({ id: 1 }));
    await sendWorkout(account, workout, '2026-12-12');
    const { url, init } = calls[0];
    expect(url.pathname).toBe('/api/v1/athlete/i42/events');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ category: 'WORKOUT', start_date_local: '2026-12-12T00:00:00', name: workout.name, uid: 'spandex-climb-w1-2026-12-12' });
    expect(body.filename).toMatch(/\.zwo$/);
    const sent = new TextDecoder().decode(Uint8Array.from(atob(body.file_contents_base64), (c) => c.charCodeAt(0)));
    expect(sent).toBe(writeZwo(workout));
  });

  it('lists the dates asked for, soonest first', async () => {
    answer(json([
      { id: 2, start_date_local: '2026-12-14T00:00:00', name: 'Later', moving_time: 3600 },
      { id: 1, start_date_local: '2026-12-11T00:00:00', name: '' },
      { start_date_local: '2026-12-11T00:00:00' },
    ]));
    expect(await plannedWorkouts(account, '2026-12-10', '2026-12-23')).toEqual([
      { id: 1, date: '2026-12-11', name: 'Workout', duration: 0 },
      { id: 2, date: '2026-12-14', name: 'Later', duration: 3600 },
    ]);
    expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({ oldest: '2026-12-10', newest: '2026-12-23', category: 'WORKOUT' });
  });

  it('downloads one as a workout the player can ride', async () => {
    answer(new Response(writeZwo(workout)));
    const result = await downloadWorkout(account, { id: 7, date: '2026-12-12', name: 'From the plan', duration: 600 });
    expect(calls[0].url.pathname).toBe('/api/v1/athlete/i42/events/7/download.zwo');
    expect(result.workout).toMatchObject({ id: 'intervals-7', name: 'From the plan', blocks: workout.blocks });
  });

  it('refuses a download too long to be a workout', async () => {
    const endless = writeZwo({ ...workout, blocks: [{ type: 'intervals', repeat: 200, onDuration: 86400, offDuration: 86400, onPower: 1, offPower: 0.5 }] });
    answer(new Response(endless));
    await expect(downloadWorkout(account, { id: 7, date: '2026-12-12', name: 'x', duration: 0 })).rejects.toThrow('no usable length');
  });
});
