import { buildTimeline } from '../src/workout/segments';
import { describe, expect, it } from 'vitest';
import { RideSession } from '../src/ride';
import { bestAverage } from '../src/workout/metrics';
import {
  FailureDetector,
  criticalFtp,
  eightMinuteFtp,
  ftp20Workout,
  hourFtp,
  TESTS,
  rampFtp,
  rampStartWatts,
  rampWorkout,
  twentyMinuteFtp,
} from '../src/workout/rampTest';

const seconds = (n: number, watts: number) => Array<number>(n).fill(watts);

describe('ramp test FTP', () => {
  it('is 75 % of the best 1 minute average', () => {
    const power = [...seconds(60, 100), ...seconds(60, 280), ...seconds(30, 300), ...seconds(40, 120)];
    // Best window: 30 s at 280 W and 30 s at 300 W
    expect(bestAverage(power, 60)).toBe(290);
    expect(rampFtp(power)).toEqual({ ftp: 218, basis: 290 });
  });

  it('needs at least one full minute', () => {
    expect(rampFtp(seconds(59, 300))).toBeNull();
  });

  it('supports both start choices and adds 20 W a minute', () => {
    expect(rampStartWatts('100w', 250)).toBe(100);
    expect(rampStartWatts('ftp50', 250)).toBe(125);
    const watts = rampWorkout(125, 250).blocks.slice(0, 3).map((b) => (b.type === 'steady' ? Math.round(b.power * 250) : 0));
    expect(watts).toEqual([125, 145, 165]);
  });
});

describe('20 minute test FTP', () => {
  const effort = (n: number, watts: number, segment = 2) => seconds(n, watts).map((power) => ({ power, segment }));

  it('is 95 % of the 20 minute average, ignoring warm up and cool down', () => {
    const samples = [...effort(600, 400, 0), ...effort(600, 240), ...effort(600, 260), ...effort(60, 90, 3)];
    expect(twentyMinuteFtp(samples)).toEqual({ ftp: 238, basis: 250 });
  });

  it('gives nothing when stopped early', () => {
    expect(twentyMinuteFtp(effort(900, 250))).toBeNull();
  });
});

describe('failure detection', () => {
  const run = (d: FailureDetector, secs: number, power: number) => {
    let failed = false;
    for (let i = 0; i < secs * 60; i++) failed = d.update(power, 200, 1 / 60) || failed;
    return failed;
  };

  it('ignores the spin up before the target is first reached', () => {
    expect(run(new FailureDetector(), 30, 0)).toBe(false);
  });

  it('fails after 10 s below 85 % of target', () => {
    const d = new FailureDetector();
    run(d, 5, 200);
    expect(run(d, 9.9, 169)).toBe(false);
    expect(run(d, 0.2, 169)).toBe(true);
  });

  it('resets when the power comes back', () => {
    const d = new FailureDetector();
    run(d, 5, 200);
    run(d, 9, 100);
    expect(run(d, 1, 170)).toBe(false);
    expect(d.countdown).toBeNull();
    expect(run(d, 9, 100)).toBe(false);
  });
});

describe('ride session', () => {
  const dt = 1 / 60;
  const ride = (session: RideSession, secs: number, power: number | (() => number)) => {
    for (let i = 0; i < secs * 60 && session.phase !== 'finished'; i++) {
      const p = typeof power === 'function' ? power() : power;
      session.update(dt, { power: p, cadence: 90, heartRate: 140 });
    }
  };
  const config = { ftp: 250, mass: 83, crr: 0.004, now: () => 1_000_000 };

  it('runs a ramp test to failure and scores it', () => {
    const session = new RideSession({ ...config, workout: rampWorkout(100, 250), mode: 'ramp' });
    // The rider holds every target up to 280 W, then cracks.
    ride(session, 3, 0);
    ride(session, 600, () => session.targetWatts()!);
    ride(session, 30, 150);
    expect(session.endReason).toBe('failed');
    expect(session.elapsed).toBeCloseTo(610, 0);
    expect(session.ftpResult()).toEqual({ ftp: 210, basis: 280 });
  });

  it('blocks flex and skipping during a ramp test', () => {
    const session = new RideSession({ ...config, workout: rampWorkout(100, 250), mode: 'ramp' });
    ride(session, 5, 100);
    session.adjustFlex(2);
    session.skip();
    expect(session.targetWatts()).toBe(100);
  });

  it('records 1 Hz samples and keeps pauses out of the ride time', () => {
    const session = new RideSession({ ...config, workout: ftp20Workout(), mode: 'workout' });
    ride(session, 13, 200); // 3 s countdown + 10 s
    session.pause();
    ride(session, 20, 200);
    session.resume();
    ride(session, 10, 200);
    expect(session.samples).toHaveLength(20);
    expect(session.samples.map((s) => s.t)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(session.samples[10].time - session.samples[9].time).toBe(21_000);
  });

  it('scores a full 20 minute test after skipping the warm up mid-second', () => {
    const session = new RideSession({ ...config, workout: ftp20Workout(), mode: 'ftp20' });
    ride(session, 3 + 7.4, 150);
    session.skip();
    ride(session, 5.3, 150);
    session.skip();
    expect(session.canSkip).toBe(false);
    ride(session, 1200, 260);
    ride(session, 600, 100);
    expect(session.endReason).toBe('complete');
    expect(session.ftpResult()?.ftp).toBe(247);
  });

  it('switches from ERG to slope for free ride and applies the flex', () => {
    const session = new RideSession({ ...config, workout: ftp20Workout(), mode: 'workout' });
    ride(session, 4, 200);
    session.adjustFlex(2);
    expect(session.command()).toEqual({ type: 'erg', watts: 110 });
    session.skip();
    session.skip();
    session.setSlope(3);
    expect(session.command()).toEqual({ type: 'sim', grade: 3 });
  });
});

describe('the other FTP tests', () => {
  const make = (powers: Record<number, [number, number]>) =>
    Object.entries(powers).flatMap(([segment, [seconds, power]]) => Array.from({ length: seconds }, () => ({ segment: Number(segment), power })));

  it('take 90 % of the better 8 minutes', () => {
    expect(eightMinuteFtp(make({ 3: [480, 260], 4: [600, 100], 5: [480, 280] }))).toEqual({ ftp: 252, basis: 280 });
    expect(eightMinuteFtp(make({ 3: [480, 260], 5: [200, 400] }))).toEqual({ ftp: 234, basis: 260 });
    expect(eightMinuteFtp(make({ 3: [300, 260] }))).toBeNull();
  });

  it('take a whole hour as it is', () => {
    expect(hourFtp(make({ 3: [3600, 231] }))).toEqual({ ftp: 231, basis: 231 });
    expect(hourFtp(make({ 3: [3000, 231] }))).toBeNull();
  });

  it('find critical power from two efforts', () => {
    // 250 W plus 18 kJ above it.
    expect(criticalFtp(make({ 3: [180, 350], 5: [720, 275] }))!.ftp).toBe(250);
    expect(criticalFtp(make({ 3: [180, 270], 5: [720, 275] }))).toBeNull();
    expect(criticalFtp(make({ 3: [180, 350] }))).toBeNull();
  });

  it('have their efforts where the results look for them', () => {
    for (const [mode, test] of Object.entries(TESTS)) {
      const { segments, total } = buildTimeline(test.workout());
      expect(segments.flatMap((g, i) => (g.from === null ? [i] : [])), mode).toEqual(test.efforts);
      expect(Math.abs(total / 60 - test.minutes), mode).toBeLessThanOrEqual(1);
      const session = new RideSession({ workout: test.workout(), mode: mode as 'ftp8', ftp: 250, mass: 83, crr: 0.004 });
      expect(session.isTest).toBe(true);
    }
  });
});
