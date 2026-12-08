import { describe, expect, it } from 'vitest';
import { parseSettings } from '../src/storage/settings';
import { addDays, dateKey, keyDate, monthGrid, moveEntry, planStart, syncPlan, type CalendarEntry } from '../src/workout/calendar';
import { PLANS, sessionKey } from '../src/workout/plans';

const plan = PLANS[0];
const sessions = plan.weeks.reduce((n, w) => n + w.sessions.length, 0);
// Monday 7 December 2026.
const today = '2026-12-07';

describe('training calendar', () => {
  it('shows whole weeks from Monday', () => {
    const grid = monthGrid(2026, 11);
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-11-30');
    expect(keyDate(grid[0]).getDay()).toBe(1);
    // Across the spring clock change every day still appears exactly once.
    expect(new Set(monthGrid(2027, 2)).size).toBe(42);
    expect(dateKey(keyDate('2027-03-28'))).toBe('2027-03-28');
  });

  it('lays a plan out week by week', () => {
    expect(planStart(today)).toBe(today);
    expect(planStart('2026-12-10')).toBe('2026-12-14');
    const entries = syncPlan([], plan, today);
    expect(entries).toHaveLength(sessions);
    expect(entries.every((e) => e.date >= today)).toBe(true);
    expect(entries.find((e) => e.planKey === sessionKey(plan, 1, 0))!.date >= addDays(today, 7)).toBe(true);
    // Doing it again changes nothing.
    expect(syncPlan(entries, plan, addDays(today, 20))).toEqual(entries);
  });

  it('moves one session, or that one and all after it', () => {
    const entries = syncPlan([], plan, today);
    const second = entries[1];
    const one = moveEntry(entries, second.id, addDays(second.date, 1));
    expect(one[1].date).toBe(addDays(second.date, 1));
    expect(one[2].date).toBe(entries[2].date);
    const all = moveEntry(entries, second.id, addDays(second.date, 7), true);
    expect(all[0].date).toBe(entries[0].date);
    expect(all[2].date).toBe(addDays(entries[2].date, 7));
    // Moved sessions stay moved.
    expect(syncPlan(all, plan, today)).toEqual(all);
    expect(moveEntry(entries, second.id, 'soon')).toBe(entries);
  });

  it('keeps hand-added days and drops sessions of a plan no longer followed', () => {
    const own: CalendarEntry = { id: 'own:1', date: today, workoutId: 'starter-vo2' };
    const entries = syncPlan([own], plan, today);
    expect(syncPlan(entries, null, today)).toEqual([own]);
    const other = syncPlan(entries, PLANS[1], today);
    expect(other).toContainEqual(own);
    expect(other.filter((e) => e.planKey).every((e) => e.id.startsWith(`plan:${PLANS[1].id}:`))).toBe(true);
  });

  it('ignores broken entries in storage', () => {
    const settings = parseSettings({ riders: [{ id: 'rider-1', calendar: [{ id: 'a', date: '2026-02-30' }, { id: 'b', date: today }] }] });
    expect(settings.riders[0].calendar.map((e) => e.id)).toEqual(['b']);
  });
});
