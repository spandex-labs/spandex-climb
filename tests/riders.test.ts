import { describe, expect, it } from 'vitest';
import { addRider, parseSettings, setFtp, undoFtp } from '../src/storage/settings';
import { newPlan, parsePlans, planCopy } from '../src/storage/plans';
import { efficiency, suggestFtp } from '../src/workout/autoFtp';
import { moveTo, nudgeLength, nudgePower, snapDuration } from '../src/workout/builder';
import { LIBRARY } from '../src/workout/library';
import { nextSession, planSession, PLANS } from '../src/workout/plans';
import { buildTimeline } from '../src/workout/segments';
import { STARTERS } from '../src/workout/starters';
import type { Block, Ride, Sample } from '../src/workout/types';

describe('rider profiles', () => {
  it('turns the old single-rider settings into the first rider', () => {
    const s = parseSettings({ ftp: 180, riderKg: 68, bikeKg: 9, scenery: 'cobbles', scanlines: false });
    expect(s.riders).toHaveLength(1);
    expect(s.riders[0]).toMatchObject({ id: 'rider-1', ftp: 180, riderKg: 68, bikeKg: 9, difficulty: 100, autoFtp: false });
    expect(s).toMatchObject({ riderId: 'rider-1', scenery: 'cobbles', scanlines: false });
    expect(parseSettings(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('adds riders and remembers who is selected', () => {
    const s = parseSettings({});
    const second = addRider(s, '  Sam ');
    s.riderId = second.id;
    const again = parseSettings(JSON.parse(JSON.stringify(s)));
    expect(again.riders.map((r) => r.name)).toEqual(['Rider 1', 'Sam']);
    expect(again.riderId).toBe(second.id);
  });

  it('notes automatic FTP changes so they can be undone', () => {
    const rider = parseSettings({ ftp: 200 }).riders[0];
    setFtp(rider, 214, 'test', 1000);
    expect(rider.ftpChange).toEqual({ from: 200, to: 214, date: 1000, source: 'test' });
    undoFtp(rider, 2000);
    expect(rider).toMatchObject({ ftp: 200, ftpChange: null, ftpDate: 2000 });
  });
});

const DAY = 86_400_000;
const rideAt = (day: number, power: number, heartRate: number): Ride => {
  const samples = Array.from({ length: 1800 }, () => ({ power, heartRate }) as Sample);
  return { startTime: day * DAY, samples } as Ride;
};

describe('FTP from heart rate', () => {
  const before = [1, 5, 9].map((d) => rideAt(d, 140, 130));

  it('needs steady aerobic riding with a heart rate', () => {
    expect(efficiency(before[0].samples, 200, 60)).toBeCloseTo(2);
    expect(efficiency(rideAt(0, 260, 170).samples, 200, 60)).toBeNull(); // too hard
    expect(efficiency(before[0].samples.map((s) => ({ ...s, heartRate: null })), 200, 60)).toBeNull();
    expect(efficiency(before[0].samples.slice(0, 700), 200, 60)).toBeNull(); // all warm-up
  });

  it('raises or lowers the FTP by at most 5 % once enough time has passed', () => {
    const better = [...before, ...[40, 45, 49].map((d) => rideAt(d, 146, 130))];
    expect(suggestFtp(better, 200, 0, 60, 50 * DAY)?.ftp).toBe(209);
    const worse = [...before, ...[40, 45, 49].map((d) => rideAt(d, 112, 130))];
    expect(suggestFtp(worse, 200, 0, 60, 50 * DAY)?.ftp).toBe(190);
  });

  it('stays put when little changed, too soon, or with too few rides', () => {
    const same = [...before, ...[40, 45, 49].map((d) => rideAt(d, 141, 130))];
    expect(suggestFtp(same, 200, 0, 60, 50 * DAY)).toBeNull();
    const better = [...before, ...[20, 25, 29].map((d) => rideAt(d, 150, 130))];
    expect(suggestFtp(better, 200, 0, 60, 30 * DAY)).toBeNull();
    expect(suggestFtp([...before, rideAt(49, 150, 130)], 200, 0, 60, 50 * DAY)).toBeNull();
    // Rides from before the FTP was last set do not count.
    expect(suggestFtp(better, 200, 15 * DAY, 60, 60 * DAY)).toBeNull();
  });
});

describe('builder edits', () => {
  it('moves, stretches and raises blocks', () => {
    const list = ['a', 'b', 'c', 'd'];
    moveTo(list, 0, 2);
    expect(list).toEqual(['b', 'c', 'a', 'd']);
    moveTo(list, 3, 0);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
    expect([snapDuration(1), snapDuration(97), snapDuration(401), snapDuration(1234)]).toEqual([5, 95, 405, 1260]);
    const block: Block = { type: 'ramp', duration: 600, from: 0.5, to: 0.8 };
    nudgePower(block, 5);
    nudgeLength(block, -1);
    expect(block).toEqual({ type: 'ramp', duration: 585, from: 0.55, to: 0.85 });
  });
});

describe('library and plans', () => {
  it('has unique ids and rideable workouts of sensible length', () => {
    const all = [...STARTERS, ...LIBRARY.flatMap((g) => g.workouts), ...PLANS.flatMap((p) => p.weeks.flatMap((w) => w.sessions))];
    expect(new Set(all.map((w) => w.id)).size).toBe(all.length);
    for (const w of all) {
      const { total, segments } = buildTimeline(w);
      expect(total, w.name).toBeGreaterThanOrEqual(25 * 60);
      expect(total, w.name).toBeLessThanOrEqual(130 * 60);
      expect(segments.every((s) => s.duration > 0), w.name).toBe(true);
    }
  });

  it('walks through a plan in order', () => {
    const plan = PLANS[0];
    expect(nextSession(plan, [])).toBe('0-0');
    expect(nextSession(plan, ['0-0', '0-2'])).toBe('0-1');
    expect(planSession(plan, '1-0')?.name).toContain('W2');
    expect(planSession(plan, '99-0')).toBeNull();
    const all = plan.weeks.flatMap((w, i) => w.sessions.map((_, s) => `${i}-${s}`));
    expect(nextSession(plan, all)).toBeNull();
  });
});

describe('your own plans', () => {
  it('copies a built-in plan without touching it', () => {
    const mine = newPlan(PLANS[0]);
    expect(mine.custom).toBe(true);
    expect(mine.weeks).toHaveLength(PLANS[0].weeks.length);
    expect(mine.weeks[0].sessions[0].name).toBe('Idle Mode 30');
    expect(mine.weeks[0].sessions[0].id).not.toBe(PLANS[0].weeks[0].sessions[0].id);
    mine.weeks[0].sessions[0].blocks.length = 0;
    expect(PLANS[0].weeks[0].sessions[0].blocks.length).toBeGreaterThan(0);
    expect(parsePlans(JSON.parse(JSON.stringify([mine])))).toEqual([mine]);
    expect(parsePlans([null, { id: 1 }, 'x'])).toEqual([]);
  });

  it('keeps progress with a session when it moves', () => {
    const mine = newPlan();
    mine.weeks[0].sessions.push(planCopy(mine.id, STARTERS[0]), planCopy(mine.id, STARTERS[0]));
    const [a, b] = mine.weeks[0].sessions.map((s) => s.id);
    expect(a).not.toBe(b);
    expect(nextSession(mine, [a])).toBe(b);
    mine.weeks[0].sessions.reverse();
    expect(nextSession(mine, [a])).toBe(b);
    expect(planSession(mine, b)?.name).toBe(STARTERS[0].name);
  });
});
