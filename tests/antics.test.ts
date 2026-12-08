import { describe, expect, it } from 'vitest';
import { Antics, ROUTINES, type Act } from '../src/game/antics';
import { Runners } from '../src/game/crowd';
import { roadName, shoutFor, stackLine } from '../src/game/roadPaint';

const seconds = (act: Act) => ROUTINES[act].reduce((sum, step) => sum + step.t, 0);
const run = (antics: Antics, time: number) => {
  for (let t = 0; t < time; t += 0.05) antics.update(0.05, false);
};

describe('race routines', () => {
  it('gets through every routine and ends with both hands on the bars', () => {
    for (const act of Object.keys(ROUTINES) as Act[]) {
      const antics = new Antics();
      antics.start(act);
      for (let t = 0; t < seconds(act) - 0.02; t += 0.05) {
        antics.update(0.05, false);
        expect(antics.pose() === null).toBe(antics.current === null);
      }
      run(antics, 0.2);
      expect(antics.current).toBeNull();
      const last = ROUTINES[act].at(-1)!;
      expect([last.a, last.b]).toEqual([undefined, undefined]);
    }
  });

  it('throws an empty bottle away and gets a new one', () => {
    const antics = new Antics(() => 0.1);
    for (let i = 0; i < 3; i++) {
      antics.start('drink');
      run(antics, seconds('drink') + 0.1);
    }
    expect(antics.kit.cage).toBe('empty');
    run(antics, 2.1);
    expect(antics.current).toBe('toss');
    run(antics, seconds('toss'));
    expect(antics.kit.cage).toBe('none');
    run(antics, 3.1);
    expect(['car', 'fan', 'musette']).toContain(antics.current);
    run(antics, 12);
    expect(antics.kit.cage).toBe('full');
  });

  it('does something about once a minute on a ride, follow-ups included', () => {
    const antics = new Antics(() => 0.5);
    const starts: number[] = [];
    let busy = false;
    for (let t = 0; t < 900; t += 0.1) {
      antics.update(0.1, true, { grade: 0, showcase: false });
      if (antics.current && !busy) starts.push(t);
      busy = !!antics.current;
    }
    expect(starts.length).toBeGreaterThan(8);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThan(55);
  });

  it('goes to either side of the road for a handover', () => {
    for (const side of [-1, 1]) {
      const antics = new Antics();
      antics.start('musette', { grade: 0 }, side);
      expect(antics.roadside).toBe(side);
      run(antics, 2.8);
      const pose = antics.pose()!;
      expect((side < 0 ? pose.left : pose.right).to).not.toBe('bars');
    }
  });

  it('keeps the feed bag until a trash zone comes up', () => {
    const antics = new Antics(() => 0.5);
    antics.start('musette', { grade: 0 }, 1);
    run(antics, seconds('musette') + 0.1);
    expect(antics.current).toBeNull();
    expect(antics.kit.satchel).toBe(true);
    expect(antics.litter).toHaveLength(0);
    // Whatever would have come next, it is the trash zone, at the side of the road.
    antics.start(undefined, { grade: 0 }, 1);
    expect(antics.current).toBe('trash');
    expect(antics.roadside).toBe(1);
    run(antics, 2.4);
    expect(antics.kit.satchel).toBe(false);
    expect(antics.litter.map((f) => f.item)).toEqual(['bag']);
  });

  it('bounces a thrown bottle off the road, lower each time', () => {
    const antics = new Antics();
    antics.start('toss', { grade: 0 }, 1);
    const heights: number[] = [];
    for (let t = 0; t < 4; t += 1 / 60) {
      antics.update(1 / 60, false);
      const bottle = antics.litter[0];
      if (bottle) heights[bottle.bounces] = Math.min(heights[bottle.bounces] ?? 999, bottle.y);
      if (bottle) expect(bottle.y).toBeLessThanOrEqual(214);
    }
    expect(heights.length).toBeGreaterThanOrEqual(3);
    // Screen heights count downwards: each hop peaks lower than the one before.
    expect(heights[2]).toBeGreaterThan(heights[1]);
  });

  it('rides with no hands while unpacking the feed bag', () => {
    const antics = new Antics();
    antics.start('musette', { grade: 0 }, 1);
    run(antics, 4);
    expect(antics.pose()!.sit).toBe(1);
    expect(antics.pose()!.satchel).toBe(true);
  });
});

describe('team car', () => {
  it('drinks with the right hand and drives away up the road', () => {
    const drinker = new Antics(() => 0.1);
    drinker.start('drink');
    expect(drinker.side).toBe(1);

    const antics = new Antics();
    antics.start('car', { grade: 0 }, 1);
    // Car on the left of the road, rider over on the right.
    expect(antics.side).toBe(-1);
    expect(antics.roadside).toBe(1);
    run(antics, 4.5);
    const near = antics.carAhead()!;
    run(antics, 1.5);
    expect(antics.carAhead()!).toBeGreaterThan(near + 15);
    expect(antics.roadside).toBeNull();
  });
});

describe('running fans', () => {
  it('only run where the crowd is thick, close to the rider', () => {
    const runners = new Runners(() => 0.5);
    runners.update(0.1, false, 5);
    expect(runners.list).toHaveLength(0);
    for (let t = 0; t < 4; t += 0.1) runners.update(0.1, true, 5);
    expect(runners.list.map((r) => r.kind)).toContain('fan');
    expect(runners.list.map((r) => r.kind)).toContain('devil');
    expect(new Set(runners.list.map((r) => r.side))).toEqual(new Set([-1, 1]));
    for (let t = 0; t < 20; t += 0.1) runners.update(0.1, false, 5);
    expect(runners.list).toHaveLength(0);
  });
});

describe('road paint', () => {
  it('stacks up to ten words with bare road between', () => {
    const rows = Array.from({ length: 8 }, (_, m) => stackLine(m, 10));
    expect(rows).toEqual([6, 5, 3, 1, -1, -1, -1, -1]);
    expect(Array.from({ length: 8 }, (_, m) => stackLine(72 + m, 10))).toEqual(rows);
    expect(stackLine(80, 10)).toBe(-1);
  });

  it('paints a given name across the road in every other row, and no placeholder name', () => {
    const words = (stack: number, name: string) => [0, 1, 2, 3].map((row) => shoutFor(stack, row, name).text);
    expect(words(0, 'SAM')).toEqual(['ALLEZ', 'SAM', 'ALLEZ', 'SAM']);
    expect(words(1, 'SAM')).toEqual(['GOGOGOGO', 'SAM', 'GOGOGOGO', 'SAM']);
    expect(words(0, '')).toEqual(['ALLEZ', 'ALLEZ', 'ALLEZ', 'ALLEZ']);
    expect(shoutFor(0, 0, 'SAM').both).toBe(true);
    expect(shoutFor(0, 1, 'SAM').both).toBe(false);
    expect(roadName('Zoë  Example')).toBe('ZOE EXAMPLE');
    expect(roadName('Maximiliana Longname')).toBe('MAXIMILIANA');
    expect(roadName('Rider 1')).toBe('');
    expect(roadName('Rider')).toBe('');
  });
});

describe('sticky bottle', () => {
  it('tows the rider for a moment and then lets go', () => {
    const antics = new Antics();
    expect(antics.boost).toBe(0);
    antics.start('car', { grade: 0 });
    run(antics, 3.2);
    expect(antics.boost).toBeGreaterThan(0.9);
    run(antics, 6);
    expect(antics.boost).toBeLessThan(0.05);
  });
});
