import { describe, expect, it } from 'vitest';
import {
  bestCurve, cadenceSpread, criticalPower, drift, DURATIONS, energy, intensitySpread, intervalSets, laps, part, powerCurve, records, ridesTable,
  roughVo2max, sameWorkout, totals, unbroken, wattsPerBeat, within,
} from '../src/workout/analysis';
import { bestAverage, summarize } from '../src/workout/metrics';
import type { Ride, Sample } from '../src/workout/types';

const samples = (n: number, at: (t: number) => Partial<Sample>): Sample[] =>
  Array.from({ length: n }, (_, t) => ({ t, time: 1e12 + t * 1000, power: 200, cadence: 90, heartRate: 140, speed: 8, distance: t * 8, target: null, segment: 0, ...at(t) }));
let id = 0;
const ride = (list: Sample[], patch: Partial<Ride> = {}): Ride => ({ id: `r${id++}`, startTime: 1e12, name: 'R', ftp: 200, samples: list, summary: summarize(list, 200), ...patch });

describe('power curve', () => {
  const noisy = samples(4000, (t) => ({ power: 150 + ((t * 7919) % 211) }));

  it('finds the same bests as looking at every window', () => {
    for (const e of powerCurve(noisy)) {
      expect(e.watts).toBeCloseTo(bestAverage(noisy.map((s) => s.power), e.seconds)!, 6);
      expect(part(noisy.slice(e.from, e.from + e.seconds), 200).power).toBeCloseTo(e.watts, 6);
    }
    expect(powerCurve(noisy).map((e) => e.seconds)).toEqual(DURATIONS.filter((d) => d <= 4000));
  });

  it('does not join efforts across a pause', () => {
    const broken = samples(600, (t) => ({ power: 300, time: 1e12 + t * 1000 + (t >= 300 ? 60_000 : 0) }));
    expect(unbroken(broken).map((r) => r.length)).toEqual([300, 300]);
    expect(Math.max(...powerCurve(broken).map((e) => e.seconds))).toBe(300);
    expect(powerCurve([])).toEqual([]);
  });

  it('keeps the best of all rides and who set it', () => {
    const a = ride(samples(400, () => ({ power: 250 })));
    const b = ride(samples(100, () => ({ power: 400 })));
    const best = bestCurve([a, b]);
    expect(best.find((x) => x.seconds === 60)!.ride).toBe(b);
    expect(best.find((x) => x.seconds === 300)!.ride).toBe(a);
  });

  it('lists records in order, with what they beat', () => {
    const rides = [250, 240, 260].map((power, i) => ride(samples(90, () => ({ power })), { startTime: 1e12 + i * 1e8 }));
    expect(records(rides).filter((r) => r.seconds === 60).map((r) => [r.watts, r.before])).toEqual([[250, null], [260, 250]]);
  });
});

describe('critical power', () => {
  const curve = (cp: number, w: number) => DURATIONS.map((seconds) => ({ seconds, watts: cp + w / seconds }));

  it('recovers the numbers a curve was made from', () => {
    const limit = criticalPower(curve(250, 18000))!;
    expect(limit.cp).toBeCloseTo(250, 6);
    expect(limit.reserve).toBeCloseTo(18000, 3);
    expect(limit.error).toBeCloseTo(0, 6);
  });

  it('says nothing when the efforts cannot carry it', () => {
    expect(criticalPower([])).toBeNull();
    expect(criticalPower(curve(250, 0))).toBeNull(); // steady rides only
    expect(criticalPower(curve(250, 90000))).toBeNull();
    expect(criticalPower(curve(250, 18000).filter((p) => p.seconds < 600))).toBeNull();
    const messy = curve(250, 18000).map((p, i) => ({ ...p, watts: p.watts + (i % 2 ? 60 : -60) }));
    expect(criticalPower(messy)).toBeNull();
  });
});

describe('heart and power', () => {
  it('measures drift on a steady ride', () => {
    const list = samples(4200, (t) => ({ heartRate: t < 600 ? 100 : t < 2400 ? 140 : 147 }));
    expect(drift(list)).toBeCloseTo((1 - 140 / 147) * 100, 6);
    expect(drift(samples(4200, () => ({})))).toBeCloseTo(0, 6);
  });

  it('refuses rides it would be wrong about', () => {
    expect(drift(samples(1800, () => ({})))).toBeNull(); // too short
    expect(drift(samples(4200, () => ({ heartRate: null })))).toBeNull();
    expect(drift(samples(4200, (t) => ({ power: t % 240 < 120 ? 300 : 100 })))).toBeNull(); // intervals
    expect(drift(samples(4200, (t) => ({ power: t < 2400 ? 210 : 180 })))).toBeNull(); // eased off
    expect(drift(samples(4200, (t) => ({ time: 1e12 + t * 1000 + (t > 2000 ? 600_000 : 0) })))).toBeNull(); // a long stop
  });

  it('compares watts per beat between easy rides only', () => {
    expect(wattsPerBeat(ride(samples(1800, () => ({ power: 140 }))))).toBeCloseTo(1);
    expect(wattsPerBeat(ride(samples(1800, () => ({ power: 220 }))))).toBeNull();
    expect(wattsPerBeat(ride(samples(1800, () => ({ power: 140, heartRate: null }))))).toBeNull();
  });

  it('keeps to the published formulas', () => {
    expect(roughVo2max(300, 75)).toBeCloseTo(52.08, 2);
    expect(energy(800)).toBeCloseTo(797, 0);
  });
});

describe('intensity spread', () => {
  const zones = (...z: number[]) => [{ summary: { ...summarize([], 200), zoneSeconds: z } }];

  it('adds up to one and names the pattern', () => {
    const s = intensitySpread(zones(10, 70, 5, 5, 5, 3, 2))!;
    expect(s.easy + s.middle + s.hard).toBeCloseTo(1);
    expect(s.shape).toBe('pyramid');
    expect(intensitySpread(zones(10, 70, 2, 3, 10, 3, 2))!.shape).toBe('polarized');
    expect(intensitySpread(zones(10, 20, 40, 30, 0, 0, 0))!.shape).toBe('middle');
    expect(intensitySpread(zones(50, 50, 0, 0, 0, 0, 0))!.shape).toBe('easy');
    expect(intensitySpread(zones(0, 0, 0, 0, 0, 0, 0))).toBeNull();
  });
});

describe('laps and intervals', () => {
  // Warm up, then 4 x (2 min at 240, 1 min at 100), each a little weaker than the last.
  const list = samples(600 + 4 * 180, (t) => {
    if (t < 600) return { target: 120, power: 120, segment: 0 };
    const k = Math.floor((t - 600) / 180);
    const on = (t - 600) % 180 < 120;
    return { segment: 1 + k * 2 + (on ? 0 : 1), target: on ? 240 : 100, power: on ? 240 - k * 8 : 100, heartRate: on ? 150 + k * 4 : 130 };
  });

  it('cuts a workout into its blocks', () => {
    const all = laps({ samples: list, ftp: 200 });
    expect(all).toHaveLength(9);
    expect(all.filter((l) => l.work)).toHaveLength(4);
    expect(all.reduce((n, l) => n + l.seconds, 0)).toBe(list.length);
    expect(intervalSets(all)).toEqual([{ count: 4, seconds: 120, target: 240, hit: expect.closeTo(0.95), fade: expect.closeTo(-10), heartRise: expect.closeTo(12) }]);
  });

  it('cuts a ride without blocks every five minutes', () => {
    expect(laps({ samples: samples(700, () => ({})), ftp: 200 }).map((l) => l.seconds)).toEqual([300, 300, 100]);
    expect(laps({ samples: [], ftp: 200 })).toEqual([]);
  });
});

describe('history', () => {
  const now = 1e12 + 100 * 86_400_000;
  const at = (days: number, patch: Partial<Ride> = {}) => ride(samples(60, () => ({})), { startTime: now - days * 86_400_000, ...patch });

  it('picks a period and the one before it', () => {
    const rides = [at(1), at(27), at(29), at(60)];
    expect(within(rides, 28, now)).toEqual(rides.slice(0, 2));
    expect(within(rides, 28, now, true)).toEqual([rides[2]]);
    expect(within(rides, Infinity, now)).toEqual(rides);
    expect(totals(rides)).toMatchObject({ rides: 4, seconds: 240 });
  });

  it('finds the same workout ridden before', () => {
    const rides = [at(1, { workoutId: 'a' }), at(5, { workoutId: 'a' }), at(9, { workoutId: 'b' })];
    expect(sameWorkout(rides[0], rides)).toEqual([rides[1]]);
    expect(sameWorkout(rides[1], rides)).toEqual([]);
  });

  it('counts cadence while pedalling', () => {
    expect(cadenceSpread(samples(10, (t) => ({ cadence: t < 4 ? 0 : t < 7 ? 85 : 102 })))).toEqual([{ rpm: 80, seconds: 3 }, { rpm: 90, seconds: 0 }, { rpm: 100, seconds: 3 }]);
  });

  it('writes a table that cannot run formulas', () => {
    const lines = ridesTable([at(1, { name: '=SUM(A1) "x"' })]).trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"\'=SUM(A1) ""x"""');
  });
});
