import { describe, expect, it } from 'vitest';
import { AHEAD, BEHIND, slopeAlong, Trail } from '../src/ui/slopeSign';

describe('slope sign', () => {
  it('reads the road behind and ahead of the rider', () => {
    const slope = slopeAlong((m) => m / 100);
    expect(slope.now).toBe(0);
    expect(slope.line[0]).toBe(-BEHIND / 100);
    expect(slope.line.at(-1)).toBe(AHEAD / 100);
    expect(slopeAlong(() => 3, 0).line).toHaveLength(BEHIND / 20 + 1);
  });

  it('remembers a slope set by hand', () => {
    const trail = new Trail();
    expect(trail.at(0)).toBe(0);
    for (let d = 0; d <= 1000; d += 5) trail.add(d, d < 900 ? 2 : 6);
    expect(trail.at(850)).toBe(2);
    expect(trail.at(1000)).toBe(6);
  });
});
