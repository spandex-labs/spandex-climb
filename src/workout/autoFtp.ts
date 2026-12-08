/**
 * Optional FTP adjustment from heart rate.
 *
 * Fitness shows as more power for the same heartbeat. This compares power per
 * heartbeat above resting on steady aerobic stretches, recent rides against the
 * rides from shortly after the FTP was last set. Heat, sleep and caffeine move
 * heart rate too, so steps are small and capped.
 */
import type { Ride, Sample } from './types';

const DAY = 86_400_000;
/** Length of the "then" and "now" periods. */
export const PERIOD_DAYS = 21;
/** The FTP must be at least this old before it is adjusted. */
export const MIN_AGE_DAYS = 42;
const MIN_RIDES = 3;
const MIN_CHANGE = 0.03;
const MAX_STEP = 0.05;
const WINDOW = 300;
/** Heart rate needs this long to settle at the start of a ride. */
const WARMUP = 600;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const average = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Watts per beat above resting, over the steady aerobic windows of one ride. Null if it has none. */
export function efficiency(samples: Sample[], ftp: number, restingHr: number): number | null {
  const values: number[] = [];
  for (let start = WARMUP; start + WINDOW <= samples.length; start += WINDOW) {
    const part = samples.slice(start, start + WINDOW);
    const hr = part.map((s) => s.heartRate).filter((h): h is number => h !== null && h > restingHr + 20);
    if (hr.length < WINDOW * 0.9) continue;
    const half = Array.from({ length: WINDOW / 30 }, (_, i) => average(part.slice(i * 30, i * 30 + 30).map((s) => s.power)));
    const power = average(half);
    if (power < ftp * 0.5 || power > ftp * 0.9) continue;
    // Intervals leave the heart lagging behind the legs, so they say nothing here.
    const spread = Math.sqrt(average(half.map((p) => (p - power) ** 2)));
    if (spread > power * 0.1) continue;
    values.push(power / (average(hr) - restingHr));
  }
  return values.length ? median(values) : null;
}

export interface FtpSuggestion {
  ftp: number;
  /** Change in power per heartbeat, e.g. 0.04 for 4 % better. */
  change: number;
}

export function suggestFtp(
  rides: Ride[],
  ftp: number,
  /** When the FTP was last set, or 0 if unknown. */
  ftpDate: number,
  restingHr: number,
  now: number,
): FtpSuggestion | null {
  const usable = rides
    .filter((r) => r.startTime >= ftpDate)
    .map((r) => ({ time: r.startTime, value: efficiency(r.samples, ftp, restingHr) }))
    .filter((r): r is { time: number; value: number } => r.value !== null);
  if (!usable.length) return null;
  const since = ftpDate || Math.min(...usable.map((r) => r.time));
  if (now - since < MIN_AGE_DAYS * DAY) return null;
  const before = usable.filter((r) => r.time <= since + PERIOD_DAYS * DAY);
  const recent = usable.filter((r) => r.time >= now - PERIOD_DAYS * DAY);
  if (before.length < MIN_RIDES || recent.length < MIN_RIDES) return null;
  const change = median(recent.map((r) => r.value)) / median(before.map((r) => r.value)) - 1;
  if (Math.abs(change) < MIN_CHANGE) return null;
  const next = Math.round(ftp * (1 + Math.max(-MAX_STEP, Math.min(MAX_STEP, change))));
  return next === ftp ? null : { ftp: next, change };
}
