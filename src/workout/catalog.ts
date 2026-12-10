/**
 * The built-in workouts by category. Most are designs that stretch to several
 * lengths: more time means more repeats up to a limit, then more easy riding.
 */
import { CATEGORIES, categoryOf, type CategoryId } from './classify';
import { cooldown, intervals, LIBRARY, ramp, steady, warmup, workout } from './library';
import { blockDuration } from './segments';
import { STARTERS } from './starters';
import type { Block, Workout } from './types';

export type Level = 'Beginner' | 'Intermediate' | 'Advanced';
export const LEVELS: Level[] = ['Beginner', 'Intermediate', 'Advanced'];

export interface Design {
  slug: string;
  name: string;
  category: CategoryId;
  level: Level;
  description: string;
  /** Minutes. */
  lengths: number[];
  /** Fills the minutes between warm-up and cool-down, or fewer. */
  main: (room: number) => Block[];
  /** Power of the easy riding that fills what is left, percent. */
  filler: number;
}

const FULL = [30, 45, 60, 90];
const minutesOf = (blocks: Block[]) => blocks.reduce((n, b) => n + blockDuration(b), 0) / 60;

/** As many sets as fit with a rest between them, at most `most`. */
function sets(room: number, rest: number, most: number, set: (i: number) => Block[]): Block[] {
  const count = Math.max(1, Math.min(most, Math.floor((room + rest) / (minutesOf(set(0)) + rest))));
  return Array.from({ length: count }, (_, i) => [...set(i), ...(i < count - 1 ? [steady(rest, 55)] : [])]).flat();
}

/** One block of plain repeats, each with its rest. */
function repeats(room: number, on: number, onPercent: number, off: number, offPercent: number, most: number, cadence?: number): Block[] {
  return [intervals(Math.max(1, Math.min(most, Math.floor(room / (on + off) + 1e-9))), on, onPercent, off, offPercent, cadence)];
}

/** A design at any length from 30 minutes. */
export function stretch(design: Design, minutes: number): Workout {
  const [up, down] = minutes <= 30 ? [6, 4] : minutes <= 45 ? [8, 5] : minutes <= 60 ? [10, 6] : [12, 8];
  const room = minutes - up - down;
  const main = design.main(room);
  const left = room - minutesOf(main);
  const before = left >= 20 ? Math.round(left * 0.4) : 0;
  const ease = (length: number): Block[] => (length > 0.01 ? [steady(length, design.filler)] : []);
  return workout(`library-${design.slug}-${minutes}`, `${design.name} ${minutes}`, design.description, [
    warmup(up),
    ...ease(before),
    ...main,
    ...ease(left - before),
    cooldown(down),
  ]);
}

/** Pieces of `each` minutes going round the given powers, the last one taking what is over. */
const rolling = (room: number, each: number, powers: number[]): Block[] => {
  const count = Math.max(1, Math.floor(room / each));
  return Array.from({ length: count }, (_, i) => steady(i < count - 1 ? each : room - each * (count - 1), powers[i % powers.length]));
};

export const DESIGNS: Design[] = [
  // Recovery
  { slug: 'lazy-river', name: 'Lazy River', category: 'recovery', level: 'Beginner', lengths: [30, 45, 60], filler: 52,
    description: 'Drift along with next to no pressure. Chat, look out of the window.', main: (room) => rolling(room, 5, [50, 54]) },
  { slug: 'screen-saver', name: 'Screen Saver', category: 'recovery', level: 'Intermediate', lengths: [30, 45, 60], filler: 52,
    description: 'Slow waves that never get hard.', main: (room) => sets(room, 0, 9, () => [ramp(3, 48, 56), ramp(3, 56, 48)]) },
  { slug: 'low-battery', name: 'Low Battery', category: 'recovery', level: 'Advanced', lengths: [30, 45, 60], filler: 54,
    description: 'Easy riding with three short lifts to keep the legs awake.', main: () => sets(99, 3, 3, () => [steady(2, 54), steady(1, 62)]) },

  // Endurance
  { slug: 'paper-boat', name: 'Paper Boat', category: 'endurance', level: 'Beginner', lengths: FULL, filler: 62,
    description: 'Calm riding you could keep up for hours.', main: (room) => rolling(room, 7, [60, 64]) },
  { slug: 'night-bus', name: 'Night Bus', category: 'endurance', level: 'Intermediate', lengths: FULL, filler: 66,
    description: 'Steady miles, with a small rise at every stop.', main: (room) => rolling(room, 8, [66, 71]) },
  { slug: 'satellite', name: 'Satellite', category: 'endurance', level: 'Advanced', lengths: FULL, filler: 70,
    description: 'Long orbits near the top of easy. Harder than it looks by the end.', main: (room) => rolling(room, 10, [69, 74, 71]) },

  // Tempo
  { slug: 'corner-store', name: 'Corner Store', category: 'tempo', level: 'Beginner', lengths: FULL, filler: 62,
    description: 'Short trips at a firm but comfortable pace.', main: (room) => sets(room, 3, 4, (i) => [steady(5, 77 + (i % 2))]) },
  { slug: 'roller-rink', name: 'Roller Rink', category: 'tempo', level: 'Intermediate', lengths: FULL, filler: 64,
    description: 'Laps that roll along, a little quicker each time.', main: (room) => sets(room, 3, 5, (i) => [steady(8, 80 + i)]) },
  { slug: 'freight-elevator', name: 'Freight Elevator', category: 'tempo', level: 'Advanced', lengths: FULL, filler: 66,
    description: 'Long, slow lifts towards sweet spot.', main: (room) => sets(room, 4, 4, () => [ramp(12, 80, 87)]) },

  // Sweet spot
  { slug: 'honey-drip', name: 'Honey Drip', category: 'sweetspot', level: 'Beginner', lengths: FULL, filler: 62,
    description: 'Five-minute tastes of strong, steady riding.', main: (room) => sets(room, 3, 4, () => [steady(5, 88)]) },
  { slug: 'caramel-circuit', name: 'Caramel Circuit', category: 'sweetspot', level: 'Intermediate', lengths: FULL, filler: 64,
    description: 'Eight minutes on, four off. Strong but never desperate.', main: (room) => sets(room, 4, 4, (i) => [steady(8, 89 + (i % 3))]) },
  { slug: 'golden-token', name: 'Golden Token', category: 'sweetspot', level: 'Advanced', lengths: FULL, filler: 66,
    description: 'Long blocks with a push at the end of each one.', main: (room) => sets(room, 4, 4, () => [steady(9, 90), steady(3, 94)]) },

  // Threshold
  { slug: 'tightrope', name: 'Tightrope', category: 'threshold', level: 'Beginner', lengths: FULL, filler: 60,
    description: 'Four minutes balanced right at the edge, then rest.', main: (room) => sets(room, 3, 4, () => [steady(4, 96)]) },
  { slug: 'pressure-cooker', name: 'Pressure Cooker', category: 'threshold', level: 'Intermediate', lengths: FULL, filler: 62,
    description: 'Eight minutes at a time, the heat rising slowly.', main: (room) => sets(room, 4, 4, () => [steady(4, 97), steady(4, 100)]) },
  { slug: 'last-encore', name: 'Last Encore', category: 'threshold', level: 'Advanced', lengths: FULL, filler: 64,
    description: 'Ten minutes at your limit, with one more song at the end.', main: (room) => sets(room, 5, 4, () => [steady(8, 99), steady(2, 104)]) },

  // VO2max
  { slug: 'trampoline', name: 'Trampoline', category: 'vo2max', level: 'Beginner', lengths: FULL, filler: 60,
    description: 'One-minute bounces with twice as long to land.', main: (room) => repeats(room, 1, 108, 2, 50, 10) },
  { slug: 'rocket-stairs', name: 'Rocket Stairs', category: 'vo2max', level: 'Intermediate', lengths: FULL, filler: 62,
    description: 'Three-minute flights. Breathe deep and hold the rail.', main: (room) => repeats(room, 3, 112, 3, 50, 6) },
  { slug: 'comet-tail', name: 'Comet Tail', category: 'vo2max', level: 'Advanced', lengths: FULL, filler: 64,
    description: 'Thirty seconds hard, fifteen easy, ten times over.', main: (room) => sets(room, 4, 4, () => [intervals(10, 0.5, 118, 0.25, 55)]) },

  // Anaerobic / Sprint
  { slug: 'hop-scotch', name: 'Hop Scotch', category: 'anaerobic', level: 'Beginner', lengths: FULL, filler: 60,
    description: 'Quick little jumps, with all the rest you need.', main: (room) => repeats(room, 1 / 6, 130, 17 / 6, 55, 8) },
  { slug: 'firecracker', name: 'Firecracker', category: 'anaerobic', level: 'Intermediate', lengths: FULL, filler: 62,
    description: 'Twenty-second bangs. Recover fully in between.', main: (room) => repeats(room, 1 / 3, 150, 8 / 3, 52, 10) },
  { slug: 'short-circuit', name: 'Short Circuit', category: 'anaerobic', level: 'Advanced', lengths: FULL, filler: 64,
    description: 'Forty seconds that burn. The long rests are not a mistake.', main: (room) => repeats(room, 2 / 3, 140, 10 / 3, 50, 10) },

  // Mixed / Over-unders
  { slug: 'see-saw', name: 'See Saw', category: 'mixed', level: 'Beginner', lengths: FULL, filler: 60,
    description: 'Just under, just over, and back down again.', main: (room) => sets(room, 4, 4, () => [intervals(2, 2, 90, 1, 102)]) },
  { slug: 'wobble-board', name: 'Wobble Board', category: 'mixed', level: 'Intermediate', lengths: FULL, filler: 62,
    description: 'Rock back and forth across your limit.', main: (room) => sets(room, 4, 4, () => [intervals(3, 2, 93, 1, 106)]) },
  { slug: 'tug-of-tides', name: 'Tug of Tides', category: 'mixed', level: 'Advanced', lengths: FULL, filler: 64,
    description: 'The tide pulls you over the line, and gives little rest after.', main: (room) => sets(room, 4, 4, () => [intervals(4, 1.5, 95, 1, 110)]) },

  // Tests. The ramp and 20 minute tests have a screen of their own.
  { slug: 'check-in', name: 'Check In', category: 'tests', level: 'Beginner', lengths: [40], filler: 60,
    description: 'Six even steps up to your FTP. Ride it again in a month and compare your heart rate.', main: () => [50, 60, 70, 80, 90, 100].map((p) => steady(4, p)) },

  // Skills
  { slug: 'feather-feet', name: 'Feather Feet', category: 'skills', level: 'Beginner', lengths: FULL, filler: 58,
    description: 'Light gear, quick legs, quiet shoulders.', main: (room) => repeats(room, 1, 60, 2, 54, 12, 100) },
  { slug: 'metronome', name: 'Metronome', category: 'skills', level: 'Intermediate', lengths: FULL, filler: 62,
    description: 'Hold the power while the beat goes slow, medium, fast.', main: (room) => sets(room, 1, 6, () => [steady(2, 66, 65), steady(2, 66, 85), steady(2, 66, 105)]) },
  { slug: 'big-wheel', name: 'Big Wheel', category: 'skills', level: 'Advanced', lengths: FULL, filler: 66,
    description: 'Heavy gear, then spin it out. Ease off if your knees complain.', main: (room) => sets(room, 1, 8, () => [steady(3, 74, 58), steady(1, 62, 110)]) },
];

/** Every length of a design, shortest first. */
const VARIANTS = new Map(DESIGNS.map((d) => [d, d.lengths.map((m) => stretch(d, m))]));
export const variants = (design: Design): Workout[] => VARIANTS.get(design)!;

/** The design a workout is one length of, if any. */
const BY_ID = new Map(DESIGNS.flatMap((d) => variants(d).map((w) => [w.id, d] as const)));
export const designOf = (id: string): Design | undefined => BY_ID.get(id);

/** Built-in workouts of one length only. */
export const SINGLES: Workout[] = [...STARTERS, ...LIBRARY.flatMap((g) => g.workouts)];

export const BUILT_IN: Workout[] = [...SINGLES, ...DESIGNS.flatMap(variants)];

/** The built-in workouts of each category, for the lists that offer all of them. */
export const GROUPS: { name: string; workouts: Workout[] }[] = CATEGORIES.map((c) => ({
  name: c.name,
  workouts: BUILT_IN.filter((w) => categoryOf(w) === c.id),
}));
