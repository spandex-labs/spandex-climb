/** Minimal promise wrapper over IndexedDB for workouts and ride history. */
import type { Ride, Workout } from '../workout/types';
import { currentRide } from './legacyIds';
import { currentWorkout } from './workouts';

const NAME = 'spandex-climb';
const VERSION = 1;
type Store = 'workouts' | 'rides';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('workouts', { keyPath: 'id' });
      req.result.createObjectStore('rides', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  });
  return opening;
}

async function run<T>(store: Store, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = op(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const saveWorkout = (w: Workout) => run('workouts', 'readwrite', (s) => s.put(w));
export const deleteWorkout = (id: string) => run('workouts', 'readwrite', (s) => s.delete(id));
export const listWorkouts = async (): Promise<Workout[]> => (await run<Workout[]>('workouts', 'readonly', (s) => s.getAll())).map(currentWorkout);

export const saveRide = (r: Ride) => run('rides', 'readwrite', (s) => s.put(r));
export const deleteRide = (id: string) => run('rides', 'readwrite', (s) => s.delete(id));
export async function listRides(): Promise<Ride[]> {
  const rides = await run<Ride[]>('rides', 'readonly', (s) => s.getAll());
  return rides.map(currentRide).sort((a, b) => b.startTime - a.startTime);
}
