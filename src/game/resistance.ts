/** Hard mode: which slope makes a given power feel right. */
import { DEFAULT_PHYSICS, resistiveForce } from './physics';

/** Used until the trainer says how fast its wheel turns, m/s (30 km/h). */
export const DEFAULT_WHEEL_SPEED = 8.3;

/**
 * Gradient in percent at which holding `watts` keeps the wheel at `speed`.
 * It is worked out once per target, so the rider still has to hold the power:
 * pedal harder and the wheel speeds up, ease off and it slows.
 * `calibration` is a percentage from Settings; above 100 makes everything heavier.
 */
export function gradeForPower(watts: number, speed: number, mass: number, crr: number, calibration = 100): number {
  const v = Math.min(12, Math.max(4, speed));
  const force = (watts * (calibration / 100) * DEFAULT_PHYSICS.efficiency) / v;
  const flat = resistiveForce(v, { ...DEFAULT_PHYSICS, mass, crr, grade: 0 });
  const grade = ((force - flat) / (mass * 9.8067)) * 100;
  return Math.round(Math.min(18, Math.max(-5, grade)) * 10) / 10;
}
