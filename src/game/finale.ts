/**
 * The Paris-Roubaix finish: the velodrome appears on the horizon half a minute
 * ahead and grows. The last ten seconds are inside it: straight in onto the
 * banking, one corner, then the sprint down the straight to the line.
 *
 * On a training it only starts once the planned time is up. Behind the menus it
 * comes round on a timer.
 */
import type { Other } from './others';

/** Seconds inside the velodrome. */
export const FINALE = 10;
/** Seconds before that in which the velodrome is in sight. */
export const APPROACH = 30;
/** How fast it comes closer, m/s. Fixed, so a change of pace never makes it jump. */
const APPROACH_SPEED = 7;
/** The sprint on screen, m/s. */
export const SPRINT_SPEED = 14;
/** The menu backdrop: cobbles, then the finale, then a moment past the line. */
export const MENU_ROAD = 50;
export const MENU_LAP = MENU_ROAD + FINALE + 3;

export interface Finale {
  /** Metres to the velodrome entrance, while still on the road. */
  toGate?: number;
  /** Metres to the finish line, once inside; negative once over it. */
  toLine?: number;
}

/** What the finish looks like with this many seconds to go; null if it is not in sight yet. */
export function finaleAt(secondsLeft: number): Finale | null {
  if (secondsLeft > FINALE + APPROACH) return null;
  if (secondsLeft > FINALE) return { toGate: (secondsLeft - FINALE) * APPROACH_SPEED };
  return { toLine: secondsLeft * SPRINT_SPEED };
}

/** Seconds from the end of the planned training to the finish line. */
export const RUN_IN = APPROACH + FINALE;
export const runInAt = (since: number): Finale => finaleAt(Math.max(0, RUN_IN - since))!;

export const menuFinale = (lap: number): Finale | null => finaleAt(MENU_ROAD + FINALE - lap);

const smooth = (from: number, to: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How steep the track is, 0..1, at a distance short of the line: steep in the corner, gentle on the straight. */
export const banking = (shortOfLine: number) => 0.18 + 0.82 * smooth(40, 75, shortOfLine);

/** How far the road ahead swings left, in horizon pixels: the one corner before the straight. */
export const cornerBend = (toLine: number) => -130 * smooth(45, 100, toLine);

/**
 * Two sprinters who get passed on the way to the line. Beaten, they stay just
 * behind, close enough to remain on screen.
 */
export function sprinters(toLine: number): Other[] {
  const done = 1 - Math.max(0, toLine) / (FINALE * SPRINT_SPEED);
  return [
    { id: 'sprinter-1', ahead: 7 - 8.5 * done, speed: SPRINT_SPEED, label: '', kind: 'rider', hue: 140 },
    { id: 'sprinter-2', ahead: 12 - 12.9 * done, speed: SPRINT_SPEED, label: '', kind: 'rider', hue: 250 },
  ];
}
