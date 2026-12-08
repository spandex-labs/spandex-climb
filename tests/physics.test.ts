import { describe, expect, it } from 'vitest';
import { FixedStepper } from '../src/game/loop';
import { DEFAULT_PHYSICS, resistiveForce, steadySpeed, stepSpeed } from '../src/game/physics';
import { nextStanding } from '../src/game/posture';
import { shakeAmplitude } from '../src/game/shake';

const kmh = (v: number) => v * 3.6;

describe('physics', () => {
  it('gives realistic flat-road speeds', () => {
    expect(kmh(steadySpeed(200, DEFAULT_PHYSICS))).toBeGreaterThan(31);
    expect(kmh(steadySpeed(200, DEFAULT_PHYSICS))).toBeLessThan(35);
  });

  it('balances power against resistance at steady speed', () => {
    const v = steadySpeed(250, DEFAULT_PHYSICS);
    expect(resistiveForce(v, DEFAULT_PHYSICS) * v).toBeCloseTo(250 * DEFAULT_PHYSICS.efficiency, 1);
  });

  it('is slower with more weight uphill, on cobbles and with more drag', () => {
    const climb = { ...DEFAULT_PHYSICS, grade: 0.06 };
    expect(steadySpeed(250, { ...climb, mass: 100 })).toBeLessThan(steadySpeed(250, climb));
    expect(steadySpeed(250, { ...DEFAULT_PHYSICS, crr: 0.012 })).toBeLessThan(steadySpeed(250, DEFAULT_PHYSICS));
    expect(steadySpeed(250, { ...DEFAULT_PHYSICS, cda: 0.4 })).toBeLessThan(steadySpeed(250, DEFAULT_PHYSICS));
  });

  it('accelerates to the steady speed over time', () => {
    let v = 0;
    for (let i = 0; i < 60 * 180; i++) v = stepSpeed(v, 220, DEFAULT_PHYSICS, 1 / 60);
    expect(v).toBeCloseTo(steadySpeed(220, DEFAULT_PHYSICS), 1);
  });

  it('coasts to a stop and never rolls backwards', () => {
    let v = 8;
    for (let i = 0; i < 60 * 600; i++) v = stepSpeed(v, 0, { ...DEFAULT_PHYSICS, grade: 0.05 }, 1 / 60);
    expect(v).toBe(0);
  });

  it('rolls downhill without pedalling', () => {
    expect(stepSpeed(5, 0, { ...DEFAULT_PHYSICS, grade: -0.08 }, 1)).toBeGreaterThan(5);
  });
});

describe('game feel', () => {
  it('stands at 108 % and sits at 100 % of FTP', () => {
    expect(nextStanding(false, 1.07)).toBe(false);
    expect(nextStanding(false, 1.08)).toBe(true);
    expect(nextStanding(true, 1.03)).toBe(true);
    expect(nextStanding(true, 1.0)).toBe(false);
  });

  it('scales screen shake with speed', () => {
    expect(shakeAmplitude(0, 2.5)).toBe(0);
    expect(shakeAmplitude(10, 2.5)).toBeGreaterThan(shakeAmplitude(5, 2.5));
    expect(shakeAmplitude(40, 2.5)).toBe(4);
  });

  it('runs fixed steps regardless of frame timing', () => {
    let steps = 0;
    const stepper = new FixedStepper(() => steps++);
    for (const t of [0, 7, 40, 55, 900, 1000]) stepper.advance(t);
    expect(steps).toBe(60);
    stepper.advance(60_000); // a long stall is capped
    expect(steps).toBe(360);
  });
});
