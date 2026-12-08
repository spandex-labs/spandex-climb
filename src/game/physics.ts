const G = 9.8067;

export interface PhysicsParams {
  /** Rider plus bike, kg. */
  mass: number;
  /** Coefficient of rolling resistance. */
  crr: number;
  /** Drag coefficient times frontal area, m². */
  cda: number;
  /** Air density, kg/m³. */
  rho: number;
  /** Drivetrain efficiency, 0..1. */
  efficiency: number;
  /** Road gradient as rise/run (0.05 = 5 %). */
  grade: number;
}

export const DEFAULT_PHYSICS: PhysicsParams = {
  mass: 83,
  crr: 0.004,
  cda: 0.32,
  rho: 1.225,
  efficiency: 0.976,
  grade: 0,
};

/** Force opposing forward motion at speed v (m/s), in newtons. Negative downhill. */
export function resistiveForce(v: number, p: PhysicsParams): number {
  const slope = Math.atan(p.grade);
  const gravity = p.mass * G * Math.sin(slope);
  const rolling = p.mass * G * p.crr * Math.cos(slope);
  const drag = 0.5 * p.rho * p.cda * v * v;
  return gravity + rolling + drag;
}

/** Advance speed (m/s) by dt seconds. The rider never rolls backwards. */
export function stepSpeed(v: number, power: number, p: PhysicsParams, dt: number): number {
  // Below 1 m/s the P/v force diverges, so it is capped there.
  const drive = (Math.max(0, power) * p.efficiency) / Math.max(v, 1);
  const accel = (drive - resistiveForce(v, p)) / p.mass;
  return Math.max(0, v + accel * dt);
}

/** Speed (m/s) at which the given power exactly balances resistance. */
export function steadySpeed(power: number, p: PhysicsParams): number {
  const surplus = (v: number) => power * p.efficiency - resistiveForce(v, p) * v;
  let lo = 0.01;
  let hi = 50;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (surplus(mid) > 0) lo = mid;
    else hi = mid;
  }
  return lo;
}
