/**
 * Notices when a plan and its rider have drifted apart, and suggests a change.
 * It only ever suggests: nothing changes until the rider says so.
 */
import { addDays, daysApart, dateKey, type CalendarEntry } from './calendar';
import type { LoadDay } from './fitness';
import { estimateWorkout } from './metrics';
import type { Rebuild } from './planner';
import type { Plan } from './plans';

export interface Advice extends Rebuild {
  kind: 'restart' | 'ease' | 'lighter' | 'more';
  title: string;
  text: string;
}

/** Days a suggestion stays away once it has been answered. */
export const QUIET_DAYS = 7;
/** Fitness numbers mean little before this many days of rides. */
const SETTLED_DAYS = 42;

export interface Situation {
  plan: Plan;
  /** Keys of the sessions done. */
  done: string[];
  calendar: CalendarEntry[];
  /** Days with a ride, as date keys. */
  rideDates: string[];
  /** Training load, one entry a day up to today. */
  load: LoadDay[];
  today: string;
}

export function advise({ plan, done, calendar, rideDates, load, today }: Situation): Advice | null {
  if (!plan.recipe || !plan.start) return null;
  if (plan.asked && daysApart(plan.asked, today) < QUIET_DAYS) return null;
  // The first week that has not begun.
  const from = Math.floor(daysApart(plan.start, today) / 7) + 1;
  // Nothing to change before it starts, at the end, or in the taper.
  if (from < 1 || from >= plan.weeks.length || plan.weeks[from].kind === 'taper') return null;
  const full = plan.weeks.slice(0, from).filter((w) => w.kind !== 'easy' && w.kind !== 'taper').pop();
  if (!full) return null;
  const last = full.sessions.reduce((n, s) => n + estimateWorkout(s).tss, 0);

  const ridden = new Set(rideDates);
  const due = (days: number) =>
    calendar.filter((e) => e.planKey && e.id.startsWith(`plan:${plan.id}:`) && e.date < today && e.date >= addDays(today, -days) && e.date >= plan.start!);
  // A day with some other ride is not a missed one.
  const missed = (days: number) => due(days).filter((e) => !done.includes(e.planKey!) && !ridden.has(e.date)).length;

  const lastRide = rideDates.filter((d) => d <= today).sort().pop();
  const since = lastRide && lastRide > plan.start ? lastRide : plan.start;
  const now = load[load.length - 1];
  const settled = load.length >= SETTLED_DAYS && !!now;
  const weekly = now ? now.ctl * 7 : 0;

  if (daysApart(since, today) >= 14 && missed(14) >= 2) {
    const start = Math.max(last * 0.4, Math.min(last * 0.7, weekly));
    return { kind: 'restart', from, load: start, title: 'Two weeks off?', text: 'No rides for two weeks. The coming weeks can start again from a lower load.' };
  }
  const recent = due(7).length;
  if (missed(7) >= 2 && missed(7) * 2 >= recent) {
    return { kind: 'ease', from, load: last * 0.85, title: 'A busy week?', text: `You missed ${missed(7)} of ${recent} rides. The coming weeks can pick up again a little lower.` };
  }
  if (settled && now.tsb < -30) {
    return { kind: 'lighter', from, load: last, easyFirst: true, title: 'A lot lately', text: 'Your recent load is high for you. Next week can be a light one.' };
  }
  const before = load[load.length - 22];
  if (settled && before && before.ctl > 10 && now.ctl < before.ctl * 0.8) {
    return { kind: 'ease', from, load: Math.min(last, Math.max(last * 0.6, weekly)), title: 'Fitness has dipped', text: 'You have been riding less than before. The coming weeks can be a little lower.' };
  }
  if (settled && weekly > last * 1.25) {
    return { kind: 'more', from, load: Math.min(weekly, last * 1.25), title: 'Ready for more?', text: 'You have been doing more than this plan asks. The coming weeks can step up.' };
  }
  return null;
}

export const rideDate = (time: number) => dateKey(new Date(time));
