/** Plans you make yourself. Sessions are copies, so a plan never changes behind your back. */
import { PLANS, type Plan } from '../workout/plans';
import type { Workout } from '../workout/types';
import { currentWorkout } from './workouts';

const KEY = 'spandex-climb.plans';

const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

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
        sessions: (Array.isArray(w?.sessions) ? w.sessions : []).filter((s) => s && Array.isArray(s.blocks)).map(currentWorkout),
      })),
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

/** A new plan: empty, or a copy of an existing one to change as you like. */
export function newPlan(from?: Plan): Plan {
  const id = `my-${unique()}`;
  return {
    id,
    name: from ? `${from.name} (my version)` : 'My plan',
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
