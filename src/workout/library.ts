/** Ready-made workouts and training plans, written for this app. Power is % of FTP. */
import type { Block, Workout } from './types';

const secs = (minutes: number) => Math.round(minutes * 60);

export const warmup = (minutes: number): Block => ({ type: 'warmup', duration: secs(minutes), from: 0.4, to: 0.72 });
export const cooldown = (minutes: number): Block => ({ type: 'cooldown', duration: secs(minutes), from: 0.58, to: 0.35 });
export const steady = (minutes: number, percent: number, cadence?: number): Block => ({
  type: 'steady',
  duration: secs(minutes),
  power: percent / 100,
  ...(cadence ? { cadence } : {}),
});
export const ramp = (minutes: number, from: number, to: number): Block => ({
  type: 'ramp',
  duration: secs(minutes),
  from: from / 100,
  to: to / 100,
});
export const intervals = (
  repeat: number,
  on: number,
  onPercent: number,
  off: number,
  offPercent: number,
  cadence?: number,
): Block => ({
  type: 'intervals',
  repeat,
  onDuration: secs(on),
  offDuration: secs(off),
  onPower: onPercent / 100,
  offPower: offPercent / 100,
  ...(cadence ? { cadence } : {}),
});
/** Swinging under and over threshold, in sets. */
export const overUnders = (sets: number, rest = 4): Block[] =>
  Array.from({ length: sets }, (_, i) => [
    intervals(2, 2.5, 94, 1, 108),
    steady(2, 97),
    ...(i < sets - 1 ? [steady(rest, 55)] : []),
  ]).flat();

export const workout = (id: string, name: string, description: string, blocks: Block[]): Workout => ({
  id,
  name,
  description,
  blocks,
});

const lib = (slug: string, name: string, description: string, ...blocks: Block[]) =>
  workout(`library-${slug}`, name, description, blocks);

export const LIBRARY: { name: string; workouts: Workout[] }[] = [
  {
    name: 'Recovery',
    workouts: [
      lib('spin-30', 'Slushie Spin', 'Barely any pressure, with one soft swell in the middle.', warmup(6), steady(8, 52), ramp(5, 52, 61), ramp(5, 61, 50), cooldown(4)),
      lib('openers', 'Boot Sequence', 'Three rising blips to wake the legs before a big day.', warmup(11), steady(0.5, 105), steady(2.5, 55), steady(0.75, 110), steady(3.25, 55), steady(1, 102), steady(9, 62), cooldown(6)),
      lib('cadence', 'Hummingbird', 'Easy power while the legs spin faster and faster.', warmup(9), intervals(3, 1.5, 58, 2, 52, 98), intervals(3, 1, 60, 2, 52, 106), intervals(3, 0.5, 62, 2, 52, 114), cooldown(7)),
    ],
  },
  {
    name: 'Endurance',
    workouts: [
      lib('base-45', 'Boardwalk Cruise', 'A steady roll with a gentle rise half way.', warmup(7), steady(13, 66), ramp(6, 66, 76), steady(13, 69), cooldown(7)),
      lib('base-90', 'Double Mixtape', 'Side A, flip the tape, side B. Eat and drink.', warmup(11), intervals(3, 9, 67, 2, 77), steady(4, 55), intervals(4, 7, 70, 2, 61), cooldown(9)),
      lib('pyramid-60', 'Neon Staircase', 'Uneven steps up, a quick way down, then a second flight.', warmup(9), steady(11, 61), steady(9, 67), steady(7, 73), steady(5, 79), steady(3, 58), steady(7, 71), steady(4, 77), cooldown(6)),
      lib('tempo-60', 'Cassette Climb', 'Three tempo tracks, each shorter and a touch harder.', warmup(10), steady(15, 78), steady(4, 58), steady(12, 82), steady(4, 58), steady(8, 86), cooldown(8)),
    ],
  },
  {
    name: 'Sweet spot',
    workouts: [
      lib('ss-2x20', 'Slow Jam', 'Two long blocks that creep upwards under threshold.', warmup(11), ramp(17, 85, 93), steady(5, 55), ramp(17, 87, 94), cooldown(8)),
      lib('ss-4x10', 'Four Quarters', 'Game of four quarters, the third one the longest.', warmup(10), steady(9, 90), steady(3, 55), steady(11, 88), steady(3, 55), steady(13, 89), steady(3, 55), steady(7, 94), cooldown(6)),
      lib('ss-ramps', 'Low Gear Hero', 'Slow, heavy legs, as on a long climb.', warmup(12), intervals(4, 7, 89, 3, 55, 64), cooldown(8)),
    ],
  },
  {
    name: 'Threshold',
    workouts: [
      lib('thr-3x10', 'Redline Trio', 'Three efforts at your limit, longest first.', warmup(12), steady(11, 98), steady(5, 55), steady(9, 100), steady(5, 55), steady(7, 102), cooldown(8)),
      lib('thr-2x20', 'Arcade Marathon', 'Two long stages with a sting at the end of each.', warmup(12), steady(15, 94), steady(2, 103), steady(6, 55), steady(15, 95), steady(2, 105), cooldown(8)),
      lib('over-under', 'Joystick Wiggle', 'Up over the line, back under it, and again.', warmup(12), intervals(4, 1.5, 106, 2.5, 93), steady(5, 55), intervals(5, 1, 108, 2, 92), cooldown(8)),
    ],
  },
  {
    name: 'VO2 max',
    workouts: [
      lib('vo2-30-30', 'Button Masher', 'Forty seconds on, twenty off, in two rounds.', warmup(12), intervals(8, 2 / 3, 118, 1 / 3, 50), steady(6, 52), intervals(7, 2 / 3, 121, 1 / 3, 50), cooldown(8)),
      lib('vo2-4x4', 'Final Boss', 'Five efforts, each shorter and harder than the one before.', warmup(12), steady(4.5, 108), steady(4, 50), steady(4, 111), steady(3.5, 50), steady(3.5, 114), steady(3, 50), steady(3, 117), steady(3, 50), steady(2.5, 120), cooldown(8)),
      lib('vo2-pyramid', 'Zigzag Peak', 'Up to a long effort and down again, unevenly.', warmup(12), steady(1.5, 119), steady(1.5, 50), steady(2.5, 113), steady(2.5, 50), steady(3.5, 108), steady(3, 50), steady(2, 117), steady(2, 50), steady(1, 124), cooldown(8)),
    ],
  },
  {
    name: 'Anaerobic and sprint',
    workouts: [
      lib('sprints', 'Pixel Sprints', 'Seven sprints, each a little longer, with full recovery.', warmup(12), ...[10, 12, 14, 16, 18, 20, 22].flatMap((seconds) => [steady(seconds / 60, 195), steady(3 - seconds / 60, 55)]), cooldown(8)),
      lib('attacks', 'Chase Scene', 'A hard jump, then hold on. Five times.', warmup(12), ...Array.from({ length: 5 }, () => [steady(1 / 3, 165), steady(1, 115), steady(3.5, 52)]).flat(), cooldown(8)),
    ],
  },
];
