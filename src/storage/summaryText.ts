/** The words that go to Strava with a ride. */
import { prizeById } from '../game/wardrobe';
import { formatTime } from '../workout/metrics';
import type { Ride } from '../workout/types';

/** A ride from a training plan is named after the plan and the session. */
export function suggestedName(ride: Ride): string {
  const { planName, name } = ride;
  return planName && !name.startsWith(planName) ? `${planName}: ${name}` : name;
}

export function activityDescription(ride: Ride): string {
  const s = ride.summary;
  const prize = prizeById(ride.won);
  return [
    `Workout: ${ride.name}`,
    `Duration: ${formatTime(s.duration)}`,
    `Power: ${Math.round(s.avgPower)} W avg, ${Math.round(s.normalizedPower)} W Weighted Power`,
    `Load Points: ${Math.round(s.tss)}`,
    ...(prize ? [`Won for the locker room: ${prize.name}`] : []),
    'ridden in Spandex Climb',
  ].join('\n');
}
