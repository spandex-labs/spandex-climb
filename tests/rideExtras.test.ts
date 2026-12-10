import { Decoder, Stream } from '@garmin/fitsdk';
import { describe, expect, it } from 'vitest';
import { personOf } from '../src/game/people';
import { RideSession, type RideConfig } from '../src/ride';
import { encodeFit } from '../src/storage/fit';
import { makeRider } from '../src/storage/settings';
import { CadenceSmoother } from '../src/workout/cadence';
import { Cheerleader } from '../src/workout/cheers';
import { HrGuard, hrZone, maxHrOf, zonesOf } from '../src/workout/heart';
import type { Block } from '../src/workout/types';

const run = (seconds: number, step: (dt: number) => void) => {
  for (let i = 0; i < seconds * 10; i++) step(0.1);
};

const ride = (blocks: Block[], extra: Partial<RideConfig> = {}) => {
  const session = new RideSession({
    workout: { id: 't', name: 'Test', description: '', blocks },
    mode: 'workout', ftp: 200, mass: 83, crr: 0.004, now: () => 0, ...extra,
  });
  run(3.1, (dt) => session.update(dt, { power: 0, cadence: 0, heartRate: null }));
  return session;
};
const flat: Block = { type: 'steady', duration: 600, power: 0.7 };

describe('cadence on screen', () => {
  it('evens out jumps and leaves out spikes', () => {
    const c = new CadenceSmoother();
    run(10, (dt) => c.update(dt, 90));
    run(1, (dt) => c.update(dt, 140));
    expect(c.value).toBeLessThanOrEqual(92);
    const held = c.value;
    run(0.5, (dt) => c.update(dt, 0));
    expect(c.value).toBe(held);
  });

  it('shows at once, drops to zero when the feet stop, and to nothing without a sensor', () => {
    const c = new CadenceSmoother();
    expect(c.update(0.1, 85)).toBe(85);
    run(3, (dt) => c.update(dt, 0));
    expect(c.value).toBe(0);
    expect(c.update(0.1, null)).toBeNull();
  });
});

describe('road and speed', () => {
  it('slows an ERG rider on the mountain in the picture', () => {
    const uphill = ride([flat], { scenicGrade: () => 8 });
    const level = ride([flat]);
    for (const r of [uphill, level]) run(120, (dt) => r.update(dt, { power: 140, cadence: 90, heartRate: null }));
    expect(uphill.roadGrade()).toBe(8);
    expect(uphill.speed * 3.6).toBeLessThan(9);
    expect(level.speed * 3.6).toBeGreaterThan(27);
  });

  it('records the height gained in an ERG workout on a mountain, and puts it in the file', () => {
    const r = ride([flat], { scenicGrade: () => 8, scenicStart: 400 });
    run(300, (dt) => r.update(dt, { power: 140, cadence: 90, heartRate: null }));
    expect(r.samples.at(-1)!.altitude! - 400).toBeCloseTo(r.distance * 0.08, -1);
    const { messages } = new Decoder(Stream.fromByteArray(encodeFit(r.toRide()))).read();
    expect(messages.sessionMesgs![0].totalAscent).toBeGreaterThan(40);
    expect(messages.sessionMesgs![0].subSport).toBe('virtualActivity');
  });

  it('lets the rider raise targets as far as they like', () => {
    const r = ride([flat]);
    for (let i = 0; i < 20; i++) r.adjustFlex(1);
    expect(r.flex).toBe(100);
    expect(r.targetWatts()).toBe(280);
  });
});

describe('heart rate', () => {
  it('takes the rider’s maximum, else estimates it from age', () => {
    expect(maxHrOf({ maxHr: 0, age: 40 })).toBe(180);
    expect(maxHrOf({ maxHr: 195, age: 40 })).toBe(195);
    expect(maxHrOf({ maxHr: 0, age: 0 })).toBe(0);
    expect(zonesOf({ maxHr: 200, age: 0, hrZones: null })).toEqual([120, 140, 160, 180]);
    expect(hrZone(150, [120, 140, 160, 180])).toBe(3);
  });

  it('is off unless switched on, and drops zones that make no sense', () => {
    const rider = makeRider('a', 'A', { hrZones: [150, 140, 160, 180] });
    expect(rider.hrGuard).toBe(false);
    expect(rider.hrZones).toBeNull();
  });

  it('eases off before the limit, more at it, and comes back slowly', () => {
    const g = new HrGuard(180);
    run(5, (dt) => g.update(dt, 150));
    expect([g.state, g.factor]).toEqual(['ok', 1]);
    run(25, (dt) => g.update(dt, 177));
    expect(g.state).toBe('near');
    expect(g.factor).toBeCloseTo(0.9);
    run(12, (dt) => g.update(dt, 184));
    expect(g.state).toBe('over');
    const low = g.factor;
    expect(low).toBeLessThan(0.7);
    run(20, (dt) => g.update(dt, 150));
    expect(g.factor).toBe(low);
    run(600, (dt) => g.update(dt, 140));
    expect(g.factor).toBe(1);
    g.update(0.1, null);
    expect(g.state).toBe('no signal');
  });

  it('lowers the target of a ride, but not of an FTP test', () => {
    const easy = ride([flat], { hrLimit: 160 });
    const test = ride([flat], { hrLimit: 160, mode: 'ramp' });
    for (const r of [easy, test]) run(30, (dt) => r.update(dt, { power: 140, cadence: 90, heartRate: 170 }));
    expect(easy.targetWatts()).toBeLessThan(140);
    expect(test.targetWatts()).toBe(140);
    expect(test.guard!.state).toBe('over');
    expect(easy.cheers.cheer).toBeNull();
  });
});

describe('cheers', () => {
  const effort = (target: number, remaining: number, segment = 0, power = target) => ({ target, power, segment, remaining });

  it('urges on in a hard effort and praises after it', () => {
    const c = new Cheerleader();
    run(5, (dt) => c.update(dt, effort(1.1, 100)));
    expect(c.cheer?.praise).toBe(false);
    run(20, (dt) => c.update(dt, effort(1.1, 12)));
    run(1, (dt) => c.update(dt, effort(0.5, 60, 1)));
    expect(c.cheer).toEqual({ text: expect.stringMatching(/./), praise: true });
  });

  it('says nothing on an easy ride', () => {
    const c = new Cheerleader();
    run(120, (dt) => c.update(dt, effort(0.65, 600)));
    expect(c.cheer).toBeNull();
  });
});

describe('people at the roadside', () => {
  it('are of every age and shade, some in wheelchairs, and stay the same person', () => {
    const crowd = Array.from({ length: 300 }, (_, i) => personOf(i));
    expect(new Set(crowd.map((p) => p.age)).size).toBe(3);
    expect(new Set(crowd.map((p) => p.skin)).size).toBe(7);
    expect(new Set(crowd.map((p) => p.style)).size).toBe(6);
    expect(crowd.filter((p) => p.wheelchair).length).toBeGreaterThan(10);
    expect(personOf(5)).toEqual(personOf(5));
  });
});
