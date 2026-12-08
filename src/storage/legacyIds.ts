/**
 * Sceneries and climbs had other ids in earlier versions. Anything read from
 * storage, a backup or a ghost file is carried over to the current ones, so no
 * record, calendar entry or ghost gets lost. This is the one file that may
 * still spell the old ids.
 */
const OLD: Record<string, string> = {
  miami: 'shore',
  roubaix: 'cobbles',
  paris: 'boulevard',
  alpe: 'switchbacks',
  ventoux: 'moonstone',
  tourmalet: 'shepherd',
  galibier: 'glacier',
};

export const newSceneryId = (id: string): string => OLD[id] ?? id;

/** Workout ids and keys built from them, such as "climb-x" or "climb-x:erg". */
export const newWorkoutId = (id: string): string =>
  id.replace(/^climb-([a-z]+)/, (_, climb: string) => `climb-${newSceneryId(climb)}`);

export function renameKeys<T>(record: Record<string, T> | undefined, rename: (key: string) => string): Record<string, T> {
  return Object.fromEntries(Object.entries(record ?? {}).map(([key, value]) => [rename(key), value]));
}

/** The name the same ghost or record was filed under before. */
export function oldWorkoutId(id: string): string {
  const old = Object.keys(OLD).find((key) => id === `climb-${OLD[key]}`);
  return old ? `climb-${old}` : id;
}

export function currentRide<T extends { scenery?: string; workoutId?: string }>(ride: T): T {
  return {
    ...ride,
    ...(ride.scenery ? { scenery: newSceneryId(ride.scenery) } : {}),
    ...(ride.workoutId ? { workoutId: newWorkoutId(ride.workoutId) } : {}),
  };
}
