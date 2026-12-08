/** Ghosts: an earlier ride replayed alongside the current one, matched second by second. */
import { newWorkoutId } from '../storage/legacyIds';
import type { Ride } from './types';

export interface Ghost {
  /** Who rode it. */
  rider: string;
  workoutId: string;
  workoutName: string;
  /** Start of the original ride, epoch milliseconds. */
  date: number;
  /** One entry per second of riding: watts, metres from the start, m/s. */
  power: number[];
  distance: number[];
  speed: number[];
}

export type GhostChoice = 'off' | 'best' | 'last' | 'file';

const FORMAT = 'spandex-climb-ghost';
/** Twelve hours: anything longer is not a ride. */
const MAX_SECONDS = 43_200;

export function ghostFromRide(ride: Ride, rider: string): Ghost {
  const round = (v: number) => Math.round(v * 10) / 10;
  return {
    rider,
    workoutId: ride.workoutId ?? '',
    workoutName: ride.name,
    date: ride.startTime,
    power: ride.samples.map((s) => Math.round(s.power)),
    distance: ride.samples.map((s) => round(s.distance)),
    speed: ride.samples.map((s) => round(s.speed)),
  };
}

export function ghostFile(ghost: Ghost): string {
  return JSON.stringify({ format: FORMAT, version: 1, ...ghost });
}

/** Reads a ghost file, which may come from anywhere. Throws a readable error. */
export function parseGhost(text: string): Ghost {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('This is not a ghost file');
  }
  if (data?.format !== FORMAT || data.version !== 1) throw new Error('This is not a Spandex Climb ghost file');
  const series = (key: string): number[] => {
    const list = data[key];
    if (!Array.isArray(list) || !list.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)) {
      throw new Error('The ghost file is damaged');
    }
    return list as number[];
  };
  const [power, distance, speed] = [series('power'), series('distance'), series('speed')];
  if (!distance.length || distance.length > MAX_SECONDS || power.length !== distance.length || speed.length !== distance.length) {
    throw new Error('The ghost file is damaged');
  }
  const word = (key: string, fallback: string) => (typeof data[key] === 'string' ? (data[key] as string).slice(0, 80) : fallback);
  return {
    rider: word('rider', 'Friend'),
    workoutId: newWorkoutId(word('workoutId', '')),
    workoutName: word('workoutName', 'Ride'),
    date: typeof data.date === 'number' ? data.date : 0,
    power,
    distance,
    speed,
  };
}

/** Where the ghost is `t` seconds into the ride. It stays at its finish once done. */
export function ghostAt(ghost: Ghost, t: number): { distance: number; power: number; speed: number; finished: boolean } {
  const n = ghost.distance.length;
  if (t >= n) return { distance: ghost.distance[n - 1], power: 0, speed: 0, finished: true };
  // Entry i holds the state after i + 1 seconds.
  const i = Math.floor(Math.max(0, t));
  const from = i > 0 ? ghost.distance[i - 1] : 0;
  const k = Math.max(0, t) - i;
  return { distance: from + (ghost.distance[i] - from) * k, power: ghost.power[i], speed: ghost.speed[i], finished: false };
}

/** The first moment the ghost reached a distance, or null if it never did. */
export function ghostTimeAt(ghost: Ghost, distance: number): number | null {
  if (distance <= 0) return 0;
  const d = ghost.distance;
  if (distance > d[d.length - 1]) return null;
  let lo = 0;
  let hi = d.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (d[mid] < distance) lo = mid + 1;
    else hi = mid;
  }
  const from = lo > 0 ? d[lo - 1] : 0;
  return lo + (d[lo] > from ? (distance - from) / (d[lo] - from) : 1);
}

/** Positive numbers mean the rider is ahead. Seconds are null beyond the ghost's finish. */
export function ghostGap(ghost: Ghost, t: number, distance: number): { metres: number; seconds: number | null } {
  const then = ghostTimeAt(ghost, distance);
  return { metres: distance - ghostAt(ghost, t).distance, seconds: then === null ? null : then - t };
}

/**
 * The ride to race. "Best" is the fastest average among rides at least four
 * fifths as long as the longest, so a sprint start abandoned early cannot win.
 */
export function pickRide(rides: Ride[], workoutId: string, choice: 'best' | 'last'): Ride | null {
  const mine = rides.filter((r) => r.workoutId === workoutId && r.samples.length > 10);
  if (!mine.length) return null;
  if (choice === 'last') return mine.reduce((a, b) => (b.startTime > a.startTime ? b : a));
  const longest = Math.max(...mine.map((r) => r.summary.duration));
  const pace = (r: Ride) => r.summary.distance / Math.max(1, r.summary.duration);
  return mine.filter((r) => r.summary.duration >= longest * 0.8).reduce((a, b) => (pace(b) > pace(a) ? b : a));
}
