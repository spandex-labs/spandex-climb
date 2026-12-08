import { describe, expect, it } from 'vitest';
import { RideSession } from '../src/ride';
import { ghostAt, ghostFile, ghostFromRide, ghostGap, ghostTimeAt, parseGhost, pickRide } from '../src/workout/ghost';
import type { Ride, Workout } from '../src/workout/types';

const workout: Workout = { id: 'w1', name: 'Test', description: '', blocks: [{ type: 'steady', duration: 60, power: 0.7 }] };

function ride(watts: number, now = 1000): Ride {
  const session = new RideSession({ workout, mode: 'workout', ftp: 200, mass: 83, crr: 0.004, now: () => now });
  for (let i = 0; i < 640; i++) session.update(0.1, { power: watts, cadence: 90, heartRate: null });
  return session.toRide();
}

describe('ghost sync', () => {
  const first = ride(200);
  const ghost = ghostFromRide(first, 'Anna');

  it('is where the original rider was at the same second', () => {
    expect(ghost.distance).toHaveLength(first.samples.length);
    expect(ghostAt(ghost, 30).distance).toBeCloseTo(first.samples[29].distance, 0);
    expect(ghostAt(ghost, 0).distance).toBe(0);
    expect(ghostAt(ghost, 999)).toMatchObject({ finished: true, distance: ghost.distance.at(-1) });
  });

  it('shows who is ahead, in metres and seconds', () => {
    const faster = ride(260);
    const gap = ghostGap(ghost, 30, faster.samples[29].distance);
    expect(gap.metres).toBeGreaterThan(5);
    expect(gap.seconds).toBeGreaterThan(0.5);
    const slower = ride(150);
    expect(ghostGap(ghost, 30, slower.samples[29].distance).seconds).toBeLessThan(-0.5);
    expect(ghostTimeAt(ghost, ghost.distance[19])).toBeCloseTo(20, 1);
    expect(ghostGap(ghost, 60, 1e6).seconds).toBeNull();
  });

  it('survives a round trip through a file and refuses rubbish', () => {
    expect(parseGhost(ghostFile(ghost))).toEqual(ghost);
    expect(() => parseGhost('nope')).toThrow();
    expect(() => parseGhost('{"format":"spandex-climb-ghost","version":1,"distance":[1],"power":[],"speed":[1]}')).toThrow();
  });

  it('picks the personal best or the last ride of the same workout', () => {
    const fast = ride(260, 1000);
    const recent = ride(150, 2000);
    expect(pickRide([fast, recent], 'w1', 'best')).toBe(fast);
    expect(pickRide([fast, recent], 'w1', 'last')).toBe(recent);
    expect(pickRide([fast], 'other', 'best')).toBeNull();
  });
});
