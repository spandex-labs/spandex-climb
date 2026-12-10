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

  it('points out hard days in a row, missing rest and jumps in load', () => {
    const p = plan([], []);
    place(p, ride('x', 1, 1200), 0, 6);
    place(p, ride('y', 1, 1200), 1, 0);
    expect(weekNotes(p, 0)).toEqual([]);
    expect(weekNotes(p, 1)).toEqual(['Two hard days in a row: Sunday and Monday.']);
    for (let d = 0; d < 7; d++) place(p, ride(`e${d}`), 1, d);
    expect(weekNotes(p, 1)).toContain('No rest day.');
    const q = plan([], []);
    place(q, ride('one', 0.6, 7200), 0, 1);
    place(q, ride('two', 0.6, 9000), 1, 1);
    expect(weekNotes(q, 1)[0]).toMatch(/^25 % more load/);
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
