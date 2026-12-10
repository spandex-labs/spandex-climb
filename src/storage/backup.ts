/**
 * Everything in one file, to move between the browser and the desktop app or to
 * another computer. Strava keys and tokens are not part of it: they never reach
 * the page. Importing adds and replaces, and never deletes.
 */
import { parseGhost, ghostFile } from '../workout/ghost';
import type { Ride, Workout } from '../workout/types';
import type { Plan } from '../workout/plans';
import { listRides, listWorkouts, saveRide, saveWorkout } from './db';
import { loadImportedGhost, saveImportedGhost } from './ghosts';
import { loadPlans, parsePlans, savePlans } from './plans';
import { currentWorkout } from './workouts';
import { loadSettings, parseSettings, saveSettings, type Settings } from './settings';

const FORMAT = 'spandex-climb-backup';
const GHOSTS = 'spandex-climb.ghost.';

export interface Backup {
  format: typeof FORMAT;
  version: 1;
  /** Epoch milliseconds. */
  created: number;
  settings: Settings;
  plans: Plan[];
  /** Imported ghost files by workout id. */
  ghosts: Record<string, string>;
  workouts: Workout[];
  rides: Ride[];
}

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const isWorkout = (w: unknown): w is Workout =>
  object(w) && typeof w.id === 'string' && typeof w.name === 'string' && Array.isArray(w.blocks);

const isRide = (r: unknown): r is Ride =>
  object(r) && typeof r.id === 'string' && typeof r.name === 'string' && Number.isFinite(r.startTime)
  && Array.isArray(r.samples) && object(r.summary) && Number.isFinite(r.summary.duration);

/** Drops values that end up in an address unless they look the way this app writes them. */
function tidy(ride: Ride): Ride {
  const out = { ...ride };
  if (out.stravaId !== undefined && !/^\d+$/.test(String(out.stravaId))) delete out.stravaId;
  if (out.intervalsId !== undefined && !/^i?\d+$/.test(String(out.intervalsId))) delete out.intervalsId;
  const png = (v: unknown) => typeof v === 'string' && v.startsWith('data:image/png;base64,');
  if (out.pictures && !(png(out.pictures.square) && png(out.pictures.wide))) delete out.pictures;
  return out;
}

/** Throws with a message for the rider when the file is not a backup. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a Spandex Climb backup.');
  }
  if (!object(data) || data.format !== FORMAT) throw new Error('That file is not a Spandex Climb backup.');
  if (data.version !== 1) throw new Error('This backup comes from a newer version of the app. Update first.');
  const ghosts: Record<string, string> = {};
  for (const [workout, file] of Object.entries(object(data.ghosts) ? data.ghosts : {})) {
    try {
      ghosts[workout] = ghostFile(parseGhost(String(file)));
    } catch {
      // A damaged ghost is not worth losing the rest over.
    }
  }
  return {
    format: FORMAT,
    version: 1,
    created: Number(data.created) || 0,
    settings: parseSettings(data.settings),
    plans: parsePlans(data.plans),
    ghosts,
    workouts: (Array.isArray(data.workouts) ? data.workouts : []).filter(isWorkout).map(currentWorkout),
    rides: (Array.isArray(data.rides) ? data.rides : []).filter(isRide).map(tidy),
  };
}

/** By id: what the file has replaces what is here, what only exists here stays. */
export function merge<T extends { id: string }>(here: T[], file: T[]): T[] {
  const incoming = new Map(file.map((item) => [item.id, item]));
  const kept = here.map((item) => incoming.get(item.id) ?? item);
  return [...kept, ...file.filter((item) => !here.some((h) => h.id === item.id))];
}

/** The file's settings, with riders and playlists only known here added back. */
export function mergeSettings(here: Settings, file: Settings): Settings {
  return { ...file, riders: merge(here.riders, file.riders), playlists: merge(here.playlists, file.playlists), dislikes: { ...here.dislikes, ...file.dislikes } };
}

export function describeBackup(b: Backup): string {
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const date = b.created ? ` from ${new Date(b.created).toLocaleDateString('en-GB')}` : '';
  return `Backup${date}: ${b.settings.riders.map((r) => r.name).join(', ')} · ${count(b.rides.length, 'ride')} · `
    + `${count(b.workouts.length, 'workout')} · ${count(b.plans.length, 'own plan')}.`;
}

export async function collectBackup(now = Date.now()): Promise<Backup> {
  const ghosts: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!;
    if (!key.startsWith(GHOSTS)) continue;
    const ghost = loadImportedGhost(key.slice(GHOSTS.length));
    if (ghost) ghosts[key.slice(GHOSTS.length)] = ghostFile(ghost);
  }
  return {
    format: FORMAT,
    version: 1,
    created: now,
    settings: loadSettings(),
    plans: loadPlans(),
    ghosts,
    workouts: await listWorkouts(),
    rides: await listRides(),
  };
}

/** Reload the page afterwards: the running app still holds the old settings. */
export async function restoreBackup(b: Backup): Promise<void> {
  // The large things first, so that a failure leaves the settings as they were.
  for (const workout of b.workouts) await saveWorkout(workout);
  for (const ride of b.rides) await saveRide(ride);
  for (const [workout, file] of Object.entries(b.ghosts)) saveImportedGhost(workout, parseGhost(file));
  if (!savePlans(merge(loadPlans(), b.plans))) throw new Error('The training plans could not be stored.');
  saveSettings(mergeSettings(loadSettings(), b.settings));
}
