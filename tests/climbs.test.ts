import { describe, expect, it } from 'vitest';
import { RideSession } from '../src/ride';
import { climbAltitude, climbGrade, CLIMBS, climbStats } from '../src/workout/climbs';

/** Published length (km) and height gained (m). */
describe('climb profiles', () => {
  it('are long, steep climbs with hairpins and hard pitches', () => {
    for (const climb of Object.values(CLIMBS)) {
      const { average } = climbStats(climb);
      expect(climb.length).toBeGreaterThan(10_000);
      expect(average).toBeGreaterThan(5);
      expect(average).toBeLessThan(10);
      const last = climb.length - (climb.grades.length - 1) * climb.step;
      expect(last).toBeGreaterThan(0);
      expect(last).toBeLessThanOrEqual(climb.step * 2);
      // Pitches that get a rider out of the saddle, and corners to lean through.
      expect(climb.grades.filter((g) => g >= 10).length).toBeGreaterThanOrEqual(4);
      expect(climb.turns.filter(([, deg]) => Math.abs(deg) >= 135).length).toBeGreaterThanOrEqual(8);
      for (const [at] of climb.turns) expect(at).toBeLessThan(climb.length);
      expect([...climb.turns].sort((a, b) => a[0] - b[0])).toEqual(climb.turns);
    }
  });

  it('gives a gradient and altitude anywhere, also off the ends', () => {
    const climb = CLIMBS.moonstone;
    expect(climbGrade(climb, -50)).toBe(climb.grades[0]);
    // The middle of a stretch has exactly its own gradient.
    expect(climbGrade(climb, 42.5 * climb.step)).toBeCloseTo(climb.grades[42]);
    expect(climbGrade(climb, 99_999)).toBe(climb.grades.at(-1));
    expect(climbAltitude(climb, 0)).toBe(climb.startAlt);
    expect(climbAltitude(climb, 99_999)).toBeCloseTo(climbAltitude(climb, climb.length));
  });
});

describe('riding a climb', () => {
  const climb = { ...CLIMBS.switchbacks, length: 600, step: 200, grades: [0, 8, 8] };
  const start = (difficulty: number) => {
    const ride = new RideSession({
      workout: { id: 'c', name: 'c', description: '', blocks: [{ type: 'freeride', duration: 3600 }] },
      mode: 'climb', ftp: 200, mass: 80, crr: 0.005, climb, difficulty,
    });
    ride.update(3, { power: 0, cadence: 0, heartRate: null });
    return ride;
  };

  it('sends the real gradient scaled by difficulty and ends at the summit', () => {
    const ride = start(0.5);
    ride.distance = 400;
    expect(ride.command()).toEqual({ type: 'sim', grade: 4 });
    expect(ride.roadGrade()).toBe(8);
    ride.setSlope(12);
    ride.adjustFlex(2);
    expect(ride.slope).toBe(0);
    expect(ride.flex).toBe(0);
    expect(ride.canSkip).toBe(false);
    ride.speed = 5;
    for (let i = 0; i < 4000 && ride.phase === 'riding'; i++) ride.update(0.1, { power: 250, cadence: 80, heartRate: null });
    expect(ride.endReason).toBe('complete');
    expect(ride.distance).toBe(600);
    expect(ride.samples.at(-1)!.altitude).toBeCloseTo(climbAltitude(climb, 600), 0);
  });
});
