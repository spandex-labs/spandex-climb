/**
 * Maximum heart rate, zones and the optional protection. None of this is medical
 * advice; the reasoning and its limits are in docs/training-science.md.
 */

/** Tanaka's estimate, for riders who have not measured their own. */
export const estimateMaxHr = (age: number): number => Math.round(208 - 0.7 * age);

/** The rider's maximum: their own figure, else an estimate from age, else unknown (0). */
export function maxHrOf(rider: { maxHr: number; age: number }): number {
  return rider.maxHr || (rider.age ? estimateMaxHr(rider.age) : 0);
}

/** Highest heart rate of zones 1 to 4; zone 5 is everything above. */
export function zonesOf(rider: { maxHr: number; age: number; hrZones: number[] | null }): number[] | null {
  if (rider.hrZones) return rider.hrZones;
  const max = maxHrOf(rider);
  return max ? [0.6, 0.7, 0.8, 0.9].map((f) => Math.round(max * f)) : null;
}

export const hrZone = (bpm: number, zones: number[]): number => 1 + zones.filter((top) => bpm > top).length;

export type GuardState = 'ok' | 'near' | 'over' | 'no signal';

/** Beats below the limit at which easing starts, so that the limit is rarely reached. */
export const LEAD = 5;
const FLOOR_NEAR = 0.7;
const FLOOR_OVER = 0.4;

/**
 * Takes power away as the heart nears the limit, and gives it back slowly once it
 * has settled. Steps are slow on purpose: heart rate lags the legs by half a minute.
 */
export class HrGuard {
  readonly limit: number;
  /** Share of every target that is left, 1 is all of it. */
  factor = 1;
  state: GuardState = 'ok';
  private bpm = 0;
  private wait = 0;

  constructor(limit: number) {
    this.limit = Math.round(limit);
  }

  update(dt: number, heartRate: number | null): void {
    if (heartRate === null) {
      this.state = 'no signal';
      return;
    }
    // A couple of seconds of smoothing, so one odd beat does nothing.
    this.bpm += this.bpm ? (heartRate - this.bpm) * Math.min(1, dt / 2) : heartRate;
    const before = this.state;
    const state: GuardState = this.bpm >= this.limit - 0.5 ? 'over' : this.bpm >= this.limit - LEAD ? 'near' : 'ok';
    this.state = state;
    this.wait -= dt;
    if (state === 'over') {
      if (before !== 'over') this.lower(0.15, FLOOR_OVER, 10);
      else if (this.wait <= 0) this.lower(0.1, FLOOR_OVER, 10);
    } else if (state === 'near') {
      if (before !== 'near' && before !== 'over') this.lower(0.05, FLOOR_NEAR, 15);
      else if (this.wait <= 0) this.lower(0.05, FLOOR_NEAR, 15);
    } else if (this.bpm >= this.limit - 2 * LEAD) {
      this.wait = 30;
    } else if (this.wait <= 0 && this.factor < 1) {
      this.factor = Math.min(1, Math.round((this.factor + 0.05) * 100) / 100);
      this.wait = 30;
    }
  }

  private lower(by: number, floor: number, wait: number): void {
    // Never gives power back while the heart is still high.
    this.factor = Math.min(this.factor, Math.max(floor, Math.round((this.factor - by) * 100) / 100));
    this.wait = wait;
  }
}
