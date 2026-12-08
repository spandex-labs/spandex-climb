import { Decoder, Stream } from '@garmin/fitsdk';
import { describe, expect, it } from 'vitest';
import { encodeFit } from '../src/storage/fit';
import { summarize } from '../src/workout/metrics';
import type { Ride, Sample } from '../src/workout/types';

const startTime = Date.UTC(2026, 11, 5, 9, 0, 0);
const samples: Sample[] = Array.from({ length: 600 }, (_, i) => ({
  t: i + 1,
  time: startTime + (i + 1) * 1000,
  power: 200 + (i % 3),
  cadence: 90,
  heartRate: i < 10 ? null : 150,
  speed: 9,
  distance: 9 * (i + 1),
  target: 200,
  segment: 0,
}));
const ride: Ride = { id: 'r', startTime, name: 'Test', ftp: 250, samples, summary: summarize(samples, 250) };

describe('FIT export', () => {
  const bytes = encodeFit(ride);
  const decoder = new Decoder(Stream.fromByteArray([...bytes]));

  it("passes Garmin's integrity check", () => {
    expect(decoder.isFIT()).toBe(true);
    expect(decoder.checkIntegrity()).toBe(true);
  });

  it('decodes with every record and an indoor cycling session', () => {
    const { messages, errors } = new Decoder(Stream.fromByteArray([...bytes])).read();
    expect(errors).toEqual([]);
    expect(messages.recordMesgs).toHaveLength(600);
    const first = messages.recordMesgs![0];
    expect(first.power).toBe(200);
    expect(first.cadence).toBe(90);
    expect(first.heartRate).toBeUndefined();
    expect(first.distance).toBe(9);
    expect((first.timestamp as Date).getTime()).toBe(startTime + 1000);
    const session = messages.sessionMesgs![0];
    expect(session.sport).toBe('cycling');
    expect(session.subSport).toBe('indoorCycling');
    expect(session.avgPower).toBe(201);
    expect(session.totalTimerTime).toBe(600);
    expect(session.totalDistance).toBe(5400);
    expect(messages.activityMesgs).toHaveLength(1);
    expect(messages.lapMesgs).toHaveLength(1);
  });

  it('records height on a real climb', () => {
    const up = samples.map((s, i) => ({ ...s, altitude: 700 + i * 0.5 }));
    const { messages, errors } = new Decoder(Stream.fromByteArray([...encodeFit({ ...ride, samples: up })])).read();
    expect(errors).toEqual([]);
    expect(messages.recordMesgs![0].altitude).toBe(700);
    expect(messages.sessionMesgs![0].totalAscent).toBe(300);
  });

  it('refuses an empty ride', () => {
    expect(() => encodeFit({ ...ride, samples: [] })).toThrow();
  });
});
