import { describe, expect, it } from 'vitest';
import { parseBackup } from '../src/storage/backup';
import { parsePlans } from '../src/storage/plans';
import { currentWorkout } from '../src/storage/workouts';
import { BUILT_IN, DESIGNS, GROUPS, variants } from '../src/workout/catalog';
import { CATEGORIES, categoryOf, classify, type CategoryId } from '../src/workout/classify';
import { cooldown, intervals, LIBRARY, overUnders, ramp, steady, warmup } from '../src/workout/library';
import { ftp20Workout, rampWorkout } from '../src/workout/rampTest';
import { buildTimeline } from '../src/workout/segments';
import type { Block, Workout } from '../src/workout/types';

const kind = (...blocks: Block[]) => classify({ blocks: [warmup(10), ...blocks, cooldown(5)] }).category;
const free = (minutes: number): Block => ({ type: 'freeride', duration: minutes * 60 });

describe('classification', () => {
  it('goes by the power of the main work', () => {
    expect(kind(steady(30, 52))).toBe('recovery');
    expect(kind(steady(40, 68))).toBe('endurance');
    expect(kind(steady(20, 80))).toBe('tempo');
    expect(kind(steady(20, 90))).toBe('sweetspot');
    expect(kind(steady(20, 100))).toBe('threshold');
    expect(kind(intervals(5, 3, 115, 3, 50))).toBe('vo2max');
    expect(kind(intervals(8, 1 / 3, 160, 2.5, 55))).toBe('anaerobic');
  });

  it('puts the edges where the document says', () => {
    const at = (p: number) => kind(steady(20, p));
    expect([75, 76, 87, 88, 94, 95, 105, 106, 120].map(at)).toEqual(
      ['endurance', 'tempo', 'tempo', 'sweetspot', 'sweetspot', 'threshold', 'threshold', 'vo2max', 'vo2max'] satisfies CategoryId[],
    );
  });

  it('wants enough of it', () => {
    expect(kind(steady(30, 65), steady(5, 80))).toBe('endurance');
    expect(kind(steady(30, 65), steady(2, 110))).toBe('endurance');
    expect(kind(steady(30, 65), intervals(3, 1 / 6, 180, 3, 60))).toBe('endurance');
    expect(kind(steady(5.9, 110))).toBe('endurance');
    expect(kind(steady(6, 110))).toBe('vo2max');
  });

  it('ignores the warm-up and cool-down, also when drawn as ramps', () => {
    expect(classify({ blocks: [ramp(20, 40, 100), steady(30, 65), ramp(15, 100, 40)] }).category).toBe('endurance');
    expect(classify({ blocks: [{ type: 'warmup', duration: 1800, from: 0.9, to: 1 }, steady(30, 65)] }).category).toBe('endurance');
  });

  it('knows the patterns', () => {
    expect(kind(...overUnders(2))).toBe('mixed');
    expect(kind(steady(12, 80), steady(10, 100))).toBe('mixed');
    expect(kind(intervals(6, 1, 60, 1, 55, 105))).toBe('skills');
    // Hard work at a low cadence stays what it is.
    expect(kind(steady(20, 90, 60))).toBe('sweetspot');
    expect(classify(rampWorkout(100, 220)).category).toBe('tests');
    expect(classify(ftp20Workout()).category).toBe('tests');
    expect(kind(steady(20, 65), free(10))).toBe('endurance');
  });

  it('copes with odd workouts', () => {
    expect(classify({ blocks: [] }).category).toBe('endurance');
    expect(classify({ blocks: [free(30)] }).category).toBe('endurance');
    expect(classify({ blocks: [warmup(20)] }).category).toBe('endurance');
  });

  it('lets the rider have the last word', () => {
    expect(categoryOf({ blocks: [steady(20, 100)], category: 'recovery' })).toBe('recovery');
  });

  it('reports the zone of the work, not of the rests', () => {
    expect(classify({ blocks: [warmup(10), intervals(5, 3, 115, 5, 50), cooldown(5)] }).zone).toBe(4);
    expect(classify({ blocks: [steady(40, 68)] }).zone).toBe(1);
  });
});

describe('workout catalog', () => {
  it('sorts every length of every design the way it was meant', () => {
    for (const d of DESIGNS) for (const w of variants(d)) expect(classify(w).category, w.name).toBe(d.category);
  });

  it('keeps the older workouts where they make sense', () => {
    expect(Object.fromEntries(LIBRARY.flatMap((g) => g.workouts).map((w) => [w.name, categoryOf(w)]))).toMatchInlineSnapshot(`
      {
        "Arcade Marathon": "threshold",
        "Boardwalk Cruise": "endurance",
        "Boot Sequence": "endurance",
        "Button Masher": "vo2max",
        "Cassette Climb": "tempo",
        "Chase Scene": "anaerobic",
        "Double Mixtape": "endurance",
        "Final Boss": "vo2max",
        "Four Quarters": "sweetspot",
        "Hummingbird": "skills",
        "Joystick Wiggle": "mixed",
        "Low Gear Hero": "sweetspot",
        "Neon Staircase": "endurance",
        "Pixel Sprints": "anaerobic",
        "Redline Trio": "threshold",
        "Slow Jam": "sweetspot",
        "Slushie Spin": "recovery",
        "Zigzag Peak": "vo2max",
      }
    `);
  });

  it('has exact lengths, with three levels everywhere but tests', () => {
    for (const d of DESIGNS) {
      expect(variants(d).map((w) => Math.round(buildTimeline(w).total / 60)), d.name).toEqual(d.lengths);
    }
    for (const c of CATEGORIES) {
      const levels = DESIGNS.filter((d) => d.category === c.id).map((d) => d.level);
      expect(levels, c.name).toEqual(c.id === 'tests' ? ['Beginner'] : ['Beginner', 'Intermediate', 'Advanced']);
    }
  });

  it('gives every workout one id and one place', () => {
    expect(new Set(BUILT_IN.map((w) => w.id)).size).toBe(BUILT_IN.length);
    expect(GROUPS.flatMap((g) => g.workouts)).toHaveLength(BUILT_IN.length);
    expect(new Set(DESIGNS.map((d) => d.name)).size).toBe(DESIGNS.length);
  });
});

describe('workouts from earlier versions', () => {
  const old = { id: 'a', name: 'Old', blocks: [steady(20, 90)] } as unknown as Workout;

  it('keep everything and get sorted by themselves', () => {
    const now = currentWorkout(old);
    expect(now).toEqual({ ...old, description: '' });
    expect(categoryOf(now)).toBe('sweetspot');
    expect(old).not.toHaveProperty('description');
  });

  it('lose only a category that does not exist', () => {
    expect(currentWorkout({ ...old, category: 'nonsense' as CategoryId })).not.toHaveProperty('category');
    expect(currentWorkout({ ...old, category: 'tempo' }).category).toBe('tempo');
  });

  it('are brought up to date inside plans and backups too', () => {
    const bad = { ...old, category: 'nonsense' };
    expect(parsePlans([{ id: 'p', name: 'P', weeks: [{ title: 'W', sessions: [bad] }] }])[0].weeks[0].sessions[0]).toEqual(currentWorkout(old));
    const file = JSON.stringify({ format: 'spandex-climb-backup', version: 1, settings: {}, workouts: [bad, { ...old, id: 'b', category: 'skills' }] });
    expect(parseBackup(file).workouts.map((w) => w.category)).toEqual([undefined, 'skills']);
  });
});
