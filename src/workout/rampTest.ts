/** The built-in FTP tests. */
import { bestAverage, mean } from './metrics';
import type { Block, Sample, Workout } from './types';

export type TestKind = 'ramp' | 'ftp20' | 'ftp8' | 'ftp60' | 'cp';

export const RAMP_STEP_WATTS = 20;
export const RAMP_STEP_SECONDS = 60;
export const FAIL_FRACTION = 0.85;
export const FAIL_SECONDS = 10;

export function rampStartWatts(choice: '100w' | 'ftp50', ftp: number): number {
  return choice === '100w' ? 100 : Math.round(ftp * 0.5);
}

/** Targets are stored as fractions of the FTP the test was built with. */
export function rampWorkout(startWatts: number, ftp: number): Workout {
  const blocks: Block[] = [];
  for (let i = 0; i < 40; i++) {
    const watts = startWatts + i * RAMP_STEP_WATTS;
    blocks.push({ type: 'steady', duration: RAMP_STEP_SECONDS, power: watts / ftp });
  }
  blocks[0].textEvents = [{ offset: 0, message: 'Spin up and hold on as long as you can', duration: 15 }];
  return {
    id: 'test-ramp',
    name: 'FTP ramp test',
    description: `Starts at ${startWatts} W and adds ${RAMP_STEP_WATTS} W every minute.`,
    blocks,
  };
}

/** Index of the self-paced 20 minute segment in `ftp20Workout`. */
export const FTP20_SEGMENT = 2;
export const FTP20_SECONDS = 1200;

export function ftp20Workout(): Workout {
  return {
    id: 'test-ftp20',
    name: 'FTP 20 minute test',
    description: 'Warm up, then ride 20 minutes as hard as you can hold. ERG is off for the test.',
    blocks: [
      { type: 'warmup', duration: 600, from: 0.4, to: 0.75 },
      { type: 'steady', duration: 300, power: 0.55 },
      {
        type: 'freeride',
        duration: FTP20_SECONDS,
        textEvents: [
          { offset: 0, message: 'Go! Pace it: all you can hold for 20 minutes', duration: 15 },
          { offset: 600, message: 'Halfway. Stay on it' },
          { offset: 1140, message: 'Last minute. Empty the tank' },
        ],
      },
      { type: 'cooldown', duration: 600, from: 0.55, to: 0.35 },
    ],
  };
}

/**
 * Detects that the rider can no longer hold the target. It arms only once the
 * target has been reached, so spinning up at the start cannot end the test.
 */
export class FailureDetector {
  private armed = false;
  private below = 0;

  update(power: number, target: number, dt: number): boolean {
    if (power >= target * FAIL_FRACTION) {
      this.armed = true;
      this.below = 0;
    } else if (this.armed) {
      this.below += dt;
    }
    return this.below >= FAIL_SECONDS - 1e-6;
  }

  /** Seconds left before the test ends, or null while on target. */
  get countdown(): number | null {
    return this.below > 0 ? Math.max(0, FAIL_SECONDS - this.below) : null;
  }
}

export interface FtpResult {
  ftp: number;
  /** The average the FTP was derived from, watts. */
  basis: number;
}

/** FTP = 75 % of the best 1 minute average power. */
export function rampFtp(power: number[]): FtpResult | null {
  const best = bestAverage(power, 60);
  return best === null ? null : { ftp: Math.round(best * 0.75), basis: best };
}

/** FTP = 95 % of the 20 minute average. Null unless all 20 minutes were ridden. */
export function twentyMinuteFtp(samples: Pick<Sample, 'power' | 'segment'>[]): FtpResult | null {
  const effort = samples.filter((s) => s.segment === FTP20_SEGMENT).map((s) => s.power);
  // One second of slack for sample boundaries.
  if (effort.length < FTP20_SECONDS - 1) return null;
  const avg = mean(effort);
  return { ftp: Math.round(avg * 0.95), basis: avg };
}

const warmUp: Block[] = [
  { type: 'warmup', duration: 600, from: 0.4, to: 0.75 },
  { type: 'steady', duration: 60, power: 1 },
  { type: 'steady', duration: 240, power: 0.5 },
];
const coolDown: Block = { type: 'cooldown', duration: 600, from: 0.5, to: 0.35 };

/** A self-paced effort, with a word at the start, halfway and near the end. */
const effort = (minutes: number): Block => ({
  type: 'freeride',
  duration: minutes * 60,
  textEvents: [
    { offset: 0, message: `Go! All you can hold for ${minutes} minutes`, duration: 15 },
    { offset: minutes * 30, message: 'Halfway. Stay on it' },
    { offset: minutes * 60 - 45, message: 'Nearly there. Empty the tank' },
  ],
});

/** Average power of one whole segment; null unless all of it was ridden. */
function segmentPower(samples: Pick<Sample, 'power' | 'segment'>[], segment: number, seconds: number): number | null {
  const power = samples.filter((s) => s.segment === segment).map((s) => s.power);
  // One second of slack for sample boundaries.
  return power.length < seconds - 1 ? null : mean(power);
}

/** 90 % of the better of two 8 minute efforts. One is enough if the second was cut short. */
export function eightMinuteFtp(samples: Pick<Sample, 'power' | 'segment'>[]): FtpResult | null {
  const both = [segmentPower(samples, 3, 480), segmentPower(samples, 5, 480)].filter((p) => p !== null);
  if (!both.length) return null;
  const best = Math.max(...both);
  return { ftp: Math.round(best * 0.9), basis: best };
}

/** The average of a whole hour, as it is. */
export function hourFtp(samples: Pick<Sample, 'power' | 'segment'>[]): FtpResult | null {
  const avg = segmentPower(samples, 3, 3600);
  return avg === null ? null : { ftp: Math.round(avg), basis: avg };
}

/**
 * Critical power from 3 and 12 minutes: the power at which the work done in both, less the same
 * store above it, agrees. Null if the short effort was not clearly the harder one.
 */
export function criticalFtp(samples: Pick<Sample, 'power' | 'segment'>[]): FtpResult | null {
  const short = segmentPower(samples, 3, 180);
  const long = segmentPower(samples, 5, 720);
  if (short === null || long === null || short <= long * 1.03) return null;
  const cp = (long * 720 - short * 180) / (720 - 180);
  return cp > 0 ? { ftp: Math.round(cp), basis: cp } : null;
}

export interface Test {
  name: string;
  minutes: number;
  /** Who it suits, and what it is like. */
  text: string;
  /** What the result rests on, for the results screen. */
  label: string;
  workout: () => Workout;
  /** Segments that cannot be skipped. */
  efforts: number[];
  result: (samples: Sample[]) => FtpResult | null;
}

/** Every test but the ramp, which is ridden and ended in its own way. */
export const TESTS: Record<Exclude<TestKind, 'ramp'>, Test> = {
  ftp20: {
    name: '20 minute test',
    minutes: 45,
    text: 'The classic. Pace 20 minutes as hard as you can hold. Best if you have ridden long efforts before. FTP = 95 % of the average.',
    label: '95 % of the 20 minute average',
    workout: ftp20Workout,
    efforts: [FTP20_SEGMENT],
    result: twentyMinuteFtp,
  },
  ftp8: {
    name: '2 x 8 minute test',
    minutes: 51,
    text: 'Two shorter efforts with 10 minutes between, so one badly paced start is not the end of it. FTP = 90 % of the better average.',
    label: '90 % of the better 8 minutes',
    workout: () => ({
      id: 'test-ftp8', name: 'FTP 2 x 8 minute test', description: 'Two efforts of 8 minutes as hard as you can hold. ERG is off for both.',
      blocks: [...structuredClone(warmUp), effort(8), { type: 'steady', duration: 600, power: 0.5 }, effort(8), { ...coolDown }],
    }),
    efforts: [3, 5],
    result: eightMinuteFtp,
  },
  cp: {
    name: '3 + 12 minute test',
    minutes: 70,
    text: 'A 3 minute and a 12 minute effort with a long rest between. The two together separate what you can hold from your short-term reserve. The result tends to lie a little above the 20 minute test. Best for experienced riders.',
    label: 'Critical power from 3 and 12 minutes',
    workout: () => ({
      id: 'test-cp', name: 'FTP 3 + 12 minute test', description: 'Efforts of 3 and 12 minutes, each as hard as you can hold. ERG is off for both.',
      blocks: [...structuredClone(warmUp), effort(3), { type: 'steady', duration: 1800, power: 0.45 }, effort(12), { ...coolDown }],
    }),
    efforts: [3, 5],
    result: criticalFtp,
  },
  ftp60: {
    name: '60 minute test',
    minutes: 85,
    text: 'The real thing: one full hour as hard as you can hold. No formula, but a very hard hour alone. FTP = the average.',
    label: 'The 60 minute average',
    workout: () => ({
      id: 'test-ftp60', name: 'FTP 60 minute test', description: 'One hour as hard as you can hold. ERG is off for it.',
      blocks: [...structuredClone(warmUp), effort(60), { ...coolDown }],
    }),
    efforts: [3],
    result: hourFtp,
  },
};

export const isTestKind = (mode: string): mode is TestKind => mode === 'ramp' || mode in TESTS;
