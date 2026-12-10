import { describe, expect, it } from 'vitest';
import { addDays } from '../src/workout/calendar';
import { LEVELS, type Level } from '../src/workout/catalog';
import { classify } from '../src/workout/classify';
import { estimateWorkout } from '../src/workout/metrics';
import {
  EASY_EVERY, EASY_SHARE, GENTLE_WEEKS, GOALS, hardDays, isHard, makePlan, MAX_WEEKS, maxDays, MIN_REST, offered, planShape, RAMP,
  startFor, steepWeeks, weekCount, weekLoad, weekTemplate, type PlanRequest,
} from '../src/workout/planner';

const start = '2026-12-14';
const ask = (patch: Partial<PlanRequest> = {}): PlanRequest => ({
  goal: 'fitness', level: 'Intermediate', days: 4, hours: 5, weeks: 12, event: null, start, load: 180, longest: 60, without: [], template: {}, ...patch,
});

/** A wide spread of riders, goals and calendars. */
const requests: PlanRequest[] = [];
for (const level of LEVELS) {
  for (const { id: goal } of GOALS) {
    for (const days of [2, 3, 4, 5, 6]) {
      for (const [hours, load] of [[2, null], [4, 120], [8, 350]] as const) {
        for (const event of [null, addDays(start, 26), addDays(start, 83), addDays(start, 110)]) requests.push(ask({ goal, level, days, hours, load, event }));
      }
    }
  }
}
const plans = requests.map((r) => ({ r, weeks: makePlan(r), name: `${r.level} ${r.goal} ${r.days}d ${r.hours}h ${r.load} ${r.event}` }));

// Thousands of plans each: slow on the shared machines that run the checks.
describe('plan limits', { timeout: 60_000 }, () => {
  it('never raises a week by more than the cap over the last full one', () => {
    for (const { r, weeks, name } of plans) {
      let full: number | null = null;
      for (const week of weeks) {
        const load = weekLoad(week.sessions);
        if (week.kind !== 'full') continue;
        if (full !== null) expect(load, name).toBeLessThanOrEqual(full * (1 + RAMP[r.level]) + 1e-6);
        full = load;
      }
    }
  });

  it('has a lighter week at least every fourth week, every third for beginners', () => {
    for (const { r, weeks, name } of plans) {
      let run = 0;
      let full = 0;
      for (const week of weeks) {
        run = week.kind === 'full' ? run + 1 : 0;
        expect(run, name).toBeLessThan(EASY_EVERY[r.level]);
        if (week.kind === 'full') full = weekLoad(week.sessions);
        else if (week.kind === 'easy' && week.sessions.length > 1) expect(weekLoad(week.sessions), name).toBeLessThanOrEqual(full * EASY_SHARE + 1e-6);
      }
    }
  });

  it('always keeps rest days, and never two hard days in a row', () => {
    for (const { r, weeks, name } of plans) {
      let sunday = false;
      for (const { sessions } of weeks) {
        const days = sessions.map((s) => s.day);
        expect(new Set(days).size, name).toBe(days.length);
        expect(days.length, name).toBeLessThanOrEqual(7 - MIN_REST[r.level]);
        const hard = sessions.filter((s) => isHard(s.category)).map((s) => s.day);
        expect(hard.length, name).toBeLessThanOrEqual(hardDays(r.level, Math.max(days.length, r.days)));
        expect(hard.some((d) => hard.includes(d + 1)) || (sunday && hard.includes(0)), name).toBe(false);
        sunday = hard.includes(6);
      }
    }
  });

  it('tapers before an event, ending before the day itself', () => {
    for (const { r, weeks, name } of plans) {
      if (!r.event) {
        expect(weeks.some((w) => w.kind === 'taper'), name).toBe(false);
        continue;
      }
      const taper = weeks.filter((w) => w.kind === 'taper');
      expect([1, 2], name).toContain(taper.length);
      expect(weeks.slice(-taper.length), name).toEqual(taper);
      const full = weekLoad(weeks.filter((w) => w.kind === 'full').pop()!.sessions);
      for (const w of taper) if (w.sessions.length > 1) expect(weekLoad(w.sessions), name).toBeLessThanOrEqual(full * 0.6 + 1e-6);
      const last = weeks[weeks.length - 1];
      for (const s of last.sessions) expect(addDays(r.start, (weeks.length - 1) * 7 + s.day) < r.event, name).toBe(true);
    }
  });

  it('stays within the hours', () => {
    for (const { r, weeks, name } of plans) {
      for (const w of weeks) expect(w.sessions.reduce((n, s) => n + s.minutes, 0), name).toBeLessThanOrEqual(r.hours * 60);
    }
  });

  it('lets the longest ride grow only a little at a time', () => {
    for (const { weeks, name } of plans) {
      let top = 0;
      for (const w of weeks) {
        const longest = Math.max(0, ...w.sessions.map((s) => s.minutes));
        if (top) expect(longest, name).toBeLessThanOrEqual(Math.max(top * 1.1, top + 10, 75));
        top = Math.max(top, longest);
      }
    }
  });

  it('makes real workouts of the kind and length it says', () => {
    for (const { weeks, name } of plans) {
      for (const s of weeks.flatMap((w) => w.sessions)) {
        expect(classify(s.workout).category, `${name} ${s.workout.name}`).toBe(s.category);
        expect(Math.round(estimateWorkout(s.workout).duration / 60), s.workout.name).toBe(s.minutes);
      }
    }
  });
});

describe('beginners', () => {
  it('meet nothing above threshold for the first weeks, whatever they ask for', () => {
    for (const template of [{}, { 1: 'vo2max', 3: 'anaerobic' }, { 1: 'threshold' }] as PlanRequest['template'][]) {
      for (const { id: goal } of GOALS) {
        const weeks = makePlan(ask({ level: 'Beginner', goal, template, days: 3 }));
        const early = weeks.slice(0, GENTLE_WEEKS).flatMap((w) => w.sessions.map((s) => s.category));
        expect(early.filter((c) => ['threshold', 'vo2max', 'anaerobic', 'mixed'].includes(c)), goal).toEqual([]);
      }
    }
  });

  it('get a smaller share of hard work than others', () => {
    const share = (level: Level) => {
      const all = makePlan(ask({ level })).flatMap((w) => w.sessions);
      return all.filter((s) => isHard(s.category)).length / all.length;
    };
    expect(share('Beginner')).toBeLessThan(share('Intermediate'));
    expect(RAMP.Beginner).toBeLessThan(RAMP.Advanced);
    expect(maxDays('Beginner')).toBe(5);
  });
});

describe('plan shape', () => {
  it('goes through base, build and peak to the taper', () => {
    const phases = planShape(ask({ event: addDays(start, 82) })).map((w) => w.phase);
    expect([...new Set(phases)]).toEqual(['base', 'build', 'peak', 'taper']);
  });

  it('counts the weeks to the event', () => {
    expect(weekCount(ask({ event: addDays(start, 12) }))).toBe(2);
    // On a Monday nothing fits into the event's own week.
    expect(weekCount(ask({ event: addDays(start, 14) }))).toBe(2);
    expect(weekCount(ask({ event: addDays(start, -3) }))).toBe(0);
    expect(makePlan(ask({ event: addDays(start, -3) }))).toEqual([]);
  });

  it('starts later when the event is far off', () => {
    const event = addDays(start, 400);
    const late = startFor(event, start);
    expect(late > start).toBe(true);
    expect(weekCount(ask({ event, start: late }))).toBeGreaterThanOrEqual(MAX_WEEKS - 1);
    expect(startFor(addDays(start, 60), start)).toBe(start);
  });

  it('starts from what the rider has been doing', () => {
    const first = (load: number | null) => weekLoad(makePlan(ask({ load, hours: 10, longest: load && 90 }))[0].sessions);
    expect(first(250)).toBeLessThanOrEqual(250);
    expect(first(250)).toBeGreaterThan(220);
    expect(first(null)).toBeLessThan(first(250));
  });

  it('starts again gently when rebuilt part way', () => {
    const r = ask({ event: addDays(start, 82) });
    const whole = makePlan(r);
    const again = makePlan(r, { from: 4, load: 100 });
    expect(again).toHaveLength(whole.length - 4);
    expect(weekLoad(again[0].sessions)).toBeLessThanOrEqual(100);
    expect(again.map((w) => w.kind)).toEqual(whole.slice(4).map((w) => w.kind));
    expect(makePlan(r, { from: 4, load: 100, easyFirst: true })[0].kind).toBe('easy');
  });
});

describe('week template', () => {
  it('takes the rider’s own days', () => {
    const slots = weekTemplate(ask({ template: { 1: 'rest', 0: 'tempo' } }));
    expect(slots.map((s) => s.day)).toEqual([0, 2, 3, 5]);
    expect(slots[0].category).toBe('tempo');
  });

  it('corrects an unsafe one', () => {
    const all = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 'threshold'])) as PlanRequest['template'];
    const slots = weekTemplate(ask({ level: 'Advanced', days: 6, template: all }));
    const hard = slots.filter((s) => isHard(s.category)).map((s) => s.day);
    expect(slots).toHaveLength(6);
    expect(hard).toEqual([0, 2, 4]);
  });

  it('offers what suits the goal, and leaves out what is not wanted', () => {
    expect(offered(ask({ goal: 'race' }))).toContain('anaerobic');
    expect(offered(ask({ goal: 'race', level: 'Beginner' }))).not.toContain('anaerobic');
    expect(offered(ask({ goal: 'weight' }))).not.toContain('vo2max');
    const weeks = makePlan(ask({ goal: 'race', without: ['vo2max', 'skills'] }));
    expect(weeks.flatMap((w) => w.sessions).some((s) => s.category === 'vo2max' || s.category === 'skills')).toBe(false);
  });

  it('points out weeks made too steep by hand', () => {
    expect(steepWeeks([{ kind: 'full', load: 100 }, { kind: 'full', load: 120 }, { kind: 'easy', load: 60 }, { kind: 'full', load: 125 }], 'Intermediate')).toEqual([1]);
  });
});
