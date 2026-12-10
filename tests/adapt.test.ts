// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { loadPlans, madePlan, newPlan, parsePlans, rebuildPlan, savePlan, startFrom } from '../src/storage/plans';
import { advise, QUIET_DAYS, type Situation } from '../src/workout/adapt';
import { addDays, syncPlan } from '../src/workout/calendar';
import { recentTraining, type LoadDay } from '../src/workout/fitness';
import { RAMP, weekLoad, type PlanRequest } from '../src/workout/planner';
import { PLANS, sessionKey, type Plan } from '../src/workout/plans';

const start = '2026-12-14';
const recipe: PlanRequest = { goal: 'fitness', level: 'Intermediate', days: 4, hours: 6, weeks: 12, event: null, start, load: 180, longest: 60, without: [], template: {} };
const plan = madePlan(recipe);
const calendar = syncPlan([], plan, '2026-12-10');
const keys = (w: number) => plan.weeks[w].sessions.map((_, s) => sessionKey(plan, w, s));
const load = (weeks: Plan['weeks'][number]) => weekLoad(weeks.sessions.map((workout) => ({ workout })));

/** Monday of the third week, everything done so far. */
const situation = (patch: Partial<Situation> = {}): Situation => {
  const done = [...keys(0), ...keys(1)];
  return {
    plan, calendar, done, load: [], today: addDays(start, 14),
    rideDates: calendar.filter((e) => done.includes(e.planKey!)).map((e) => e.date), ...patch,
  };
};
const numbers = (n: number, patch: (i: number) => Partial<LoadDay>): LoadDay[] =>
  Array.from({ length: n }, (_, i) => ({ date: i, tss: 0, ctl: 28, atl: 28, tsb: 0, ...patch(i) }));

beforeEach(() => localStorage.clear());

describe('made plans', () => {
  it('lie on the calendar on the days they were made for', () => {
    expect(calendar.filter((e) => e.date < addDays(start, 7)).map((e) => e.date)).toEqual([1, 2, 3, 5].map((d) => addDays(start, d)));
    expect(calendar).toHaveLength(plan.weeks.flatMap((w) => w.sessions).length);
  });

  it('survive being stored, and drop what makes no sense', () => {
    savePlan(plan);
    expect(loadPlans()).toEqual([plan]);
    const raw = JSON.parse(JSON.stringify(plan));
    const [odd] = parsePlans([{ ...raw, recipe: { ...raw.recipe, goal: 'moon' }, start: 'soon', days: { a: 9, b: 2 }, asked: 5 }]);
    expect([odd.recipe, odd.start, odd.days, odd.asked]).toEqual([undefined, undefined, { b: 2 }, undefined]);
    expect(odd.weeks).toEqual(plan.weeks);
  });

  it('leave plans from before the plan maker just as they were', () => {
    const old = JSON.parse(JSON.stringify(newPlan(PLANS[1])));
    expect(parsePlans([old])).toEqual([old]);
    const entries = syncPlan([], old, start);
    expect(syncPlan(entries, parsePlans([old])[0], addDays(start, 30))).toEqual(entries);
  });

  it('start later when begun later', () => {
    const late = startFrom(plan, addDays(start, 21));
    expect([late.start, late.recipe!.start]).toEqual([addDays(start, 21), addDays(start, 21)]);
    expect(startFrom(plan, start)).toBe(plan);
    expect(startFrom(PLANS[0], start)).toBe(PLANS[0]);
  });
});

describe('suggestions', () => {
  it('stay quiet while all is well', () => {
    expect(advise(situation())).toBeNull();
    expect(advise(situation({ load: numbers(60, () => ({})) }))).toBeNull();
  });

  it('never touch a plan that was not made to order', () => {
    expect(advise(situation({ plan: PLANS[0], done: [], rideDates: [] }))).toBeNull();
  });

  it('ease off after missed rides, but not after one, or when something else was ridden', () => {
    const done = [...keys(0), ...keys(1).slice(0, 1)];
    const rideDates = calendar.filter((e) => done.includes(e.planKey!)).map((e) => e.date);
    const advice = advise(situation({ done, rideDates }))!;
    expect(advice).toMatchObject({ kind: 'ease', from: 3 });
    expect(advice.load).toBeLessThan(load(plan.weeks[2]));
    expect(advise(situation({ done: [...keys(0), ...keys(1).slice(0, 3)] }))).toBeNull();
    expect(advise(situation({ done, rideDates: calendar.map((e) => e.date) }))).toBeNull();
  });

  it('restart after two weeks off', () => {
    expect(advise(situation({ done: [], rideDates: [] }))).toMatchObject({ kind: 'restart', from: 3 });
  });

  it('listen to the fitness numbers once they have settled', () => {
    const tired = (n: number) => numbers(n, (i) => ({ tsb: i === n - 1 ? -35 : 0 }));
    expect(advise(situation({ load: tired(60) }))).toMatchObject({ kind: 'lighter', easyFirst: true });
    expect(advise(situation({ load: tired(20) }))).toBeNull();
    expect(advise(situation({ load: numbers(60, () => ({ ctl: 60 })) }))).toMatchObject({ kind: 'more' });
    expect(advise(situation({ load: numbers(60, (i) => ({ ctl: 50 - i * 0.6 })) }))).toMatchObject({ kind: 'ease' });
  });

  it('keep away for a week once answered, and at the end of the plan', () => {
    const missing = { done: [], rideDates: [] };
    const asked = { ...plan, asked: addDays(start, 14) };
    expect(advise(situation({ ...missing, plan: asked, today: addDays(start, 14 + QUIET_DAYS - 1) }))).toBeNull();
    expect(advise(situation({ ...missing, plan: asked, today: addDays(start, 14 + QUIET_DAYS) }))).not.toBeNull();
    expect(advise(situation({ ...missing, today: addDays(start, 7 * plan.weeks.length) }))).toBeNull();
  });

  it('change only the weeks to come', () => {
    const changed = rebuildPlan(plan, { from: 3, load: 100 });
    expect(changed.weeks.slice(0, 3)).toEqual(plan.weeks.slice(0, 3));
    expect(changed.weeks).toHaveLength(plan.weeks.length);
    const full = changed.weeks.slice(3).filter((w) => w.kind === 'full').map(load);
    expect(full[0]).toBeLessThanOrEqual(100);
    full.slice(1).forEach((l, i) => expect(l).toBeLessThanOrEqual(full[i] * (1 + RAMP.Intermediate) + 1e-6));
    // What lay on the calendar for the weeks before stays, the rest is laid out again.
    const entries = syncPlan(calendar, changed, addDays(start, 14));
    expect(entries.filter((e) => e.date < addDays(start, 21))).toEqual(calendar.filter((e) => e.date < addDays(start, 21)));
    expect(entries).toHaveLength(changed.weeks.flatMap((w) => w.sessions).length);
    expect(rebuildPlan(PLANS[0], { from: 1, load: 1 })).toBe(PLANS[0]);
  });
});

describe('recent training', () => {
  const now = new Date('2026-12-10T12:00:00').getTime();
  const ride = (daysAgo: number, tss: number, minutes: number) => ({ startTime: now - daysAgo * 86_400_000, summary: { tss, duration: minutes * 60 } }) as never;

  it('takes the last four weeks, and nothing older', () => {
    expect(recentTraining([], now)).toBeNull();
    expect(recentTraining([ride(60, 100, 90)], now)).toBeNull();
    expect(recentTraining([ride(2, 60, 60), ride(9, 60, 75), ride(16, 60, 45), ride(23, 60, 50)], now)).toEqual({ load: 60, longest: 75 });
  });
});
