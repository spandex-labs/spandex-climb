/** Ghost files received from others, one per workout. */
import { oldWorkoutId } from './legacyIds';
import { ghostFile, parseGhost, type Ghost } from '../workout/ghost';
import { download, safeFilename } from './download';

const KEY = 'spandex-climb.ghost.';

export function loadImportedGhost(workoutId: string): Ghost | null {
  try {
    const text = localStorage.getItem(KEY + workoutId) ?? localStorage.getItem(KEY + oldWorkoutId(workoutId));
    return text ? parseGhost(text) : null;
  } catch {
    return null;
  }
}

/** Files a ghost under the workout it is to be raced in. Throws when storage is full. */
export function saveImportedGhost(workoutId: string, ghost: Ghost): void {
  localStorage.setItem(KEY + workoutId, ghostFile(ghost));
}

export function downloadGhost(ghost: Ghost): void {
  download(`${safeFilename(`${ghost.workoutName}-${ghost.rider}`)}.ghost.json`, ghostFile(ghost), 'application/json');
}
