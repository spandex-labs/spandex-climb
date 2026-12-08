/**
 * Whether the rider is on target, one call per recorded second.
 *
 * ERG: the trainer sets the power, so only pedalling counts: cadence inside the
 * window. Hard mode: the rider sets the power, so the watts must be within 5 %
 * of the target.
 */
import type { Segment } from './segments';

export type Control = 'erg' | 'hard';

export const POWER_TOLERANCE = 0.05;
/** Share of an interval that has to be on target to count. */
const GOOD_SHARE = 0.7;

export interface RideScore {
  control: Control;
  onTargetSeconds: number;
  scoredSeconds: number;
  goodIntervals: number;
}

export interface Second {
  power: number;
  cadence: number;
  /** Watts; null on free-ride stretches, which are not scored. */
  target: number | null;
  segment: Segment;
  segmentIndex: number;
  /** The target has only just changed: misses are not held against the rider. */
  settling: boolean;
}

export interface ScorerOptions {
  control: Control;
  /** Used until there is enough cadence to know the rider's own. */
  window: [number, number];
}

interface Interval {
  index: number;
  duration: number;
  on: number;
}

/** Efforts worth counting: at least half a minute of tempo or harder. */
const isEffort = (s: Segment) => s.duration >= 30 && Math.max(s.from ?? 0, s.to ?? 0) >= 0.8;

export class Scorer {
  readonly control: Control;
  onTargetSeconds = 0;
  scoredSeconds = 0;
  goodIntervals = 0;
  /** Whether the last scored second was on target. */
  onTarget = false;

  private readonly fallback: [number, number];
  private readonly history: number[] = [];
  private readonly powers: number[] = [];
  private interval: Interval | null = null;

  constructor(options: ScorerOptions) {
    this.control = options.control;
    this.fallback = options.window;
  }

  /** Cadence window: the workout's own target, else the rider's rolling median, else the default. */
  cadenceWindow(segment?: Segment): [number, number] {
    if (segment?.cadence) return [segment.cadence - 5, segment.cadence + 5];
    if (this.history.length < 60) return this.fallback;
    const sorted = [...this.history].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    return [median - 8, median + 8];
  }

  /** Watt band for Hard mode. */
  static powerBand(target: number): [number, number] {
    return [Math.round(target * (1 - POWER_TOLERANCE)), Math.round(target * (1 + POWER_TOLERANCE))];
  }

  second(s: Second): void {
    if (this.interval && this.interval.index !== s.segmentIndex) this.close();
    if (!this.interval && isEffort(s.segment)) this.interval = { index: s.segmentIndex, duration: s.segment.duration, on: 0 };

    // The window is taken before this second's cadence can move it.
    const [low, high] = this.cadenceWindow(s.segment);
    this.powers.push(s.power);
    if (this.powers.length > 3) this.powers.shift();
    if (s.cadence >= 40) {
      this.history.push(s.cadence);
      if (this.history.length > 300) this.history.shift();
    }

    if (s.target === null) {
      this.onTarget = false;
      return;
    }
    let on: boolean;
    if (this.control === 'erg') on = s.cadence >= low && s.cadence <= high;
    else {
      const power = this.powers.reduce((a, b) => a + b, 0) / this.powers.length;
      on = Math.abs(power - s.target) <= s.target * POWER_TOLERANCE;
    }
    this.onTarget = on;
    if (!on && s.settling) return;
    this.scoredSeconds++;
    if (!on) return;
    this.onTargetSeconds++;
    if (this.interval) this.interval.on++;
  }

  /** Settles the interval in progress: at its end, on a skip, or when the ride stops. */
  close(): void {
    const i = this.interval;
    if (!i) return;
    this.interval = null;
    if (i.on >= i.duration * GOOD_SHARE - 1e-9) this.goodIntervals++;
  }

  result(): RideScore {
    return {
      control: this.control,
      onTargetSeconds: this.onTargetSeconds,
      scoredSeconds: this.scoredSeconds,
      goodIntervals: this.goodIntervals,
    };
  }
}
