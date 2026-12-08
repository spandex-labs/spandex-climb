import { describe, expect, it } from 'vitest';
import { currentRide, oldWorkoutId } from '../src/storage/legacyIds';
import { parseSettings } from '../src/storage/settings';

describe('data saved under earlier scenery names', () => {
  it('keeps records and calendar entries', () => {
    const s = parseSettings({
      scenery: 'roubaix',
      riders: [{ id: 'rider-1', bests: { alpe: 3600 }, calendar: [{ id: 'own:a', date: '2026-12-08', workoutId: 'climb-galibier' }] }],
    });
    expect(s.scenery).toBe('cobbles');
    expect(s.riders[0].bests).toEqual({ switchbacks: 3600 });
    expect(s.riders[0].calendar[0].workoutId).toBe('climb-glacier');
  });

  it('keeps rides and finds old ghosts', () => {
    expect(currentRide({ scenery: 'miami', workoutId: 'climb-tourmalet' })).toEqual({ scenery: 'shore', workoutId: 'climb-shepherd' });
    expect(oldWorkoutId('climb-shepherd')).toBe('climb-tourmalet');
    expect(oldWorkoutId('library-sprints')).toBe('library-sprints');
  });
});
