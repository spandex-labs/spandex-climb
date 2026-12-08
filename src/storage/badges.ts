/** Achievements, worked out from the ride history and kept per rider. */
import type { Ride } from '../workout/types';

export interface Badge {
  id: string;
  name: string;
  how: string;
}

export const BADGES: Badge[] = [
  { id: 'first-ride', name: 'PLAYER ONE', how: 'Finish your first ride' },
  { id: 'intervals-5', name: 'PERFECT BEAT', how: '5 intervals on target' },
  { id: 'hours-10', name: 'MARATHON MODE', how: '10 hours of riding' },
  { id: 'new-ftp', name: 'LEVEL UP', how: 'Set a higher FTP' },
  { id: 'ramp', name: 'LAST STAIR', how: 'Finish a ramp test' },
  { id: 'summit', name: 'PEAK PLAYER', how: 'Ride a big climb to the top' },
];

export interface Deeds {
  /** Every saved ride of this rider, the latest included. */
  rides: Ride[];
  ftpRaised?: boolean;
  rampFinished?: boolean;
  summit?: boolean;
}

/** Badges these deeds are worth that are not held yet. Marks them as held. */
export function awardBadges(held: Record<string, number>, deeds: Deeds, now = Date.now()): Badge[] {
  const { rides } = deeds;
  const sum = (value: (r: Ride) => number) => rides.reduce((a, r) => a + value(r), 0);
  const deserved: Record<string, boolean> = {
    'first-ride': rides.length > 0,
    'intervals-5': sum((r) => r.score?.goodIntervals ?? 0) >= 5,
    'hours-10': sum((r) => r.summary.duration) >= 36_000,
    'new-ftp': !!deeds.ftpRaised,
    ramp: !!deeds.rampFinished,
    summit: !!deeds.summit,
  };
  const fresh = BADGES.filter((b) => deserved[b.id] && !(b.id in held));
  for (const badge of fresh) held[badge.id] = now;
  return fresh;
}
