/** Brings workouts saved by any earlier version up to date. Nothing in them is ever lost but nonsense. */
import { isCategory } from '../workout/classify';
import type { Workout } from '../workout/types';

/**
 * Workouts from before categories have none, and are sorted by their blocks.
 * A category this version does not know is dropped, so the same happens to them.
 */
export function currentWorkout(workout: Workout): Workout {
  const out: Workout = { ...workout, description: typeof workout.description === 'string' ? workout.description : '' };
  if (!isCategory(out.category)) delete out.category;
  return out;
}
