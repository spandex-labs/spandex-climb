import { describe, expect, it } from 'vitest';
import { moveWith, syncPlan } from '../src/workout/calendar';
import { dayOf, moveSession, place, positions, settle, take, weekNotes } from '../src/workout/planBoard';
import { makePlan, type PlanRequest } from '../src/workout/planner';
import type { Plan } from '../src/workout/plans';
import type { Workout } from '../src/workout/types';

const ride = (id: string, power = 0.6, duration = 3600): Workout => ({ id, name: id, description: '', blocks: [{ type: 'steady', duration, power }] });
const plan = (...weeks: Workout[][]): Plan => ({ id: 'p', name: 'p', summary: '', level: '', custom: true, weeks: weeks.map((sessions, i) => ({ title: `Week ${i + 1}`, sessions })) });

describe('plan board', () => {
  it('gives sessions without a day the days the calendar would', () => {
    const p = plan([ride('a'), ride('b'), ride('c')]);
    const before = positions(p);
    settle(p);
    expect(p.days).toEqual({ a: 1, b: 3, c: 5 });
    expect(positions(p)).toEqual(before);
  });

  it('places, moves and takes sessions, in the order of their days', () => {
    const p = plan([], []);
    place(p, ride('late'), 0, 6);
    place(p, ride('early'), 0, 0);
    expect(p.weeks[0].sessions.map((s) => s.id)).toEqual(['early', 'late']);
    moveSession(p, 'early', 1, 2);
    expect(dayOf(p, 1, 2).map((s) => s.id)).toEqual(['early']);
    moveSession(p, 'early', 7, 2);
    expect(dayOf(p, 1, 2)).toHaveLength(1);
    expect(take(p, 'late')?.id).toBe('late');
    expect(p.days).toEqual({ early: 2 });
  });

  it('moves a followed plan on the calendar, but not what is done', () => {
    const p = plan([ride('a'), ride('b')]);
    settle(p);
    const entries = syncPlan([], p, '2026-12-14');
    const before = positions(p);
    moveSession(p, 'a', 0, 2);
    moveSession(p, 'b', 0, 6);
    const moved = moveWith(entries, 'p', before, positions(p), ['b']);
    expect(moved.find((e) => e.planKey === 'a')!.date).toBe('2026-12-16');
    expect(moved.find((e) => e.planKey === 'b')!.date).toBe('2026-12-19');
    expect(moveWith(entries, 'other', before, positions(p), [])).toEqual(entries);
  });

  const texts = (p: Plan, w = 0) => weekNotes(p, w).map((n) => n.text);
  const hard = (id: string): Workout => ride(id, 1, 1200);
  const laid = (...days: [Workout, number, number?][]): Plan => {
    const p = plan([], [], [], [], []);
    for (const [s, day, w = 0] of days) place(p, s, w, day);
    return p;
  };

  it('points out hard days in a row, also across weeks, and never an empty week', () => {
    const p = laid([hard('x'), 6], [hard('y'), 0, 1]);
    expect(texts(p)).toEqual([]);
    expect(texts(p, 1)).toEqual(['2 hard days in a row: Sunday and Monday.']);
    expect(texts(p, 2)).toEqual([]);
    expect(texts(laid([hard('a'), 1], [hard('b'), 2], [hard('c'), 3]))).toEqual(['3 hard days in a row: Tuesday, Wednesday and Thursday.']);
    expect(texts(laid([hard('a'), 1], [ride('b'), 2], [hard('c'), 3]))).toEqual([]);
  });

  it('points out a hard ride or a test on tired legs', () => {
    expect(texts(laid([ride('l', 0.6, 9000), 2], [hard('h'), 3]))).toEqual(['Thursday is hard, right after a long ride.']);
    const test: Workout = { ...hard('t'), category: 'tests' };
    expect(texts(laid([hard('h'), 2], [test, 3]))).toEqual(['The test on Thursday comes right after a hard day.']);
    expect(texts(laid([hard('h'), 2], [hard('i'), 2]))).toEqual(['Wednesday has 2 hard rides.']);
  });

  it('reminds of rest days', () => {
    const six = laid(...[0, 1, 2, 3, 4, 5].map((d): [Workout, number] => [ride(`e${d}`), d]));
    expect(weekNotes(six, 0)).toMatchObject([{ tip: true, text: 'One rest day left this week.' }]);
    place(six, ride('e6'), 0, 6);
    expect(texts(six)).toEqual(['7 riding days without a rest day.']);
  });

  it('points out jumps in load and the want of a lighter week', () => {
    const p = laid([ride('one', 0.6, 6000), 1], [ride('two', 0.6, 7500), 1, 1]);
    expect(texts(p, 1)).toEqual(['25 % more load than the weeks before.']);
    const q = laid(...[0, 1, 2, 3, 4].map((w): [Workout, number, number] => [ride(`w${w}`), 1, w]));
    expect(texts(q, 4)).toEqual(['Five weeks without a lighter one.']);
  });
});

describe('very little time', () => {
  const ask: PlanRequest = { goal: 'fitness', level: 'Beginner', days: 1, hours: 0.5, weeks: 8, event: null, start: '2026-12-14', load: null, longest: null, without: [], template: {} };
  it('makes one half-hour ride a week', () => {
    for (const week of makePlan(ask)) expect(week.sessions.map((s) => s.minutes)).toEqual([30]);
  });
  it('keeps to an hour and a half', () => {
    for (const week of makePlan({ ...ask, days: 3, hours: 1.5 })) expect(week.sessions.reduce((n, s) => n + s.minutes, 0)).toBeLessThanOrEqual(90);
  });
});
