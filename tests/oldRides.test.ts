/** Rides and settings saved while there were coins, bosses and rivals still load. */
import { describe, expect, it } from 'vitest';
import { statsLines } from '../src/game/ridePicture';
import { awardBadges, BADGES } from '../src/storage/badges';
import { parseSettings } from '../src/storage/settings';
import { activityDescription } from '../src/storage/summaryText';
import { summarize } from '../src/workout/metrics';
import { ghostFromRide } from '../src/workout/ghost';
import type { Ride, Sample } from '../src/workout/types';

const samples: Sample[] = Array.from({ length: 120 }, (_, t) => ({
  t, time: t * 1000, power: 200, cadence: 90, heartRate: null, speed: 8, distance: t * 8, target: 200, segment: 0,
}));

/** As an earlier version wrote it. */
const old = JSON.parse(JSON.stringify({
  id: 'ride-1', startTime: 0, name: 'Old ride', ftp: 220, samples, summary: summarize(samples, 220), workoutId: 'w',
  score: { control: 'erg', points: 4321, coins: 55, bestCombo: 5, onTargetSeconds: 100, scoredSeconds: 120, goodIntervals: 6, bossesSurvived: 2, bossesMissed: 1 },
})) as Ride;

describe('data from before coins and bosses were removed', () => {
  it('gives the words and numbers for an old ride without the removed fields', () => {
    const text = [...statsLines(old), activityDescription(old)].join('\n');
    expect(text).toContain('LOAD POINTS');
    expect(text).not.toMatch(/score|coin|combo|boss|4321|undefined|NaN/i);
    expect(ghostFromRide(old, 'Me').workoutName).toBe('Old ride');
  });

  it('still counts its intervals towards badges', () => {
    expect(awardBadges({}, { rides: [old] }).map((b) => b.id)).toEqual(['first-ride', 'intervals-5']);
    expect(BADGES.map((b) => b.id)).not.toContain('boss');
  });

  it('drops the old settings and keeps the rest', () => {
    const settings = parseSettings({
      arcade: { coins: true, bosses: true, dayNight: true, badges: true },
      riders: [{ id: 'rider-1', name: 'A', ftp: 250, scores: { 'w:erg': 4321 }, badges: { boss: 1, 'first-ride': 2 } }],
    });
    expect(settings.arcade).toEqual({ dayNight: true, badges: true, levels: true });
    expect(settings.riders[0]).not.toHaveProperty('scores');
    expect(settings.riders[0]).toMatchObject({ ftp: 250, badges: { 'first-ride': 2 } });
  });
});
