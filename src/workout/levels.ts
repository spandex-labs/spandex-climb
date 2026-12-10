/**
 * Levels: every ride earns glitter, and glitter makes levels. Turning up counts for more than
 * going hard, and a long day counts only so much, so that there is never a reason to overdo it.
 */
import type { Ride } from './types';

type Ridden = Pick<Ride, 'id' | 'startTime' | 'summary'>;

/** Minutes of a ride that count, and the Load Points. */
const MOST_MINUTES = 180;
const MOST_LOAD = 150;
/** Shorter ones are not rides. */
const SHORTEST = 300;
/** For each of the first three riding days of a week. */
export const DAY_BONUS = 25;
export const BONUS_DAYS = 3;

const dayOf = (time: number) => new Date(time).setHours(0, 0, 0, 0);
const weekOf = (time: number) => {
  const d = new Date(dayOf(time));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};

export interface Glitter {
  time: number;
  effort: number;
  bonus: number;
  total: number;
}

/** What one ride earned, given the rides before it. */
export function glitterOf(ride: Ridden, rides: Ridden[]): Glitter {
  const { duration, tss } = ride.summary;
  if (duration < SHORTEST) return { time: 0, effort: 0, bonus: 0, total: 0 };
  const time = Math.round(Math.min(MOST_MINUTES, duration / 60));
  const effort = Math.round(Math.min(MOST_LOAD, Math.max(0, tss)) / 2);
  const before = rides.filter((r) => r.id !== ride.id && r.summary.duration >= SHORTEST && r.startTime < ride.startTime && weekOf(r.startTime) === weekOf(ride.startTime));
  const days = new Set(before.map((r) => dayOf(r.startTime)));
  const bonus = !days.has(dayOf(ride.startTime)) && days.size < BONUS_DAYS ? DAY_BONUS : 0;
  return { time, effort, bonus, total: time + effort + bonus };
}

/** Everything a history of rides has earned. */
export const glitterTotal = (rides: Ridden[]): number => rides.reduce((n, r) => n + glitterOf(r, rides).total, 0);

/** Glitter from one level to the next. */
const step = (level: number) => 80 + 20 * (level - 1);

export interface Level {
  level: number;
  name: string;
  /** Glitter collected in this level, and what the level takes. */
  into: number;
  needed: number;
}

/** From which level each title is worn. */
const TITLES: [number, string][] = [
  [1, 'Fresh Elastic'], [3, 'Warm Engine'], [5, 'Happy Legs'], [8, 'Steady Spinner'], [11, 'Neon Cruiser'], [15, 'Disco Diesel'],
  [19, 'Chrome Calves'], [24, 'Synth Machine'], [30, 'Thunder Thighs'], [37, 'Arcade Hero'], [45, 'Laser Legend'], [60, 'Spandex Royalty'],
];

export function levelAt(glitter: number): Level {
  let level = 1;
  let into = Math.max(0, Math.floor(glitter));
  while (into >= step(level)) into -= step(level++);
  return { level, name: TITLES.filter(([from]) => from <= level).pop()![1], into, needed: step(level) };
}

/** The rider's level in the middle of a ride. `before` is the glitter from earlier rides. */
export function levelDuring(before: number, earned: number): { now: Level; began: number; risen: boolean } {
  const start = levelAt(before);
  const now = levelAt(before + earned);
  const risen = now.level > start.level;
  return { now, began: risen ? 0 : start.into / start.needed, risen };
}

/** The next title, and the level it starts at. */
export function nextTitle(level: number): { level: number; name: string } | null {
  const next = TITLES.find(([from]) => from > level);
  return next ? { level: next[0], name: next[1] } : null;
}

/** In words, for the rider. */
export const HOW_LEVELS_WORK =
  'Every ride of five minutes or more earns glitter: 1 for each minute, 1 for every 2 Load Points, and 25 more on your first three riding days of a week. Kilometres do not count. Glitter makes levels, and every level wins something for the locker room.';
