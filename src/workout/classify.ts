/**
 * Sorts a workout into a category by what its main work looks like. Warm-ups and
 * cool-downs are left out. The thresholds are the ones in docs/training-science.md.
 */
import { normalizedPower, ZONES, zoneIndex } from './metrics';
import { buildTimeline, segmentFraction, type Segment } from './segments';
import type { Workout } from './types';

export const CATEGORIES = [
  { id: 'recovery', name: 'Recovery' },
  { id: 'endurance', name: 'Endurance' },
  { id: 'tempo', name: 'Tempo' },
  { id: 'sweetspot', name: 'Sweet spot' },
  { id: 'threshold', name: 'Threshold' },
  { id: 'vo2max', name: 'VO2max' },
  { id: 'anaerobic', name: 'Anaerobic / Sprint' },
  { id: 'mixed', name: 'Mixed / Over-unders' },
  { id: 'tests', name: 'Tests' },
  { id: 'skills', name: 'Skills' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const isCategory = (value: unknown): value is CategoryId => CATEGORIES.some((c) => c.id === value);
export const categoryName = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!.name;

/** The highest whole percent of FTP in each band: recovery, endurance, tempo, sweet spot, threshold, VO2max, anaerobic. */
export const BAND_TOPS = [55, 75, 87, 94, 105, 120, Infinity];
const [TEMPO, SWEETSPOT, THRESHOLD, VO2MAX, ANAEROBIC] = [2, 3, 4, 5, 6];

/** Seconds at or above a band that make it what the workout is about. */
export const DOSE = { tempo: 600, sweetspot: 600, threshold: 480, vo2max: 360, anaerobic: 60 };

const percent = (fraction: number) => Math.round(fraction * 100);
const band = (fraction: number) => BAND_TOPS.findIndex((top) => percent(fraction) <= top);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Everything but the warm-up and cool-down, including ones drawn as ordinary ramps. */
function mainSet(segments: Segment[]): Segment[] {
  const main = segments.filter((s, i) => {
    if (s.type === 'warmup' || s.type === 'cooldown') return false;
    if (s.from === null || s.to === null) return true;
    if (i === 0 && s.to > s.from && s.from <= 0.6) return false;
    return !(i === segments.length - 1 && s.to < s.from && s.to <= 0.6);
  });
  return main.length ? main : segments;
}

const flat = (s: Segment) => s.from !== null && s.from === s.to;

/** Six or more equal steps up that end at FTP or above. */
function isStaircase(main: Segment[]): boolean {
  let steps = 1;
  for (let i = 1; i < main.length; i++) {
    const [a, b] = [main[i - 1], main[i]];
    const rise = flat(a) && flat(b) ? b.from! - a.from! : 0;
    const even = i < 2 || steps === 1 || !flat(main[i - 2]) || Math.abs(rise - (a.from! - main[i - 2].from!)) < 0.011;
    steps = rise > 0.005 && a.duration === b.duration && a.duration >= 30 && even ? steps + 1 : 1;
    if (steps >= 6 && percent(b.from!) >= 100) return true;
  }
  return false;
}

/** A self-paced effort of 3 to 22 minutes between two easy stretches. */
function isTimeTrial(all: Segment[]): boolean {
  return all.some((s, i) => {
    if (s.from !== null || s.duration < 180 || s.duration > 1320 || i === 0) return false;
    const before = all[i - 1].to;
    const after = all[i + 1]?.from ?? 0;
    return before !== null && before <= 0.6 && after <= 0.6;
  });
}

/** Three or more short pushes over FTP that start from, or fall back to, riding just under it. */
function isOverUnder(main: Segment[]): boolean {
  const under = (s?: Segment) => !!s && flat(s) && percent(s.from!) >= 85 && percent(s.from!) <= 98;
  const overs = main.filter(
    (s, i) => flat(s) && percent(s.from!) >= 102 && percent(s.from!) <= 125 && s.duration <= 180 && (under(main[i - 1]) || under(main[i + 1])),
  );
  return overs.length >= 3;
}

/** Two bands well apart, or three bands, that each get a good share of the hard work. */
function isSpread(bands: number[]): boolean {
  const work = bands.slice(TEMPO);
  const total = sum(work);
  if (total < 600) return false;
  const big = work.flatMap((s, i) => (s >= total * 0.25 ? [i] : []));
  return (big.length > 1 && big[big.length - 1] - big[0] > 1) || work.filter((s) => s >= total * 0.2).length >= 3;
}

export interface Classified {
  category: CategoryId;
  /** Index into ZONES: the zone with most time, easy riding between hard efforts left out. */
  zone: number;
}

/** What the structure says, whatever the rider has chosen. */
export function classify(workout: Pick<Workout, 'blocks'>): Classified {
  const { segments } = buildTimeline(workout);
  const main = mainSet(segments);

  const bands = BAND_TOPS.map(() => 0);
  const zones = ZONES.map(() => 0);
  const power: number[] = [];
  let sprinting = 0;
  let skill = 0;
  for (const s of main) {
    for (let t = 0; t < s.duration; t++) {
      const f = segmentFraction(s, t + 0.5);
      if (f === null) continue;
      power.push(f);
      bands[band(f)]++;
      zones[zoneIndex(f)]++;
      if (percent(f) > 125) sprinting++;
      if (s.cadence && (s.cadence <= 70 || s.cadence >= 100)) skill++;
    }
  }

  const from = (i: number) => sum(bands.slice(i));
  const level: CategoryId =
    (sprinting >= DOSE.anaerobic || (bands[ANAEROBIC] >= DOSE.anaerobic && bands[ANAEROBIC] > bands[VO2MAX])) ? 'anaerobic'
    : from(VO2MAX) >= DOSE.vo2max ? 'vo2max'
    : from(THRESHOLD) >= DOSE.threshold ? 'threshold'
    : from(SWEETSPOT) >= DOSE.sweetspot ? 'sweetspot'
    : from(TEMPO) >= DOSE.tempo ? 'tempo'
    : power.length && normalizedPower(power) <= 0.6 && Math.max(0, ...main.map((s) => percent(Math.max(s.from ?? 0, s.to ?? 0)))) <= 65
      && sum(segments.map((s) => s.duration)) <= 75 * 60 ? 'recovery'
    : 'endurance';

  const easy = level === 'recovery' || level === 'endurance';
  const category: CategoryId =
    isStaircase(main) || isTimeTrial(segments) ? 'tests'
    : isOverUnder(main) ? 'mixed'
    : easy && skill >= 240 ? 'skills'
    : isSpread(bands) ? 'mixed'
    : level;

  // With real hard work in it, easy riding in between does not count as the main zone.
  const counted = easy ? zones : zones.map((s, i) => (i < 2 ? 0 : s));
  return { category, zone: counted.indexOf(Math.max(...counted)) };
}

/** The rider's own choice if there is one, otherwise what the structure says. */
export const categoryOf = (workout: Pick<Workout, 'blocks' | 'category'>): CategoryId =>
  workout.category ?? classify(workout).category;
