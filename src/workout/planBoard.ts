/** A plan as a board of weeks and days. */
import { spreadDays } from './calendar';
import { categoryOf } from './classify';
import { estimateWorkout } from './metrics';
import { isHard } from './planner';
import { sessionKey, type Plan } from './plans';
import type { Workout } from './types';

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Gives every session a day, and puts the sessions of each week in the order of their days. */
export function settle(plan: Plan): void {
  const days: Record<string, number> = {};
  for (const week of plan.weeks) {
    const spread = spreadDays(week.sessions.length);
    week.sessions.forEach((s, i) => (days[s.id] = plan.days?.[s.id] ?? spread[i % spread.length]));
    week.sessions.sort((a, b) => days[a.id] - days[b.id]);
  }
  plan.days = days;
}

/** Days from the start of the plan to each session, by the key the calendar knows it by. */
export function positions(plan: Plan): Map<string, number> {
  const out = new Map<string, number>();
  plan.weeks.forEach((week, w) => {
    const spread = spreadDays(week.sessions.length);
    week.sessions.forEach((s, i) => out.set(sessionKey(plan, w, i), w * 7 + (plan.days?.[s.id] ?? spread[i % spread.length])));
  });
  return out;
}

export const dayOf = (plan: Plan, w: number, day: number): Workout[] => plan.weeks[w]?.sessions.filter((s) => plan.days?.[s.id] === day) ?? [];

export function place(plan: Plan, session: Workout, w: number, day: number): void {
  plan.weeks[w].sessions.push(session);
  plan.days = { ...plan.days, [session.id]: day };
  settle(plan);
}

export function take(plan: Plan, id: string): Workout | null {
  for (const week of plan.weeks) {
    const at = week.sessions.findIndex((s) => s.id === id);
    if (at < 0) continue;
    const [session] = week.sessions.splice(at, 1);
    if (plan.days) delete plan.days[id];
    return session;
  }
  return null;
}

/** Puts a session on another day. */
export function moveSession(plan: Plan, id: string, w: number, day: number): void {
  if (!plan.weeks[w] || day < 0 || day > 6) return;
  const session = take(plan, id);
  if (session) place(plan, session, w, day);
}

export const weekTotals = (sessions: Workout[]) =>
  sessions.reduce((sum, s) => {
    const { duration, tss } = estimateWorkout(s);
    return { time: sum.time + duration, load: sum.load + tss };
  }, { time: 0, load: 0 });

/** What a rider might want to look at again in a week. Only ever advice. */
export function weekNotes(plan: Plan, w: number): string[] {
  const { sessions } = plan.weeks[w];
  const notes: string[] = [];
  const hard = (position: number) => position >= 0 && dayOf(plan, Math.floor(position / 7), position % 7).some((s) => isHard(categoryOf(s)));
  for (let day = 0; day < 7; day++) {
    if (hard(w * 7 + day) && hard(w * 7 + day - 1)) {
      notes.push(`Two hard days in a row: ${WEEKDAYS[(day + 6) % 7]} and ${WEEKDAYS[day]}.`);
      break;
    }
  }
  if (new Set(sessions.map((s) => plan.days?.[s.id])).size === 7) notes.push('No rest day.');
  const load = weekTotals(sessions).load;
  const before = Math.max(0, ...plan.weeks.slice(Math.max(0, w - 3), w).map((x) => weekTotals(x.sessions).load));
  if (before >= 40 && load > before * 1.15) notes.push(`${Math.round((load / before - 1) * 100)} % more load than the weeks before.`);
  return notes;
}
