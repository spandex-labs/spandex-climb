/** Training plans: a list of weeks, each a list of sessions to ride in order. */
import { cooldown, intervals, overUnders, ramp, steady, warmup, workout } from './library';
import type { PlanRequest, WeekKind } from './planner';
import type { Block, Workout } from './types';

export interface Week {
  title: string;
  sessions: Workout[];
  /** Full, light or taper week; only in plans made by the plan maker. */
  kind?: WeekKind;
}

export interface Plan {
  id: string;
  name: string;
  summary: string;
  /** Who it suits. */
  level: string;
  weeks: Week[];
  /** Made by a rider. Its sessions can be moved around, so progress follows the session. */
  custom?: boolean;
  /** What the plan maker was asked for. */
  recipe?: PlanRequest;
  /** The Monday of the first week, "YYYY-MM-DD". */
  start?: string;
  /** Weekday of a session by its id, 0 = Monday. Sessions without one are spread out. */
  days?: Record<string, number>;
  /** When a change was last suggested and answered, "YYYY-MM-DD". */
  asked?: string;
}

type Session = [name: string, note: string, blocks: Block[]];

function plan(id: string, name: string, level: string, summary: string, weeks: [string, Session[]][]): Plan {
  return {
    id,
    name,
    level,
    summary,
    weeks: weeks.map(([title, sessions], w) => ({
      title,
      sessions: sessions.map(([session, note, blocks], s) =>
        workout(`plan-${id}-${w}-${s}`, `${name} W${w + 1}: ${session}`, note, [...blocks]),
      ),
    })),
  };
}

// Building blocks shared by several plans. Each has a shape of its own.
const easy = (minutes: number, percent = 62): Session => {
  const body = minutes - 13;
  return [
    `Idle Mode ${minutes}`,
    'Relaxed riding with a soft swell. You should be able to chat.',
    [warmup(8), steady(body * 0.4, percent - 3), ramp(body * 0.3, percent - 3, percent + 4), steady(body * 0.3, percent), cooldown(5)],
  ];
};
const endurance = (minutes: number, percent = 68): Session => {
  const body = minutes - 17;
  return [
    `Long Play ${minutes}`,
    'Steady aerobic riding with a short lift between the sides.',
    [warmup(10), steady(body * 0.55, percent - 1), steady(body * 0.1, percent + 9), steady(body * 0.35, percent), cooldown(7)],
  ];
};
/** Repeats that start easier and finish a little harder than the number asked for. */
const climbingReps = (reps: number, minutes: number, percent: number, rest: number, cadence?: number): Block[] =>
  Array.from({ length: reps }, (_, i) => [
    steady(minutes, percent - 2 + (reps > 1 ? (4 * i) / (reps - 1) : 2), cadence),
    ...(i < reps - 1 ? [steady(rest, 55)] : []),
  ]).flat();
const tempo = (reps: number, minutes: number, percent = 80): Session => [
  `Fast Forward ${reps} x ${minutes}`,
  'Firm but comfortable, each one a touch quicker.',
  [warmup(10), ...climbingReps(reps, minutes, percent, 4), cooldown(7)],
];
const sweet = (reps: number, minutes: number, percent = 90): Session => [
  `Power Glide ${reps} x ${minutes}`,
  'Just under threshold: strong but sustainable.',
  [warmup(10), ...climbingReps(reps, minutes, percent, 4), cooldown(7)],
];
const threshold = (reps: number, minutes: number, percent = 99): Session => [
  `Redline ${reps} x ${minutes}`,
  'At your FTP. Even pacing.',
  [warmup(12), ...climbingReps(reps, minutes, percent, 5), cooldown(8)],
];
const vo2 = (reps: number, minutes: number, percent = 114): Session => [
  `Turbo ${reps} x ${minutes}`,
  'Hard. Go out sharp, then hang on.',
  [
    warmup(12), ramp(3, 75, 95), steady(2, 55),
    ...Array.from({ length: reps }, () => [steady(minutes / 4, percent + 6), steady((minutes * 3) / 4, percent - 2), steady(minutes, 50)]).flat(),
    cooldown(8),
  ],
];
const climbing = (reps: number, minutes: number, percent = 88): Session => [
  `Grind ${reps} x ${minutes}`,
  'Low cadence, as on a long climb. Stay seated and push.',
  [warmup(12), ...climbingReps(reps, minutes, percent, 4, 65), cooldown(8)],
];
const surges = (sets: number): Session => [`Zigzag x ${sets}`, 'Surge, settle, surge.', [warmup(12), ...overUnders(sets), cooldown(8)]];
const spinUps: Session = [
  'Leg Spinner',
  'Easy power with bursts of leg speed that get quicker.',
  [warmup(10), intervals(3, 1, 64, 2, 55, 104), intervals(3, 0.75, 66, 2, 55, 114), steady(6, 60), cooldown(5)],
];
const openers: Session = [
  'Warm Boot',
  'Short efforts to wake up the legs.',
  [warmup(12), intervals(3, 0.75, 112, 3, 55), steady(2, 100), steady(8, 60), cooldown(5)],
];

export const PLANS: Plan[] = [
  plan('back', 'Dust Off', 'Returning after a break', 'Six gentle weeks, three rides a week, starting at half an hour. No heroics.', [
    ['Wake the legs', [easy(30, 55), spinUps, easy(35, 58)]],
    ['Find the habit', [easy(35, 60), spinUps, easy(45, 60)]],
    ['A little more', [easy(40), tempo(2, 8, 76), endurance(45, 65)]],
    ['Breathe out week', [easy(30, 55), spinUps, easy(40, 60)]],
    ['Building', [tempo(3, 8, 78), easy(40), endurance(60, 66)]],
    ['Feeling good', [tempo(3, 10, 82), sweet(2, 10, 86), endurance(60)]],
  ]),
  plan('base', 'Engine Room', 'Anyone wanting a bigger engine', 'Eight weeks of endurance and tempo. Every fourth week is lighter.', [
    ['Ground floor', [endurance(50), tempo(3, 10), endurance(60)]],
    ['First floor', [endurance(60), tempo(3, 12), endurance(75)]],
    ['Second floor', [endurance(60, 70), tempo(2, 20), endurance(90)]],
    ['Recover', [easy(40), spinUps, endurance(60, 65)]],
    ['Turn it up', [tempo(3, 15, 82), sweet(3, 8), endurance(75)]],
    ['Louder', [sweet(3, 10), endurance(60, 72), endurance(90)]],
    ['Full volume', [sweet(3, 12), tempo(2, 25, 83), endurance(105)]],
    ['Absorb', [easy(40), spinUps, endurance(60, 65)]],
  ]),
  plan('ftp', 'Overclock', 'Regular riders', 'Six weeks, four rides a week, to push your threshold up. Test before and after.', [
    ['Settle in', [sweet(3, 10), vo2(5, 2), endurance(60), sweet(2, 15)]],
    ['Load', [sweet(3, 12), vo2(5, 3), easy(45), threshold(3, 8)]],
    ['Overload', [threshold(3, 10), vo2(6, 3), endurance(75), surges(2)]],
    ['Recover', [easy(40), openers, endurance(60, 65), spinUps]],
    ['Sharpen', [threshold(2, 20, 96), vo2(5, 4, 110), endurance(75), surges(3)]],
    ['Peak', [threshold(3, 12, 101), vo2(4, 4, 112), easy(45), openers]],
  ]),
  plan('climber', 'Goat Mode', 'Getting ready for the big climbs', 'Six weeks of long, low-cadence efforts. Finish by riding Moonstone Peak or Glacier Gate.', [
    ['Foothills', [climbing(3, 8, 85), endurance(60), sweet(3, 10)]],
    ['Switchbacks', [climbing(3, 12), surges(2), endurance(75)]],
    ['Above the trees', [climbing(3, 15), vo2(5, 3), endurance(90)]],
    ['Valley rest', [easy(40), spinUps, endurance(60, 65)]],
    ['High mountains', [climbing(2, 25, 90), surges(3), endurance(105)]],
    ['Summit week', [climbing(3, 10, 93), openers, easy(40)]],
  ]),
  plan('busy', 'Lunch Break Hero', 'Three short rides a week', 'Four weeks of sessions that fit into a lunch break.', [
    ['Week 1', [sweet(2, 10), vo2(5, 2), tempo(2, 12)]],
    ['Week 2', [sweet(3, 8), vo2(6, 2), threshold(2, 10)]],
    ['Week 3', [sweet(2, 15), vo2(5, 3), surges(2)]],
    ['Week 4', [easy(30), openers, threshold(2, 12, 101)]],
  ]),
  plan('peak', 'Boss Level Prep', 'Four weeks before a big ride', 'Build, then back off so you arrive fresh.', [
    ['Build', [sweet(3, 15), vo2(5, 3), endurance(105)]],
    ['Biggest week', [threshold(2, 20, 96), surges(3), endurance(120)]],
    ['Ease down', [sweet(2, 15), vo2(4, 3), endurance(75)]],
    ['Event week', [tempo(2, 10), openers, easy(30)]],
  ]),
  plan('week-easy', 'Chill Mode Week', 'Tired or just back from illness', 'One light week of three short rides.', [
    ['One week', [easy(30, 55), spinUps, easy(45, 60)]],
  ]),
  plan('week-balanced', 'Mixed Tape Week', 'A normal training week', 'Something hard, something steady, something long.', [
    ['One week', [sweet(3, 12), easy(40), vo2(5, 3), endurance(75)]],
  ]),
  plan('week-short', 'Speed Run Week', 'Busy week', 'Three rides of around 40 minutes.', [
    ['One week', [sweet(2, 12), vo2(6, 2), tempo(2, 12)]],
  ]),
  plan('week-big', 'High Score Week', 'Fit and with time to spare', 'Five rides. Sleep well.', [
    ['One week', [sweet(3, 15), vo2(5, 3), easy(45), surges(3), endurance(120)]],
  ]),
];

/** How progress remembers a session. */
export function sessionKey(plan: Plan, week: number, session: number): string {
  return plan.custom ? plan.weeks[week].sessions[session].id : `${week}-${session}`;
}

export function planSession(plan: Plan | undefined, key: string): Workout | null {
  if (!plan) return null;
  for (let w = 0; w < plan.weeks.length; w++) {
    for (let s = 0; s < plan.weeks[w].sessions.length; s++) {
      if (sessionKey(plan, w, s) === key) return plan.weeks[w].sessions[s];
    }
  }
  return null;
}

/** The first session not yet done, or null when the plan is finished. */
export function nextSession(plan: Plan, done: string[]): string | null {
  for (let w = 0; w < plan.weeks.length; w++) {
    for (let s = 0; s < plan.weeks[w].sessions.length; s++) {
      const key = sessionKey(plan, w, s);
      if (!done.includes(key)) return key;
    }
  }
  return null;
}
