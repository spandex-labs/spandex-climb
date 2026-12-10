import type { CategoryId } from './classify';

export interface TextEvent {
  /** Seconds from the start of the block. */
  offset: number;
  message: string;
  duration?: number;
}

interface BlockBase {
  textEvents?: TextEvent[];
  cadence?: number;
}

/** All power values are fractions of FTP. */
export type Block =
  | (BlockBase & { type: 'warmup' | 'cooldown' | 'ramp'; duration: number; from: number; to: number })
  | (BlockBase & { type: 'steady'; duration: number; power: number })
  | (BlockBase & {
      type: 'intervals';
      repeat: number;
      onDuration: number;
      offDuration: number;
      onPower: number;
      offPower: number;
      /** Powers of single repeats that differ from the rest; null where one does not. */
      onPowers?: (number | null)[];
      offPowers?: (number | null)[];
      cadenceResting?: number;
    })
  | (BlockBase & { type: 'freeride'; duration: number });

export type BlockType = Block['type'];

export interface Workout {
  id: string;
  name: string;
  description: string;
  blocks: Block[];
  /** The category the rider chose. Without one, it is worked out from the blocks. */
  category?: CategoryId;
}

/** One 1 Hz record of a ride. */
export interface Sample {
  /** Seconds of riding, pauses excluded. */
  t: number;
  /** Wall-clock time, epoch milliseconds. */
  time: number;
  power: number;
  cadence: number;
  heartRate: number | null;
  /** m/s */
  speed: number;
  /** metres */
  distance: number;
  target: number | null;
  /** Index of the workout segment the sample belongs to. */
  segment: number;
  /** Metres above sea level, on real climbs only. */
  altitude?: number;
}

export interface RideSummary {
  duration: number;
  distance: number;
  avgPower: number;
  normalizedPower: number;
  maxPower: number;
  intensity: number;
  tss: number;
  avgCadence: number;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  /** Seconds in each of the seven power zones. */
  zoneSeconds: number[];
  /** Work done, kilojoules. */
  kilojoules: number;
}

import type { RideScore } from './scoring';

export interface Ride {
  id: string;
  startTime: number;
  name: string;
  ftp: number;
  samples: Sample[];
  summary: RideSummary;
  /** Who rode it. Rides from before rider profiles have none. */
  riderId?: string;
  /** Time on target, for workouts with targets. Older rides carry more fields here, which are ignored. */
  score?: RideScore;
  /** Id of the locker-room item this ride won. */
  won?: string;
  workoutId?: string;
  /** Where it was ridden, for the ride picture. */
  scenery?: string;
  /** Set when the ride was a session of a training plan. */
  planName?: string;
  /** Pixel-art ride picture, PNG data URLs. */
  pictures?: { square: string; wide: string };
  /** Set once the ride is on Strava. */
  stravaId?: string;
  /** The activity on Intervals.icu, once sent there. */
  intervalsId?: string;
}
