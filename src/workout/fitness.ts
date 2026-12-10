/**
 * Training load from the ride history.
 *
 * Load Points per ride comes from its own FTP. CTL ("fitness") and ATL ("fatigue") are
 * exponentially weighted daily averages with time constants of 42 and 7 days:
 *   today = yesterday + (Load Points - yesterday) × (1 - e^(-1/days))
 * TSB ("form") is yesterday's CTL minus yesterday's ATL.
 */
import { bestAverage } from './metrics';
import type { Ride } from './types';

export const CTL_DAYS = 42;
export const ATL_DAYS = 7;
const DAY = 86_400_000;

export interface LoadDay {
  /** Local midnight. */
  date: number;
  tss: number;
  ctl: number;
  atl: number;
  tsb: number;
}

const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
/** Calendar days apart, whatever daylight saving does to their length. */
const daysBetween = (a: number, b: number) => Math.round((b - a) / DAY);
const addDays = (date: number, days: number) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.getTime();
};

/** One entry per day from the first ride to today. */
export function trainingLoad(rides: Pick<Ride, 'startTime' | 'summary'>[], now: number): LoadDay[] {
  if (!rides.length) return [];
  const byDay = new Map<number, number>();
  for (const r of rides) byDay.set(midnight(r.startTime), (byDay.get(midnight(r.startTime)) ?? 0) + r.summary.tss);
  const first = Math.min(...byDay.keys());
  const days = daysBetween(first, midnight(now));
  const ctlGain = 1 - Math.exp(-1 / CTL_DAYS);
  const atlGain = 1 - Math.exp(-1 / ATL_DAYS);
  const out: LoadDay[] = [];
  let ctl = 0;
  let atl = 0;
  for (let i = 0; i <= days; i++) {
    const date = addDays(first, i);
    const tss = byDay.get(date) ?? 0;
    const tsb = ctl - atl;
    ctl += (tss - ctl) * ctlGain;
    atl += (tss - atl) * atlGain;
    out.push({ date, tss, ctl, atl, tsb });
  }
  return out;
}

export interface Week {
  /** Monday, local midnight. */
  start: number;
  hours: number;
  tss: number;
}

const monday = (time: number) => {
  const date = midnight(time);
  return addDays(date, -((new Date(date).getDay() + 6) % 7));
};

/** The last `count` weeks, oldest first, empty weeks included. */
export function weeklyTotals(rides: Pick<Ride, 'startTime' | 'summary'>[], now: number, count = 12): Week[] {
  const weeks = Array.from({ length: count }, (_, i) => ({ start: addDays(monday(now), (i - count + 1) * 7), hours: 0, tss: 0 }));
  for (const r of rides) {
    const week = weeks.find((w) => w.start === monday(r.startTime));
    if (!week) continue;
    week.hours += r.summary.duration / 3600;
    week.tss += r.summary.tss;
  }
  return weeks;
}

export interface FtpPoint {
  date: number;
  ftp: number;
}

/** Every point at which the FTP changed, from the rider's log and the FTP stored with each ride. */
export function ftpTimeline(log: FtpPoint[], rides: Pick<Ride, 'startTime' | 'ftp'>[]): FtpPoint[] {
  const all = [...log, ...rides.map((r) => ({ date: r.startTime, ftp: r.ftp }))].sort((a, b) => a.date - b.date);
  return all.filter((p, i) => i === 0 || p.ftp !== all[i - 1].ftp);
}

export interface PowerSuggestion {
  ftp: number;
  /** The effort it rests on. */
  minutes: 20 | 60;
  watts: number;
  rideName: string;
  date: number;
}

/** How far back rides are looked at. */
export const COACH_DAYS = 42;
/** The estimate must beat the current FTP by this much to be worth mentioning. */
export const COACH_MARGIN = 0.02;

/**
 * Suggests a higher FTP when recent rides show it: 95 % of the best 20 minutes,
 * or the best 60 minutes as it is, whichever says more. Only rides since the FTP
 * was last set count, so an answer once given is not argued with.
 */
export function suggestFromPower(rides: Ride[], ftp: number, ftpDate: number, now: number): PowerSuggestion | null {
  let best: PowerSuggestion | null = null;
  for (const ride of rides) {
    if (ride.startTime < now - COACH_DAYS * DAY || ride.startTime <= ftpDate) continue;
    const power = ride.samples.map((s) => s.power);
    for (const [minutes, share] of [[20, 0.95], [60, 1]] as const) {
      const watts = bestAverage(power, minutes * 60);
      if (watts === null) continue;
      const estimate = Math.round(watts * share);
      if (!best || estimate > best.ftp) best = { ftp: estimate, minutes, watts: Math.round(watts), rideName: ride.name, date: ride.startTime };
    }
  }
  return best && best.ftp >= ftp * (1 + COACH_MARGIN) ? best : null;
}

/** What a rider has been doing lately, for a plan to start from. Null without a ride in four weeks. */
export function recentTraining(rides: Pick<Ride, 'startTime' | 'summary'>[], now: number): { load: number; longest: number } | null {
  const lately = rides.filter((r) => r.startTime > now - 28 * DAY && r.startTime <= now);
  if (!lately.length) return null;
  const days = trainingLoad(rides.filter((r) => r.startTime <= now), now);
  return {
    // Whichever says more: the running average starts from zero at the first ride.
    load: Math.round(Math.max(days[days.length - 1].ctl * 7, lately.reduce((n, r) => n + r.summary.tss, 0) / 4)),
    longest: Math.round(Math.max(...lately.map((r) => r.summary.duration)) / 60),
  };
}
