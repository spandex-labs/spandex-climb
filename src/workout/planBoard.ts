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

export interface Note {
  /** Weekdays of this week it is about; none for the week as a whole. */
  days: number[];
  text: string;
  why: string;
  /** A friendly reminder rather than a warning. */
  tip?: boolean;
}

/** Long enough to leave the legs empty. */
const LONG = 2 * 3600;
const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/**
 * What a rider might want to look at again in a week. Only ever advice: nothing is changed
 * or kept from being saved. The evidence, and how thin it is, is in docs/training-science.md.
 */
export function weekNotes(plan: Plan, w: number): Note[] {
  const { sessions } = plan.weeks[w];
  if (!sessions.length) return [];
  const notes: Note[] = [];
  const on = (position: number) => (position < 0 ? [] : dayOf(plan, Math.floor(position / 7), position % 7));
  const hard = (position: number) => on(position).some((s) => isHard(categoryOf(s)));
  const long = (position: number) => on(position).some((s) => estimateWorkout(s).duration >= LONG);
  const name = (position: number) => WEEKDAYS[position % 7];
  /** How many days up to this one pass, without a break. */
  const run = (position: number, test: (p: number) => boolean) => {
    let n = 0;
    while (position - n >= 0 && test(position - n)) n++;
    return n;
  };

  for (let day = 0; day < 7; day++) {
    const at = w * 7 + day;
    const hardOnes = on(at).filter((s) => isHard(categoryOf(s)));
    if (hardOnes.length > 1) {
      notes.push({ days: [day], text: `${name(at)} has ${hardOnes.length} hard rides.`, why: 'The second will likely be weaker, and tiredness adds up. One hard ride and an easy one is the usual way.' });
    }
    if (!hardOnes.length) continue;
    const tired = hard(at - 1) ? 'a hard day' : long(at - 1) ? 'a long ride' : '';
    if (tired && hardOnes.some((s) => categoryOf(s) === 'tests')) {
      notes.push({ days: [day], text: `The test on ${name(at)} comes right after ${tired}.`, why: 'Tired legs test low, and your FTP sets every target after it. Best after a day or two of rest or easy riding.' });
      continue;
    }
    const row = run(at, hard);
    // Said once, for the last day of the row.
    if (row > 1 && !hard(at + 1)) {
      notes.push({
        days: Array.from({ length: row }, (_, i) => day - i).filter((d) => d >= 0),
        text: `${row} hard days in a row: ${listed(Array.from({ length: Math.min(row, 7) }, (_, i) => name(at - Math.min(row, 7) + 1 + i)))}.`,
        why: 'The later ones may miss their targets. Some riders do this on purpose, with easy days after, and trials found it can work. An easy day between is the safer habit.',
      });
    } else if (row === 1 && tired) {
      notes.push({ days: [day], text: `${name(at)} is hard, right after ${tired}.`, why: 'Muscles can need a full day, and plenty of food, to refill their fuel. Swapping the two keeps the hard ride fresh.' });
    }
  }

  const hardRides = sessions.filter((s) => isHard(categoryOf(s))).length;
  if (hardRides > 3) notes.push({ days: [], text: `${hardRides} hard rides this week.`, why: 'Successful endurance riders do most of their riding easy. Two or three hard rides are plenty for most people.' });

  const riding = (position: number) => on(position).length > 0;
  const streak = Math.max(...WEEKDAYS.map((_, day) => run(w * 7 + day, riding)));
  const days = new Set(sessions.map((s) => plan.days?.[s.id])).size;
  if (streak >= 7) notes.push({ days: [], text: `${streak} riding days without a rest day.`, why: 'You get fitter while you recover. No exact number is proven, but one free day a week is the usual advice, and two for beginners.' });
  else if (days === 6) notes.push({ days: [], tip: true, text: 'One rest day left this week.', why: 'Worth keeping free: rest is part of the training. Beginners do well with two.' });

  const loads = plan.weeks.slice(0, w + 1).map((x) => weekTotals(x.sessions).load);
  const load = loads[w];
  const before = Math.max(0, ...loads.slice(Math.max(0, w - 3), w));
  if (before >= 40 && load > before * 1.15) {
    notes.push({ days: [], text: `${Math.round((load / before - 1) * 100)} % more load than the weeks before.`, why: 'Around 10 % a week is the cautious pace. The exact limit is not proven.' });
  }
  const last = loads.slice(-5);
  if (last.length === 5 && Math.min(...last) >= Math.max(...last) * 0.75) {
    notes.push({ days: [], tip: true, text: 'Five weeks without a lighter one.', why: 'Many coaches plan an easier week every third or fourth. That is habit more than proof.' });
  }
  return notes;
}
