/** The training calendar: which session falls on which day, and moving them about. */
import { sessionKey, type Plan } from './plans';

export interface CalendarEntry {
  id: string;
  /** "YYYY-MM-DD", local. */
  date: string;
  /** Set for a session of the plan being followed. */
  planKey?: string;
  /** A workout ridden instead of the plan's, or one added by hand. */
  workoutId?: string;
  /** A plan session the rider has decided to leave out. */
  skipped?: boolean;
}

export function dateKey(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Noon, so that daylight saving never moves a date across midnight. */
export function keyDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export const isDateKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dateKey(keyDate(value)) === value;

export function addDays(key: string, days: number): string {
  const date = keyDate(key);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export const daysApart = (from: string, to: string) => Math.round((keyDate(to).getTime() - keyDate(from).getTime()) / 86_400_000);

/** 0 = Monday. */
const weekday = (key: string) => (keyDate(key).getDay() + 6) % 7;

/** The six weeks, Monday first, that show a month. */
export function monthGrid(year: number, month: number): string[] {
  const first = dateKey(new Date(year, month, 1, 12));
  const start = addDays(first, -weekday(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** Which weekdays carry the sessions, depending on how many there are. */
const DAYS: number[][] = [[], [5], [1, 5], [1, 3, 5], [1, 2, 3, 5], [0, 1, 3, 4, 5], [0, 1, 2, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]];

/** The weekdays for this many sessions. */
export const spreadDays = (sessions: number): number[] => DAYS[Math.min(7, sessions)];

/** Week one starts this Monday if the week is still young, otherwise next Monday. */
export function planStart(today: string): string {
  const day = weekday(today);
  return addDays(today, day <= 1 ? -day : 7 - day);
}

/**
 * Brings the calendar in line with the plan being followed. Sessions already on
 * it stay where the rider put them; new ones are filled in, vanished ones go.
 * Entries added by hand are never touched. With no plan, plan entries are dropped.
 */
export function syncPlan(entries: CalendarEntry[], plan: Plan | null, today: string): CalendarEntry[] {
  const keys = new Set(plan ? plan.weeks.flatMap((week, w) => week.sessions.map((_, s) => sessionKey(plan, w, s))) : []);
  const prefix = plan ? `plan:${plan.id}:` : '';
  const kept = entries.filter((e) => !e.planKey || (e.id.startsWith(prefix) && keys.has(e.planKey)));
  if (!plan) return kept;
  const placed = new Map(kept.filter((e) => e.planKey).map((e) => [e.planKey!, e]));
  // Anchor new sessions to where the plan already is, else start it fresh.
  let monday = plan.start ?? planStart(today);
  for (let w = 0; w < plan.weeks.length && !plan.start; w++) {
    const known = plan.weeks[w].sessions.map((_, s) => placed.get(sessionKey(plan, w, s))).find(Boolean);
    if (known) {
      monday = addDays(known.date, -weekday(known.date) - 7 * w);
      break;
    }
  }
  const out = [...kept];
  plan.weeks.forEach((week, w) => {
    const days = spreadDays(week.sessions.length);
    week.sessions.forEach((_, s) => {
      const key = sessionKey(plan, w, s);
      if (placed.has(key)) return;
      out.push({ id: `${prefix}${key}`, date: addDays(monday, w * 7 + (plan.days?.[week.sessions[s].id] ?? days[s % days.length])), planKey: key });
    });
  });
  return out;
}

/** Moves a plan's entries as far as their sessions moved inside the plan. What is done stays. */
export function moveWith(entries: CalendarEntry[], planId: string, before: Map<string, number>, after: Map<string, number>, done: string[]): CalendarEntry[] {
  return entries.map((e) => {
    if (!e.planKey || !e.id.startsWith(`plan:${planId}:`) || done.includes(e.planKey)) return e;
    const [from, to] = [before.get(e.planKey), after.get(e.planKey)];
    return from === undefined || to === undefined || from === to ? e : { ...e, date: addDays(e.date, to - from) };
  });
}

/** Moves one entry to another day; `andLater` drags every later plan session along by as much. */
export function moveEntry(entries: CalendarEntry[], id: string, to: string, andLater = false): CalendarEntry[] {
  const moving = entries.find((e) => e.id === id);
  if (!moving || !isDateKey(to) || moving.date === to) return entries;
  const shift = daysApart(moving.date, to);
  return entries.map((e) => {
    if (e.id === id) return { ...e, date: to };
    if (andLater && e.planKey && moving.planKey && e.date > moving.date) return { ...e, date: addDays(e.date, shift) };
    return e;
  });
}
