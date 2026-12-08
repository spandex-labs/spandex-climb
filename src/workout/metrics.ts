import { buildTimeline, segmentFraction } from './segments';
import type { RideSummary, Sample, Workout } from './types';

export const ZONES = [
  { name: 'Z1 Recovery', upTo: 0.55, color: '#9aa7c8' },
  { name: 'Z2 Endurance', upTo: 0.75, color: '#3fa9ff' },
  { name: 'Z3 Tempo', upTo: 0.9, color: '#3ddc97' },
  { name: 'Z4 Threshold', upTo: 1.05, color: '#ffe14d' },
  { name: 'Z5 VO2 max', upTo: 1.2, color: '#ff9a3c' },
  { name: 'Z6 Anaerobic', upTo: 1.5, color: '#ff4d5e' },
  { name: 'Z7 Sprint', upTo: Infinity, color: '#d65cff' },
];

export function zoneIndex(fraction: number): number {
  const rounded = Math.round(fraction * 100) / 100;
  return ZONES.findIndex((z) => rounded <= z.upTo);
}

export const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/** Splits items into at most `columns` consecutive groups, none of them empty. */
export function downsample<T>(items: T[], columns: number): T[][] {
  const n = Math.min(columns, items.length);
  // Multiply before dividing: (c / n) * length can land just below an integer.
  const edge = (c: number) => Math.floor((c * items.length) / n);
  return Array.from({ length: n }, (_, c) => items.slice(edge(c), edge(c + 1)));
}

/** Highest average over any `window` consecutive 1 Hz values, or null if too short. */
export function bestAverage(values: number[], window: number): number | null {
  if (values.length < window) return null;
  let sum = 0;
  let best = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    if (i >= window - 1) best = Math.max(best, sum / window);
  }
  return best;
}

/** Weighted Power: 4th-power mean of the 30 s rolling average (1 Hz input). */
export function normalizedPower(power: number[]): number {
  if (power.length < 30) return mean(power);
  let sum = 0;
  let acc = 0;
  for (let i = 0; i < power.length; i++) {
    sum += power[i];
    if (i >= 30) sum -= power[i - 30];
    if (i >= 29) acc += (sum / 30) ** 4;
  }
  return (acc / (power.length - 29)) ** 0.25;
}

export function trainingStress(seconds: number, np: number, ftp: number): number {
  if (ftp <= 0) return 0;
  return (seconds * np * (np / ftp)) / (ftp * 3600) * 100;
}

export function summarize(samples: Sample[], ftp: number): RideSummary {
  const power = samples.map((s) => s.power);
  const cadence = samples.map((s) => s.cadence).filter((c) => c > 0);
  const hr = samples.map((s) => s.heartRate).filter((h): h is number => h !== null && h > 0);
  const np = normalizedPower(power);
  const zoneSeconds = ZONES.map(() => 0);
  for (const p of power) zoneSeconds[zoneIndex(p / ftp)]++;
  return {
    duration: samples.length,
    distance: samples.length ? samples[samples.length - 1].distance : 0,
    avgPower: mean(power),
    normalizedPower: np,
    maxPower: power.reduce((a, b) => Math.max(a, b), 0),
    intensity: ftp > 0 ? np / ftp : 0,
    tss: trainingStress(samples.length, np, ftp),
    avgCadence: mean(cadence),
    avgHeartRate: hr.length ? mean(hr) : null,
    maxHeartRate: hr.length ? hr.reduce((a, b) => Math.max(a, b), 0) : null,
    zoneSeconds,
    kilojoules: power.reduce((a, b) => a + b, 0) / 1000,
  };
}

/** Planned duration, intensity and Load Points. Free ride is assumed to be at 60 % FTP. */
export function estimateWorkout(w: Pick<Workout, 'blocks'>): { duration: number; intensity: number; tss: number } {
  const power: number[] = [];
  for (const s of buildTimeline(w).segments) {
    for (let t = 0; t < s.duration; t++) power.push(segmentFraction(s, t + 0.5) ?? 0.6);
  }
  const np = normalizedPower(power);
  return { duration: power.length, intensity: np, tss: trainingStress(power.length, np, 1) };
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
