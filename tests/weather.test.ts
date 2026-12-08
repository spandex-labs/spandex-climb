import { describe, expect, it } from 'vitest';
import { Weather } from '../src/game/weather';

const ride = (weather: Weather, seconds: number, showcase = false) => {
  const seen: number[] = [];
  for (let t = 0; t < seconds; t += 0.5) {
    weather.update(0.5, showcase, true);
    seen.push(weather.wet);
  }
  return seen;
};

describe('Cobble Classic weather', () => {
  it('stays the same for a whole ride', () => {
    for (const draw of [0.2, 0.8]) {
      const weather = new Weather(() => draw);
      const start = weather.wet;
      expect(new Set(ride(weather, 7200))).toEqual(new Set([start]));
    }
  });

  it('differs from one outing to the next', () => {
    const draws = [0.2, 0.8, 0.2];
    const weather = new Weather(() => draws.shift()!);
    expect(weather.wet).toBe(1);
    weather.reset();
    expect(weather.wet).toBe(0);
    weather.reset();
    expect(weather.wet).toBe(1);
  });

  it('plasters riders in the wet, never in the sun, and starts the next outing clean', () => {
    const weather = new Weather(() => 0.2);
    ride(weather, 90);
    expect(weather.mud).toBe(1);
    weather.reset();
    expect(weather.mud).toBe(0);
    const sunny = new Weather(() => 0.8);
    ride(sunny, 90);
    expect(sunny.mud).toBe(0);
  });
});
