/** The two built-in FTP tests: ramp and 20 minute. */
import { bestAverage, mean } from './metrics';
import type { Block, Sample, Workout } from './types';

export type TestKind = 'ramp' | 'ftp20';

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
