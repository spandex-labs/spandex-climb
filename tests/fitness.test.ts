// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ftpTimeline, suggestFromPower, trainingLoad, weeklyTotals } from '../src/workout/fitness';
import { generateWorkout, KINDS } from '../src/workout/generator';
import { estimateWorkout } from '../src/workout/metrics';
import { buildTimeline } from '../src/workout/segments';
import type { Ride } from '../src/workout/types';
import { parseZwo, writeZwo } from '../src/workout/zwo';

const day = (n: number) => new Date(2026, 0, 1 + n, 12).getTime();
const ride = (n: number, tss: number, duration = 3600) => ({ startTime: day(n), summary: { tss, duration } }) as unknown as Ride;

describe('CTL, ATL and TSB', () => {
  it('follows the exponentially weighted formulas', () => {
    const load = trainingLoad([ride(0, 100)], day(2));
    const ctl = 100 * (1 - Math.exp(-1 / 42));
    const atl = 100 * (1 - Math.exp(-1 / 7));
    expect(load).toHaveLength(3);
    expect(load[0]).toMatchObject({ tss: 100, tsb: 0 });
    expect(load[0].ctl).toBeCloseTo(ctl, 6);
    expect(load[0].atl).toBeCloseTo(atl, 6);
    // Form is yesterday's fitness minus yesterday's fatigue.
    expect(load[1].tsb).toBeCloseTo(ctl - atl, 6);
    expect(load[1].ctl).toBeCloseTo(ctl * Math.exp(-1 / 42), 6);
  });

  it('settles at the daily load, fatigue long before fitness', () => {
    const rides = Array.from({ length: 300 }, (_, i) => ride(i, 60));
    const load = trainingLoad(rides, day(299));
    expect(load[29].atl).toBeGreaterThan(59);
    expect(load[29].ctl).toBeLessThan(35);
    expect(load.at(-1)!.ctl).toBeCloseTo(60, 0);
    expect(load.at(-1)!.tsb).toBeCloseTo(0, 0);
  });

  it('adds up weeks and FTP changes', () => {
    // 1 January 2026 is a Thursday.
    const weeks = weeklyTotals([ride(0, 50), ride(1, 70, 1800), ride(4, 40)], day(5), 2);
    expect(weeks.map((w) => [w.tss, w.hours])).toEqual([[120, 1.5], [40, 1]]);
    const timeline = ftpTimeline([{ date: 5, ftp: 230 }], [{ startTime: 1, ftp: 220 }, { startTime: 3, ftp: 220 }, { startTime: 9, ftp: 230 }]);
    expect(timeline).toEqual([{ date: 1, ftp: 220 }, { date: 5, ftp: 230 }]);
  });
});

describe('FTP coach', () => {
  const effort = (watts: number, seconds: number, startTime: number) =>
    ({ name: 'hard one', startTime, samples: Array.from({ length: seconds }, () => ({ power: watts })) }) as unknown as Ride;

  it('suggests 95 % of the best 20 minutes when that beats the FTP', () => {
    expect(suggestFromPower([effort(260, 1300, day(10))], 220, 0, day(11))).toMatchObject({ ftp: 247, minutes: 20, watts: 260 });
    expect(suggestFromPower([effort(232, 1300, day(10))], 220, 0, day(11))).toBeNull();
    expect(suggestFromPower([effort(300, 600, day(10))], 220, 0, day(11))).toBeNull();
  });

  it('ignores old rides and rides from before the FTP was set', () => {
    expect(suggestFromPower([effort(300, 1300, day(0))], 220, 0, day(60))).toBeNull();
    expect(suggestFromPower([effort(300, 1300, day(10))], 220, day(12), day(14))).toBeNull();
  });
});

describe('workout generator', () => {
  it('makes a valid workout of exactly the asked length, for every kind', () => {
    for (const kind of KINDS) {
      for (let length = 30; length <= 120; length += 5) {
        const workout = generateWorkout(kind.id, length, 'g');
        const timeline = buildTimeline(workout);
        expect(timeline.total, `${kind.id} ${length}`).toBe(length * 60);
        for (const s of timeline.segments) {
          expect(s.duration).toBeGreaterThan(0);
          expect(Number.isInteger(s.duration)).toBe(true);
          expect(Math.min(s.from!, s.to!)).toBeGreaterThanOrEqual(0.4);
          expect(Math.max(s.from!, s.to!)).toBeLessThanOrEqual(1.6);
        }
        const back = parseZwo(writeZwo(workout));
        expect(back.warnings).toEqual([]);
        expect(buildTimeline(back.workout).total).toBe(length * 60);
      }
    }
  });

  it('is harder for harder kinds', () => {
    const intensity = (kind: 'endurance' | 'threshold') => estimateWorkout(generateWorkout(kind, 60, 'g')).intensity;
    expect(intensity('threshold')).toBeGreaterThan(intensity('endurance'));
  });
});
