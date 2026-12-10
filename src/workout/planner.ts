/**
 * Makes a training plan for one rider and one goal. The rules, and how good the
 * evidence for each is, are in docs/training-science.md.
 */
import { addDays, daysApart } from './calendar';
import { DESIGNS, LEVELS, stretch, type Design, type Level } from './catalog';
import type { CategoryId } from './classify';
import { estimateWorkout } from './metrics';
import type { Workout } from './types';

export const GOALS = [
  { id: 'fitness', name: 'General fitness', blurb: 'A bit of everything, building up steadily.' },
  { id: 'climbing', name: 'Climbing', blurb: 'Long, strong efforts for long hills.' },
  { id: 'endurance', name: 'Endurance event', blurb: 'Longer rides at a pace you can keep up.' },
  { id: 'timetrial', name: 'Time trial', blurb: 'Holding one hard pace.' },
  { id: 'weight', name: 'Lose weight', blurb: 'Regular, mostly easy riding. Food matters more, and no plan can promise a result.' },
  { id: 'race', name: 'Race', blurb: 'Hard, changing efforts and short bursts.' },
] as const;
export type Goal = (typeof GOALS)[number]['id'];

export interface PlanRequest {
  goal: Goal;
  level: Level;
  /** Rides a week. */
  days: number;
  hours: number;
  /** Length of a plan without an event. */
  weeks: number;
  /** "YYYY-MM-DD" */
  event: string | null;
  /** The Monday it starts. */
  start: string;
  /** Load Points a week lately; null when there is nothing to go by. */
  load: number | null;
  /** Minutes of the longest recent ride; null when there is none. */
  longest: number | null;
  /** Kinds the rider would rather not do. */
  without: CategoryId[];
  /** The rider's own choice for a weekday, 0 = Monday. */
  template: Partial<Record<number, CategoryId | 'rest'>>;
}

export type Phase = 'base' | 'build' | 'peak' | 'taper';
/** A full week, a lighter one, or one of the last before an event. */
export type WeekKind = 'full' | 'easy' | 'taper';

export interface Slot {
  /** 0 = Monday. */
  day: number;
  category: CategoryId;
  long: boolean;
}

export interface PlannedSession extends Slot {
  minutes: number;
  workout: Workout;
}

export interface PlannedWeek {
  title: string;
  phase: Phase;
  kind: WeekKind;
  sessions: PlannedSession[];
}

/** The most a week may add to the last full one. */
export const RAMP: Record<Level, number> = { Beginner: 0.05, Intermediate: 0.08, Advanced: 0.1 };
/** Every how many weeks one is lighter. */
export const EASY_EVERY: Record<Level, number> = { Beginner: 3, Intermediate: 4, Advanced: 4 };
export const MIN_REST: Record<Level, number> = { Beginner: 2, Intermediate: 1, Advanced: 1 };
/** Share of the last full week's load. */
export const EASY_SHARE = 0.6;
const TAPER_SHARES = { 1: [0.5], 2: [0.6, 0.45] };
/** Weeks before a beginner meets anything above threshold. */
export const GENTLE_WEEKS = 4;
export const MIN_DAYS = 1;
export const maxDays = (level: Level) => Math.min(6, 7 - MIN_REST[level]);
export const MIN_HOURS = 1;
export const MAX_HOURS = 15;
export const MAX_WEEKS = 24;
const SHORTEST = 30;
const LONGEST = 180;
/** Load Points a week, and minutes of the longest ride, for a rider with no rides to go by. */
export const COLD_START: Record<Level, { load: number; longest: number }> = {
  Beginner: { load: 80, longest: 45 },
  Intermediate: { load: 140, longest: 60 },
  Advanced: { load: 200, longest: 75 },
};

const HARD: CategoryId[] = ['sweetspot', 'threshold', 'vo2max', 'anaerobic', 'mixed', 'tests'];
export const isHard = (c: CategoryId) => HARD.includes(c);

/** Hard days a week at most. */
export function hardDays(level: Level, days: number): number {
  if (level === 'Beginner' || days <= 2) return 1;
  if (days === 3) return level === 'Advanced' ? 2 : 1;
  return level === 'Advanced' && days >= 5 ? 3 : 2;
}

const MENUS: Record<Goal, Record<Exclude<Phase, 'taper'>, [CategoryId, CategoryId, CategoryId]>> = {
  fitness: { base: ['tempo', 'sweetspot', 'vo2max'], build: ['sweetspot', 'vo2max', 'mixed'], peak: ['vo2max', 'threshold', 'mixed'] },
  climbing: { base: ['tempo', 'sweetspot', 'threshold'], build: ['sweetspot', 'threshold', 'vo2max'], peak: ['threshold', 'mixed', 'vo2max'] },
  endurance: { base: ['tempo', 'sweetspot', 'vo2max'], build: ['sweetspot', 'tempo', 'threshold'], peak: ['threshold', 'sweetspot', 'mixed'] },
  timetrial: { base: ['sweetspot', 'tempo', 'vo2max'], build: ['threshold', 'vo2max', 'mixed'], peak: ['threshold', 'mixed', 'vo2max'] },
  weight: { base: ['tempo', 'endurance', 'sweetspot'], build: ['tempo', 'sweetspot', 'mixed'], peak: ['sweetspot', 'tempo', 'mixed'] },
  race: { base: ['sweetspot', 'vo2max', 'mixed'], build: ['vo2max', 'threshold', 'anaerobic'], peak: ['anaerobic', 'mixed', 'vo2max'] },
};

/** The same kind of work, made fit for a beginner. */
function gentler(category: CategoryId, week: number): CategoryId {
  if (week >= GENTLE_WEEKS) return category === 'anaerobic' ? 'vo2max' : category;
  return category === 'threshold' || category === 'mixed' ? 'sweetspot' : category === 'vo2max' || category === 'anaerobic' || category === 'tests' ? 'tempo' : category;
}

function menu(r: PlanRequest, phase: Phase, week: number): CategoryId[] {
  const p = phase === 'taper' ? 'peak' : phase;
  // Close to an event, an advanced rider's hard days get harder and the rest stays easy.
  const list = r.level === 'Advanced' && r.event && p === 'peak' ? (['vo2max', ...MENUS[r.goal].peak] as CategoryId[]) : MENUS[r.goal][p];
  return [...new Set(list.map((c) => (r.level === 'Beginner' ? gentler(c, week) : c)).filter((c) => !r.without.includes(c)))];
}

/** The kinds of training that suit this rider and goal, easiest first. */
export function offered(r: PlanRequest): CategoryId[] {
  const all = { ...r, without: [] };
  const hard = (['base', 'build', 'peak'] as Phase[]).flatMap((p) => menu(all, p, GENTLE_WEEKS));
  const order: CategoryId[] = ['recovery', 'endurance', 'skills', 'tempo', 'sweetspot', 'threshold', 'mixed', 'vo2max', 'anaerobic'];
  return order.filter((c) => c === 'recovery' || c === 'endurance' || c === 'skills' || hard.includes(c));
}

export const WHY: Record<CategoryId, string> = {
  recovery: 'Very easy, so the hard days can do their work.',
  endurance: 'Easy riding builds the base and makes up most of a good week.',
  tempo: 'Firm but comfortable. A gentle way to add work.',
  sweetspot: 'A lot of work for the time, just under your limit.',
  threshold: 'Practice at holding a hard, steady pace.',
  vo2max: 'Short, hard efforts for aerobic capacity.',
  anaerobic: 'Short bursts, for attacks and steep bits.',
  mixed: 'Changes of pace around your limit.',
  tests: 'Shows how you are coming along.',
  skills: 'Easy riding with something to practise: pedalling fast and slow.',
};

const lastWhere = <T>(list: T[], test: (item: T) => boolean) => list.reduce((found, item, i) => (test(item) ? i : found), -1);

const DAY_SETS: Record<number, number[]> = { 1: [5], 2: [1, 5], 3: [1, 3, 5], 4: [1, 2, 3, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };
const count = (r: PlanRequest) => Math.max(MIN_DAYS, Math.min(maxDays(r.level), Math.round(r.days)));

/** Which day gets what in a full week, with every safety rule applied. */
export function weekTemplate(r: PlanRequest, phase: Phase = 'build', week = GENTLE_WEEKS): Slot[] {
  const set = DAY_SETS[count(r)];
  const long = set[set.length - 1];
  const most = hardDays(r.level, set.length);
  const hardSet = [1, 3, 5].filter((d) => set.includes(d) && d !== long).slice(0, most);
  const choices = menu(r, phase, week);
  const easy = (day: number): CategoryId => {
    const between = set.length >= 5 && hardSet.includes(day - 1) && hardSet.includes(day + 1);
    const c: CategoryId = between ? 'recovery' : phase === 'base' && week % 2 === 1 ? 'skills' : 'endurance';
    return r.without.includes(c) ? 'endurance' : c;
  };
  let slots: Slot[] = [];
  for (let day = 0; day < 7; day++) {
    const own = r.template[day];
    if (own === 'rest') continue;
    const index = hardSet.indexOf(day);
    if (!own && !set.includes(day)) continue;
    const given = own ?? (day === long ? 'endurance' : index >= 0 ? (choices[index % Math.max(1, choices.length)] ?? 'endurance') : easy(day));
    slots.push({ day, category: r.level === 'Beginner' ? gentler(given, week) : given, long: false });
  }

  // Rest days come first: the easy rides give way, then the last ones.
  while (slots.length > 7 - MIN_REST[r.level]) {
    const at = lastWhere(slots, (s) => s.category === 'recovery' || s.category === 'skills');
    slots.splice(at >= 0 ? at : slots.length - 1, 1);
  }
  // Never two hard days in a row, Sunday and Monday included, and never too many.
  let hard = 0;
  slots = slots.map((s) => ({ ...s }));
  for (const s of slots) {
    if (!isHard(s.category)) continue;
    const next = slots.some((o) => o !== s && isHard(o.category) && o.day === (s.day + 6) % 7 && o.day < s.day);
    const around = s.day === 6 && slots.some((o) => o.day === 0 && isHard(o.category));
    if (next || around || hard >= hardDays(r.level, slots.length)) s.category = 'endurance';
    else hard++;
  }
  // The long ride is the last easy one of the week.
  const last = slots.filter((s) => s.category === 'endurance').pop();
  if (last) last.long = true;
  return slots;
}

export interface WeekShape {
  phase: Phase;
  kind: WeekKind;
}

const weekday = (key: string) => ((daysApart('2024-01-01', key) % 7) + 7) % 7;

/** Weeks from the start to the event's own week, if any rides fit into that one. */
export function weekCount(r: PlanRequest): number {
  if (!r.event) return Math.max(1, Math.min(MAX_WEEKS, Math.round(r.weeks)));
  const whole = Math.floor(daysApart(r.start, r.event) / 7) + 1;
  const early = weekTemplate(r).every((s) => s.day >= weekday(r.event!));
  return Math.max(0, Math.min(MAX_WEEKS, whole - (early ? 1 : 0)));
}

/** The latest Monday, not before `monday`, from which a plan of at most MAX_WEEKS reaches the event. */
export function startFor(event: string | null, monday: string): string {
  if (!event) return monday;
  const spare = Math.floor(daysApart(monday, event) / 7) + 1 - MAX_WEEKS;
  return spare > 0 ? addDays(monday, spare * 7) : monday;
}

export function planShape(r: PlanRequest): WeekShape[] {
  const total = weekCount(r);
  const every = EASY_EVERY[r.level];
  let taper = !r.event ? 0 : total >= 8 ? 2 : Math.min(1, total);
  // A light week right before the taper would make too many in a row.
  if (taper && total > taper && (total - taper) % every === 0) taper = taper === 2 ? 1 : 2;
  const n = total - taper;
  return Array.from({ length: total }, (_, i): WeekShape => {
    if (i >= n) return { phase: 'taper', kind: 'taper' };
    const at = (i + 1) / n;
    const phase: Phase = n < 3 ? 'build' : at <= 0.5 ? 'base' : !r.event || at <= 0.85 ? 'build' : 'peak';
    return { phase, kind: (i + 1) % every === 0 ? 'easy' : 'full' };
  });
}

/** A design of the rider's level; gentler ones in between for variety, and in easy weeks. */
function designFor(category: CategoryId, level: Level, week: number, kind: WeekKind): Design {
  const rank = LEVELS.indexOf(level);
  const want = kind === 'easy' || (rank > 0 && week % 3 === 2) ? Math.max(0, rank - 1) : rank;
  const all = DESIGNS.filter((d) => d.category === category);
  return all.find((d) => LEVELS.indexOf(d.level) === want) ?? all[0];
}

const loads = new Map<string, number>();
function loadOf(design: Design, minutes: number): number {
  const key = `${design.slug}-${minutes}`;
  let load = loads.get(key);
  if (load === undefined) loads.set(key, (load = estimateWorkout(stretch(design, minutes)).tss));
  return load;
}

export const weekLoad = (sessions: { workout: Workout }[]) => sessions.reduce((n, s) => n + estimateWorkout(s.workout).tss, 0);

interface Item extends Slot {
  minutes: number;
  design: Design;
}

function fillWeek(r: PlanRequest, slots: Slot[], week: number, kind: WeekKind, limit: number, longest: number): PlannedSession[] {
  const item = (s: Slot): Item => ({ ...s, design: designFor(s.category, r.level, week, kind), minutes: s.category === 'tests' ? 40 : SHORTEST });
  let items = slots.map(item);
  const total = (): number => items.reduce((n, i) => n + loadOf(i.design, i.minutes), 0);
  const room = Math.max(r.hours * 60, SHORTEST);

  while (items.length > 1 && (total() > limit + 1e-6 || items.reduce((n, i) => n + i.minutes, 0) > room)) {
    const step: Partial<Record<CategoryId, CategoryId>> = { tempo: 'endurance', skills: 'recovery', endurance: 'recovery' };
    const tooLong = items.reduce((n, i) => n + i.minutes, 0) > room;
    const heavy = items.filter((i) => i.category !== 'recovery').sort((a, b) => loadOf(b.design, b.minutes) - loadOf(a.design, a.minutes))[0];
    if (heavy && !tooLong) {
      const at = items.indexOf(heavy);
      items[at] = item({ ...heavy, category: step[heavy.category] ?? 'tempo' });
    } else {
      const spare = lastWhere(items, (i) => !i.long && !isHard(i.category));
      items = items.filter((_, i) => i !== (spare >= 0 ? spare : items.length - 1));
    }
  }

  const tops: Record<Level, { hard: number; easy: number }> = { Beginner: { hard: 45, easy: 45 }, Intermediate: { hard: 75, easy: 75 }, Advanced: { hard: 90, easy: 90 } };
  const top = (i: Item) =>
    i.category === 'tests' ? i.minutes : i.long ? longest : Math.min(longest, i.category === 'recovery' ? 45 : isHard(i.category) || i.category === 'tempo' ? tops[r.level].hard : tops[r.level].easy);
  // The long ride grows twice as fast as the others.
  const long = items.filter((i) => i.long);
  const order = [...long, ...long, ...items.filter((i) => !i.long)];
  for (let grew = true; grew; ) {
    grew = false;
    for (const i of order) {
      if (i.minutes + 5 > top(i) || items.reduce((n, o) => n + o.minutes, 5) > room) continue;
      if (total() - loadOf(i.design, i.minutes) + loadOf(i.design, i.minutes + 5) > limit) continue;
      i.minutes += 5;
      grew = true;
    }
  }
  return items.map((i) => ({ day: i.day, category: i.category, long: i.long, minutes: i.minutes, workout: stretch(i.design, i.minutes) }));
}

const TITLES: Record<Phase, string> = { base: 'Base', build: 'Build', peak: 'Peak', taper: 'Taper' };

export interface Rebuild {
  /** The first week to make; the ones before it are left out. */
  from: number;
  /** Load Points of the last full week, which the first new one will not exceed. */
  load: number;
  /** Make the first new week a light one. */
  easyFirst?: boolean;
}

export function makePlan(r: PlanRequest, rebuild?: Rebuild): PlannedWeek[] {
  const shape = planShape(r);
  const cold = COLD_START[r.level];
  const start = rebuild?.load ?? r.load ?? cold.load;
  /** The last full week, as made. */
  let full: number | null = null;
  let longest = Math.min(LONGEST, Math.max(r.longest ?? 0, cold.longest));
  const firstTaper = shape.findIndex((w) => w.kind === 'taper');
  const shares = TAPER_SHARES[shape.length - firstTaper >= 2 ? 2 : 1];
  const out: PlannedWeek[] = [];
  const eventWeek = (w: number) => !!r.event && w === shape.length - 1;

  shape.forEach(({ phase, kind: planned }, w) => {
    if (w < (rebuild?.from ?? 0)) return;
    const kind = rebuild?.easyFirst && w === rebuild.from && planned === 'full' ? 'easy' : planned;
    let slots = weekTemplate(r, phase, w);
    if (kind === 'easy') {
      // One hard ride is enough to keep the edge.
      const keep = slots.find((s) => isHard(s.category));
      slots = slots.map((s) => (isHard(s.category) && s !== keep ? { ...s, category: 'endurance' as const } : s));
    }
    if (eventWeek(w)) {
      const day = daysApart(addDays(r.start, w * 7), r.event!);
      slots = slots.filter((s) => s.day < day).map((s) => {
        const left = day - s.day;
        return left <= 1 ? { ...s, category: 'recovery' as const, long: false } : left <= 2 && isHard(s.category) ? { ...s, category: 'endurance' as const } : s;
      });
    }
    const before = full ?? start;
    const target =
      kind === 'easy' ? before * EASY_SHARE
      : kind === 'taper' ? before * shares[Math.min(w - firstTaper, shares.length - 1)]
      : full === null ? start
      : full * (1 + RAMP[r.level]);
    // With nothing made yet, the first full week may be as small as a week can be.
    const floor = full === null && kind === 'full' && !rebuild;
    const sessions = fillWeek(r, slots, w, kind, floor ? Math.max(target, slots.reduce((n, s) => n + loadOf(designFor(s.category, r.level, w, kind), s.category === 'tests' ? 40 : SHORTEST), 0)) : target, eventWeek(w) ? Math.min(45, longest) : longest);
    if (kind === 'full') {
      full = Math.max(weekLoad(sessions), 1);
      const top = Math.max(...sessions.map((s) => s.minutes));
      longest = Math.min(LONGEST, Math.max(longest, Math.floor(Math.max(top * 1.1, top + 10) / 5) * 5));
    }
    out.push({ title: eventWeek(w) ? 'Event week' : kind === 'easy' ? 'Easy week' : TITLES[phase], phase, kind, sessions });
  });
  return out;
}

/** What to tell the rider about a plan before they take it on. */
export function planNotes(r: PlanRequest, weeks: PlannedWeek[]): string[] {
  const notes: string[] = [];
  if (r.load === null) notes.push('No recent rides to go by, so it starts carefully.');
  if (r.event && weeks.length < 4) notes.push('The event is close. There is little time to get fitter, so this keeps you fresh.');
  if (r.goal === 'weight' && r.hours < 2.5) notes.push('Studies saw worthwhile changes from about 2.5 hours a week. Build up to it if you can.');
  if (count(r) === 1) notes.push('One ride a week is a fine start. A second one would help more than a longer one.');
  const planned = weeks.find((w) => w.kind === 'full');
  if (planned && planned.sessions.length < count(r) && !Object.keys(r.template).length) notes.push('Some rides were left out to fit your hours.');
  return notes;
}

/** Full weeks that rise by more than the rider's limit, for a plan that was changed by hand. */
export function steepWeeks(weeks: { kind?: WeekKind; load: number }[], level: Level): number[] {
  let last: number | null = null;
  return weeks.flatMap((w, i) => {
    if (w.kind && w.kind !== 'full') return [];
    const steep = last !== null && w.load > last * (1 + RAMP[level]) + 0.5;
    last = Math.max(1, w.load);
    return steep ? [i] : [];
  });
}
