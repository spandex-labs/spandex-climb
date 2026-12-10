import { describe, expect, it } from 'vitest';
import { glitterOf, glitterTotal, levelAt, levelDuring } from '../src/workout/levels';
import { summarize } from '../src/workout/metrics';

let id = 0;
/** Day 0 is a Monday. */
const ride = (day: number, minutes: number, tss: number) => ({
  id: `r${id++}`, startTime: new Date(2026, 5, 1 + day, 18).getTime(), summary: { ...summarize([], 200), duration: minutes * 60, tss },
});

describe('glitter', () => {
  it('pays for time, effort and turning up', () => {
    const r = ride(0, 60, 50);
    expect(glitterOf(r, [r])).toEqual({ time: 60, effort: 25, bonus: 25, total: 110 });
  });

  it('gives the bonus once a day, on three days a week', () => {
    const rides = [0, 0, 1, 2, 3, 7].map((d, i) => ({ ...ride(d, 30, 20), startTime: new Date(2026, 5, 1 + d, 8 + i).getTime() }));
    expect(rides.map((r) => glitterOf(r, rides).bonus)).toEqual([25, 0, 25, 25, 0, 25]);
  });

  it('gives no reason to overdo it', () => {
    const long = ride(0, 600, 900);
    expect(glitterOf(long, [long]).total).toBe(180 + 75 + 25);
    const none = ride(0, 2, 1);
    expect(glitterOf(none, [none]).total).toBe(0);
    // Three easy hours on three days beat one long hard day.
    const three = [0, 2, 4].map((d) => ride(d, 60, 45));
    expect(glitterTotal(three)).toBeGreaterThan(glitterTotal([ride(0, 180, 150)]));
  });
});

describe('levels', () => {
  it('rise with glitter, each a little further away', () => {
    expect(levelAt(0)).toMatchObject({ level: 1, into: 0, needed: 80, name: 'Fresh Elastic' });
    expect(levelAt(79).level).toBe(1);
    expect(levelAt(80)).toMatchObject({ level: 2, into: 0, needed: 100 });
    expect(levelAt(180).level).toBe(3);
    let last = 0;
    for (let g = 0; g < 40000; g += 50) {
      const { level, into, needed } = levelAt(g);
      expect(level).toBeGreaterThanOrEqual(last);
      expect(into).toBeLessThan(needed);
      last = level;
    }
    expect(levelAt(-5).level).toBe(1);
  });
});

describe('a level during a ride', () => {
  it('shows what was there before, until a level is won', () => {
    expect(levelDuring(40, 20)).toMatchObject({ began: 0.5, risen: false, now: { level: 1, into: 60 } });
    expect(levelDuring(40, 60)).toMatchObject({ began: 0, risen: true, now: { level: 2, into: 20 } });
  });
});
