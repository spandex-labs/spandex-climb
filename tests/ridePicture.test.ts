// @vitest-environment jsdom
import { PRIZES } from '../src/game/wardrobe';
import { beforeAll, describe, expect, it } from 'vitest';
import { peakEffort, renderRidePicture, SIZES, statsLines } from '../src/game/ridePicture';
import { SCENERY_LIST } from '../src/game/scenery';
import { activityDescription, suggestedName } from '../src/storage/summaryText';
import { summarize } from '../src/workout/metrics';
import type { Ride, Sample } from '../src/workout/types';

beforeAll(() => {
  // jsdom has no canvas: a context that accepts everything lets the drawing code run.
  const context = () => {
    const values: Record<string | symbol, unknown> = {};
    return new Proxy(values, {
      get: (target, key) => (key in target ? target[key] : () => ({ addColorStop() {} })),
      set: (target, key, value) => ((target[key] = value), true),
    });
  };
  HTMLCanvasElement.prototype.getContext = context as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

const samples: Sample[] = Array.from({ length: 600 }, (_, i) => ({
  t: i + 1, time: i * 1000, power: i >= 300 && i < 330 ? 380 : 180, cadence: 90, heartRate: 140,
  speed: 8, distance: i * 8, target: 180, segment: 0,
}));
const ride: Ride = { id: 'r', startTime: 0, name: 'Sweet Spot 3 x 12', ftp: 220, samples, summary: summarize(samples, 220) };

describe('ride picture', () => {
  it('renders in both sizes, in every scenery', () => {
    for (const scenery of SCENERY_LIST) {
      for (const variant of ['square', 'wide'] as const) {
        const picture = renderRidePicture({ ...ride, scenery: scenery.id }, variant);
        expect([picture.width, picture.height], `${scenery.id} ${variant}`).toEqual([SIZES[variant].width, SIZES[variant].height]);
      }
    }
    expect(SIZES).toEqual({ square: { width: 1080, height: 1080 }, wide: { width: 1200, height: 630 } });
  });

  it('finds the hardest moment', () => {
    const peak = peakEffort(samples);
    expect(peak.watts).toBe(380);
    expect(peak.index).toBeGreaterThanOrEqual(300);
    expect(peak.index).toBeLessThan(330);
    expect(statsLines(ride)[0]).toContain('AVG 190 W');
  });

  it('names the item won, and fits every item name', () => {
    expect(statsLines({ ...ride, won: PRIZES[0].id })[1]).toContain(`WON ${PRIZES[0].name.toUpperCase()}`);
    for (const prize of PRIZES) expect(statsLines({ ...ride, won: prize.id })[1].length).toBeLessThanOrEqual(40);
  });

  it('does not fall over on an empty or very long-named ride', () => {
    expect(() => renderRidePicture({ ...ride, samples: [], name: 'x'.repeat(200) }, 'wide')).not.toThrow();
  });
});

describe('what goes to Strava', () => {
  it('names plan sessions after the plan and describes the ride', () => {
    expect(suggestedName(ride)).toBe('Sweet Spot 3 x 12');
    expect(suggestedName({ ...ride, planName: 'My plan' })).toBe('My plan: Sweet Spot 3 x 12');
    expect(suggestedName({ ...ride, planName: 'Base', name: 'Base W1: Easy 30' })).toBe('Base W1: Easy 30');
    const text = activityDescription({ ...ride, won: PRIZES[0].id });
    for (const part of ['Sweet Spot 3 x 12', '10:00', '190 W avg', 'Load Points:', 'W Weighted Power', `Won for the locker room: ${PRIZES[0].name}`, 'ridden in Spandex Climb']) {
      expect(text).toContain(part);
    }
  });
});
