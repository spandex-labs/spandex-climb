/**
 * What a ride, and a history of rides, can tell. The methods, their evidence and their
 * limits are in docs/ride-analysis.md. Where the data cannot carry a figure, the answer is null.
 */
import { mean, normalizedPower, trainingStress } from './metrics';
import type { Ride, Sample } from './types';

const DAY = 86_400_000;

/** Durations of the power curve, seconds. */
export const DURATIONS = [1, 5, 10, 15, 30, 60, 120, 180, 300, 480, 600, 720, 900, 1200, 1800, 2700, 3600, 5400, 7200, 10800];
/** The ones worth calling a record. */
export const RECORDS = [5, 60, 300, 1200, 3600];

export const durationName = (s: number) => (s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`);

/** Stretches ridden without a stop: an effort with a pause in it is not one effort. */
export function unbroken(samples: Sample[]): Sample[][] {
  const out: Sample[][] = [];
  samples.forEach((s, i) => {
    if (!i || s.time - samples[i - 1].time > 5000) out.push([]);
    out[out.length - 1].push(s);
  });
  return out;
}

/** One effort: its power and the seconds it covers in the ride. */
export interface Effort {
  seconds: number;
  watts: number;
  from: number;
}

/** Best average power for every duration the ride is long enough for. */
export function powerCurve(samples: Sample[]): Effort[] {
  const out: Effort[] = [];
  let offset = 0;
  const runs = unbroken(samples).map((run) => {
    const sums = [0];
    for (const s of run) sums.push(sums[sums.length - 1] + s.power);
    const at = offset;
    offset += run.length;
    return { sums, at, length: run.length };
  });
  for (const seconds of DURATIONS) {
    let best: Effort | null = null;
    for (const run of runs) {
      for (let i = seconds; i <= run.length; i++) {
        const watts = (run.sums[i] - run.sums[i - seconds]) / seconds;
        if (!best || watts > best.watts) best = { seconds, watts, from: run.at + i - seconds };
      }
    }
    if (best && best.watts > 0) out.push(best);
  }
  return out;
}

const curves = new Map<string, Effort[]>();
/** The curve of a stored ride. Rides do not change, so it is worked out once. */
export function rideCurve(ride: Pick<Ride, 'id' | 'samples'>): Effort[] {
  let curve = curves.get(ride.id);
  if (!curve) curves.set(ride.id, (curve = powerCurve(ride.samples)));
  return curve;
}

export interface Best {
  seconds: number;
  watts: number;
  ride: Ride;
}

/** The best of several rides at every duration. */
export function bestCurve(rides: Ride[]): Best[] {
  const best = new Map<number, Best>();
  for (const ride of rides) {
    for (const e of rideCurve(ride)) {
      if (e.watts > (best.get(e.seconds)?.watts ?? 0)) best.set(e.seconds, { seconds: e.seconds, watts: e.watts, ride });
    }
  }
  return DURATIONS.flatMap((d) => best.get(d) ?? []);
}

export interface Achievement extends Best {
  /** What it beat; null the first time. */
  before: number | null;
}

/** Every new best, oldest first. */
export function records(rides: Ride[]): Achievement[] {
  const held = new Map<number, number>();
  const out: Achievement[] = [];
  for (const ride of [...rides].sort((a, b) => a.startTime - b.startTime)) {
    for (const e of rideCurve(ride)) {
      if (!RECORDS.includes(e.seconds)) continue;
      const before = held.get(e.seconds) ?? null;
      if (before !== null && Math.round(e.watts) <= Math.round(before)) continue;
      held.set(e.seconds, e.watts);
      out.push({ seconds: e.seconds, watts: e.watts, ride, before });
    }
  }
  return out;
}

export interface Limit {
  /** Critical power, watts. */
  cp: number;
  /** Standard error of it, watts. */
  error: number;
  /** Work available above it, joules. */
  reserve: number;
  points: number;
}

/**
 * Critical power by the two-parameter model, power = CP + W′ / time, fitted to the best
 * efforts of 2 to 20 minutes. Null unless three or more of them lie on such a line closely
 * enough: easy rides have bests too, but those say nothing about the limit.
 */
export function criticalPower(curve: Pick<Effort, 'seconds' | 'watts'>[]): Limit | null {
  const points = curve.filter((e) => e.seconds >= 120 && e.seconds <= 1200);
  const n = points.length;
  if (n < 3 || points[n - 1].seconds < 720 || points[0].seconds > 300) return null;
  const x = points.map((p) => 1 / p.seconds);
  const y = points.map((p) => p.watts);
  const [mx, my] = [mean(x), mean(y)];
  const sxx = x.reduce((a, v) => a + (v - mx) ** 2, 0);
  const reserve = x.reduce((a, v, i) => a + (v - mx) * (y[i] - my), 0) / sxx;
  const cp = my - reserve * mx;
  const rest = x.reduce((a, v, i) => a + (y[i] - cp - reserve * v) ** 2, 0) / (n - 2);
  const error = Math.sqrt(rest * (1 / n + mx ** 2 / sxx));
  // Outside these the efforts were not all-out ones.
  if (cp <= 0 || reserve < 5000 || reserve > 40000 || error > cp * 0.05) return null;
  return { cp, error, reserve, points: n };
}

/** A rough VO2max in ml/kg/min, from the best five minutes: 16.6 + 8.87 × W/kg. */
export const roughVo2max = (fiveMinutes: number, kg: number) => 16.6 + (8.87 * fiveMinutes) / kg;

const withHeart = (samples: Sample[]) => samples.filter((s) => s.heartRate !== null && s.heartRate > 0);

/** Seconds at the start in which the heart is still catching up. */
export const SETTLING = 600;

/**
 * Drift: how much less power each heartbeat gave in the second half than in the first, in
 * percent. Only for steady rides of 40 minutes or more without a long stop.
 */
export function drift(samples: Sample[]): number | null {
  const runs = unbroken(samples);
  const main = runs.reduce((a, b) => (b.length > a.length ? b : a), []);
  const part = main.slice(SETTLING);
  if (part.length < 1800) return null;
  const power = part.map((s) => s.power);
  // A cool down or intervals would pass for drift.
  if (normalizedPower(power) > mean(power) * 1.05) return null;
  if (withHeart(part).length < part.length * 0.95) return null;
  const half = Math.floor(part.length / 2);
  const ratio = (side: Sample[]) => mean(withHeart(side).map((s) => s.power)) / mean(withHeart(side).map((s) => s.heartRate!));
  const [first, second] = [part.slice(0, half), part.slice(-half)];
  // Nor may the two halves differ much in power.
  const [p1, p2] = [mean(first.map((s) => s.power)), mean(second.map((s) => s.power))];
  if (p1 <= 0 || Math.abs(p2 / p1 - 1) > 0.1) return null;
  return (1 - ratio(second) / ratio(first)) * 100;
}

/** Weighted Power per heartbeat, for the easy to moderate rides of 20 minutes or more it can be compared between. */
export function wattsPerBeat(ride: Pick<Ride, 'summary'>): number | null {
  const s = ride.summary;
  if (!s.avgHeartRate || s.duration < 1200 || s.intensity < 0.5 || s.intensity > 0.8) return null;
  return s.normalizedPower / s.avgHeartRate;
}

/** Weighted over average power: 1 is perfectly even. */
export const evenness = (ride: Pick<Ride, 'summary'>): number | null =>
  ride.summary.avgPower > 0 ? ride.summary.normalizedPower / ride.summary.avgPower : null;

/** Kilocalories burned, taking the body to be 24 % efficient: about one per kilojoule at the pedals. */
export const energy = (kilojoules: number) => kilojoules / 0.24 / 4.184;

export interface Spread {
  easy: number;
  middle: number;
  hard: number;
  shape: 'easy' | 'pyramid' | 'polarized' | 'middle' | 'hard';
}

/** Shares of riding time up to 75 %, to 105 % and above 105 % of FTP, and what that pattern is called. */
export function intensitySpread(rides: Pick<Ride, 'summary'>[]): Spread | null {
  const zones = [0, 0, 0, 0, 0, 0, 0];
  for (const r of rides) r.summary.zoneSeconds.forEach((s, i) => (zones[i] += s));
  const total = zones.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const sum = (from: number, to: number) => zones.slice(from, to).reduce((a, b) => a + b, 0) / total;
  const [easy, middle, hard] = [sum(0, 2), sum(2, 4), sum(4, 7)];
  const shape = middle >= easy && middle >= hard ? 'middle' : hard > easy ? 'hard' : easy > 0.95 ? 'easy' : hard > middle ? 'polarized' : 'pyramid';
  return { easy, middle, hard, shape };
}

/** Figures for any part of a ride. */
export interface Part {
  seconds: number;
  power: number;
  weighted: number;
  peak: number;
  heart: number | null;
  cadence: number;
  metres: number;
  kilojoules: number;
  load: number;
}

export function part(samples: Sample[], ftp: number): Part {
  const power = samples.map((s) => s.power);
  const heart = withHeart(samples);
  const weighted = normalizedPower(power);
  return {
    seconds: samples.length,
    power: mean(power),
    weighted,
    peak: power.reduce((a, b) => Math.max(a, b), 0),
    heart: heart.length ? mean(heart.map((s) => s.heartRate!)) : null,
    cadence: mean(samples.map((s) => s.cadence).filter((c) => c > 0)),
    metres: samples.length ? samples[samples.length - 1].distance - samples[0].distance : 0,
    kilojoules: power.reduce((a, b) => a + b, 0) / 1000,
    load: trainingStress(samples.length, weighted, ftp),
  };
}

export interface Lap extends Part {
  /** First second of the lap, and the one after its last. */
  from: number;
  to: number;
  /** Average target, if it had one. */
  target: number | null;
  /** Hard enough, and short enough, to be an interval. */
  work: boolean;
}

/** The blocks of a workout as they were ridden; five-minute pieces for a ride without any. */
export function laps(ride: Pick<Ride, 'samples' | 'ftp'>): Lap[] {
  const { samples, ftp } = ride;
  if (!samples.length) return [];
  const structured = samples.some((s) => s.target !== null) && samples.some((s) => s.segment !== samples[0].segment);
  const out: Lap[] = [];
  let from = 0;
  for (let i = 1; i <= samples.length; i++) {
    const ends = i === samples.length || (structured ? samples[i].segment !== samples[from].segment : i - from >= 300);
    if (!ends) continue;
    const slice = samples.slice(from, i);
    const targets = slice.map((s) => s.target).filter((t): t is number => t !== null);
    const target = targets.length >= slice.length / 2 ? mean(targets) : null;
    out.push({ ...part(slice, ftp), from, to: i, target, work: structured && target !== null && ftp > 0 && target / ftp >= 0.85 && slice.length >= 10 });
    from = i;
  }
  return out;
}

export interface SetOfIntervals {
  count: number;
  seconds: number;
  target: number;
  /** Average power as a share of the target. */
  hit: number;
  /** Power of the last one against the first, in percent. */
  fade: number;
  /** Heartbeats a minute the last one had over the first. */
  heartRise: number | null;
}

/** Groups of three or more intervals alike in length and target. */
export function intervalSets(all: Lap[]): SetOfIntervals[] {
  const groups: Lap[][] = [];
  for (const lap of all.filter((l) => l.work)) {
    const group = groups.find((g) => Math.abs(g[0].seconds / lap.seconds - 1) <= 0.1 && Math.abs(g[0].target! / lap.target! - 1) <= 0.03);
    if (group) group.push(lap);
    else groups.push([lap]);
  }
  return groups.filter((g) => g.length >= 3).map((g) => {
    const last = g[g.length - 1];
    return {
      count: g.length,
      seconds: g[0].seconds,
      target: mean(g.map((l) => l.target!)),
      hit: mean(g.map((l) => l.power / l.target!)),
      fade: g[0].power > 0 ? (last.power / g[0].power - 1) * 100 : 0,
      heartRise: g[0].heart !== null && last.heart !== null ? last.heart - g[0].heart : null,
    };
  });
}

/** Seconds at each ten revolutions a minute, pedalling only. */
export function cadenceSpread(samples: Sample[]): { rpm: number; seconds: number }[] {
  const bins = new Map<number, number>();
  for (const s of samples) if (s.cadence > 0) bins.set(Math.floor(s.cadence / 10) * 10, (bins.get(Math.floor(s.cadence / 10) * 10) ?? 0) + 1);
  if (!bins.size) return [];
  const out = [];
  for (let rpm = Math.min(...bins.keys()); rpm <= Math.max(...bins.keys()); rpm += 10) out.push({ rpm, seconds: bins.get(rpm) ?? 0 });
  return out;
}

export const PERIODS = [
  { id: 'month', name: 'Last 4 weeks', days: 28 },
  { id: 'quarter', name: 'Last 3 months', days: 91 },
  { id: 'year', name: 'Last 12 months', days: 365 },
  { id: 'all', name: 'All rides', days: Infinity },
] as const;
export type PeriodId = (typeof PERIODS)[number]['id'];

/** Rides of the last `days`, or of the same time before that. */
export function within(rides: Ride[], days: number, now: number, before = false): Ride[] {
  if (days === Infinity) return before ? [] : rides;
  const end = before ? now - days * DAY : Infinity;
  const start = now - days * DAY * (before ? 2 : 1);
  return rides.filter((r) => r.startTime > start && r.startTime <= end);
}

export interface Totals {
  rides: number;
  seconds: number;
  metres: number;
  load: number;
  kilojoules: number;
}

export const totals = (rides: Pick<Ride, 'summary'>[]): Totals =>
  rides.reduce((t, { summary: s }) => ({
    rides: t.rides + 1,
    seconds: t.seconds + s.duration,
    metres: t.metres + s.distance,
    load: t.load + s.tss,
    kilojoules: t.kilojoules + s.kilojoules,
  }), { rides: 0, seconds: 0, metres: 0, load: 0, kilojoules: 0 });

/** Earlier rides of the same workout, newest first. */
export const sameWorkout = (ride: Ride, rides: Ride[]): Ride[] =>
  rides.filter((r) => r.id !== ride.id && r.startTime < ride.startTime && (ride.workoutId ? r.workoutId === ride.workoutId : r.name === ride.name))
    .sort((a, b) => b.startTime - a.startTime);

/** The rides as a table for a spreadsheet. */
export function ridesTable(rides: Ride[]): string {
  // A leading = + - or @ would be run as a formula.
  const cell = (v: string) => `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const n = (v: number | null | undefined, digits = 0) => (v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(digits));
  const head = 'Date,Name,Minutes,Distance km,Average W,Weighted Power W,Max W,FTP W,Effort Factor,Load Points,Heart rate,Max heart rate,Cadence,Work kJ,Drift %';
  const rows = [...rides].sort((a, b) => a.startTime - b.startTime).map((r) => {
    const s = r.summary;
    return [
      new Date(r.startTime).toISOString(), cell(r.name), n(s.duration / 60, 1), n(s.distance / 1000, 2), n(s.avgPower), n(s.normalizedPower), n(s.maxPower), n(r.ftp),
      n(s.intensity, 2), n(s.tss), n(s.avgHeartRate), n(s.maxHeartRate), n(s.avgCadence), n(s.kilojoules), n(drift(r.samples), 1),
    ].join(',');
  });
  return [head, ...rows].join('\r\n') + '\r\n';
}
