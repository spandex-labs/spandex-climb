import { describe, expect, it } from 'vitest';
import { downsample, normalizedPower, trainingStress, zoneIndex } from '../src/workout/metrics';

describe('metrics', () => {
  it('never leaves a chart column empty', () => {
    for (let length = 1; length <= 2000; length++) {
      const groups = downsample(Array.from({ length }, (_, i) => i), 394);
      expect(groups.every((g) => g.length > 0)).toBe(true);
      expect(groups.flat()).toHaveLength(length);
    }
  });

  it('gives 100 Load Points for an hour at FTP', () => {
    const np = normalizedPower(Array<number>(3600).fill(250));
    expect(np).toBeCloseTo(250);
    expect(trainingStress(3600, np, 250)).toBeCloseTo(100);
  });

  it('weights surges in Weighted Power', () => {
    const power = Array.from({ length: 1200 }, (_, i) => (Math.floor(i / 60) % 2 ? 300 : 100));
    expect(normalizedPower(power)).toBeGreaterThan(220);
  });

  it('maps power to the seven zones', () => {
    expect([0.5, 0.75, 0.9, 1.0, 1.2, 1.5, 1.8].map(zoneIndex)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});
