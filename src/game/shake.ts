/** Screen-shake amplitude in pixels; grows with speed, 0 when stopped. */
export function shakeAmplitude(speed: number, strengthAt40: number): number {
  if (speed < 0.5) return 0;
  return strengthAt40 * Math.min(1.6, speed / (40 / 3.6));
}
