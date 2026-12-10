/** Plans you make yourself. Sessions are copies, so a plan never changes behind your back. */
import { PLANS, type Plan } from '../workout/plans';
import { isDateKey } from '../workout/calendar';
import { LEVELS } from '../workout/catalog';
import { isCategory } from '../workout/classify';
import { GOALS, makePlan, type PlannedWeek, type PlanRequest, type Rebuild } from '../workout/planner';
import type { Workout } from '../workout/types';
import { currentWorkout } from './workouts';

const KEY = 'spandex-climb.plans';

const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What the plan maker was asked for, or nothing if any of it makes no sense. */
function parseRecipe(raw: unknown): PlanRequest | undefined {
  if (!object(raw)) return undefined;
  const between = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && v >= low && v <= high;
  const { goal, level, days, hours, weeks, event, start, load, longest, without, template } = raw as Record<keyof PlanRequest, unknown>;
  if (!GOALS.some((g) => g.id === goal) || !LEVELS.some((l) => l === level) || !isDateKey(start) || !(event === null || isDateKey(event))) return undefined;
  if (!between(days, 1, 7) || !between(hours, 0.5, 40) || !between(weeks, 1, 60)) return undefined;
  return {
    goal: goal as PlanRequest['goal'],
    level: level as PlanRequest['level'],
    days, hours, weeks, event, start,
    load: between(load, 0, 5000) ? load : null,
    longest: between(longest, 0, 1000) ? longest : null,
    without: Array.isArray(without) ? without.filter(isCategory) : [],
    template: object(template)
      ? Object.fromEntries(Object.entries(template).filter(([day, c]) => /^[0-6]$/.test(day) && (c === 'rest' || isCategory(c)))) as PlanRequest['template']
      : {},
  };
}

/** The parts of a made plan that make sense. Plans from before the plan maker have none of them. */
function parseMade(raw: Record<string, unknown>): Partial<Plan> {
  const recipe = parseRecipe(raw.recipe);
  const days = object(raw.days) ? Object.fromEntries(Object.entries(raw.days).filter(([, d]) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6)) : null;
  return {
    ...(recipe ? { recipe } : {}),
    ...(isDateKey(raw.start) ? { start: raw.start } : {}),
    ...(days && Object.keys(days).length ? { days: days as Record<string, number> } : {}),
    ...(isDateKey(raw.asked) ? { asked: raw.asked } : {}),
  };
}

export function parsePlans(raw: unknown): Plan[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.weeks))
    .map((p) => ({
      id: p.id,
      name: p.name,
      summary: typeof p.summary === 'string' ? p.summary : '',
      level: 'Your own plan',
      custom: true,
      weeks: p.weeks.map((w: Plan['weeks'][number]) => ({
        title: String(w?.title ?? ''),
        ...(w?.kind === 'full' || w?.kind === 'easy' || w?.kind === 'taper' ? { kind: w.kind } : {}),
        sessions: (Array.isArray(w?.sessions) ? w.sessions : []).filter((s) => s && Array.isArray(s.blocks)).map(currentWorkout),
      })),
      ...parseMade(p),
    }));
}

export function loadPlans(): Plan[] {
  try {
    return parsePlans(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  } catch {
    return [];
  }
}

/** Returns false when the browser refused to store it. */
export function savePlans(plans: Plan[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(plans));
    return true;
  } catch {
    return false;
  }
}

export function savePlan(plan: Plan): boolean {
  const plans = loadPlans();
  const at = plans.findIndex((p) => p.id === plan.id);
  if (at < 0) plans.push(plan);
  else plans[at] = plan;
  return savePlans(plans);
}

export const deletePlan = (id: string) => savePlans(loadPlans().filter((p) => p.id !== id));

export const allPlans = (): Plan[] => [...PLANS, ...loadPlans()];

/** A copy of a workout that belongs to one slot of one plan. */
export function planCopy(planId: string, workout: Workout, name = workout.name): Workout {
  return { ...structuredClone(workout), id: `plan-${planId}-${unique()}`, name };
}

/** The name, with a number if there is a plan called that already. */
function freeName(name: string): string {
  const taken = new Set(loadPlans().map((p) => p.name));
  let n = 1;
  while (taken.has(n > 1 ? `${name} ${n}` : name)) n++;
  return n > 1 ? `${name} ${n}` : name;
}

/** A new plan: empty, or a copy of an existing one to change as you like. */
export function newPlan(from?: Plan): Plan {
  const id = `my-${unique()}`;
  return {
    id,
    name: from ? `${from.name} (my version)` : freeName('My plan'),
    summary: from?.summary ?? '',
    level: 'Your own plan',
    custom: true,
    weeks: from
      ? from.weeks.map((w) => ({
          title: w.title,
          sessions: w.sessions.map((s) => planCopy(id, s, s.name.replace(/^.*? W\d+: /, ''))),
        }))
      : [{ title: 'Week 1', sessions: [] }],
  };
}

/** The own plan that holds a session, if any. */
export function planWith(sessionId: string): Plan | undefined {
  return loadPlans().find((p) => p.weeks.some((w) => w.sessions.some((s) => s.id === sessionId)));
}

/** Writes an edited session back into its plan. */
export function updateSession(workout: Workout): Plan | null {
  const plan = planWith(workout.id);
  if (!plan) return null;
  for (const week of plan.weeks) week.sessions = week.sessions.map((s) => (s.id === workout.id ? structuredClone(workout) : s));
  return savePlan(plan) ? plan : null;
}

/** Turns made weeks into weeks of a plan, noting the weekday of each session. */
function keepWeeks(id: string, weeks: PlannedWeek[], days: Record<string, number>): Plan['weeks'] {
  return weeks.map((w) => ({
    title: w.title,
    kind: w.kind,
    sessions: w.sessions.map((s) => {
      const copy = planCopy(id, s.workout);
      days[copy.id] = s.day;
      return copy;
    }),
  }));
}

/** A plan made to order. It is not saved yet. */
export function madePlan(recipe: PlanRequest): Plan {
  const id = `my-${unique()}`;
  const days: Record<string, number> = {};
  const goal = GOALS.find((g) => g.id === recipe.goal)!;
  return {
    id,
    name: freeName(`${goal.name} plan`),
    summary: `${recipe.level}, ${recipe.days === 1 ? 'one ride' : `${recipe.days} rides`} a week${recipe.event ? `, for ${recipe.event}` : ''}.`,
    level: 'Your own plan',
    custom: true,
    weeks: keepWeeks(id, makePlan(recipe), days),
    recipe,
    start: recipe.start,
    days,
  };
}

/** The same plan with its weeks made again from one on; the ones before stay as they are. */
export function rebuildPlan(plan: Plan, rebuild: Rebuild): Plan {
  if (!plan.recipe) return plan;
  const kept = plan.weeks.slice(0, rebuild.from);
  const ids = new Set(kept.flatMap((w) => w.sessions.map((s) => s.id)));
  const days = Object.fromEntries(Object.entries(plan.days ?? {}).filter(([id]) => ids.has(id)));
  return { ...plan, weeks: [...kept, ...keepWeeks(plan.id, makePlan(plan.recipe, rebuild), days)], days };
}

/** A made plan begun later than it was meant to starts from `monday`; an event stays where it is. */
export function startFrom(plan: Plan, monday: string): Plan {
  if (!plan.recipe || !plan.start || plan.start >= monday) return plan;
  return { ...plan, start: monday, recipe: { ...plan.recipe, start: monday } };
}
